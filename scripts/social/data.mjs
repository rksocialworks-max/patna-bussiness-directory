// Data access for the Facebook auto-poster.
// Reads the public Firestore mirrors with the public web API key, so no
// service-account credentials are needed for the daily post job.

const DEFAULT_PROJECT_ID = 'patnabiz-b2fcb';
const FIRESTORE_BASE = 'https://firestore.googleapis.com/v1/projects';

function parseValue(value) {
  if (!value) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(parseValue);
  if ('mapValue' in value) return parseFields(value.mapValue.fields);
  return null;
}

function parseFields(fields = {}) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, parseValue(value)]));
}

export function istDate(timeZone = 'Asia/Kolkata', now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

async function fetchCollection(collection, { projectId, apiKey }) {
  if (!apiKey) {
    throw new Error('FIREBASE_API_KEY is required to read the public directory data.');
  }
  const records = [];
  let pageToken = '';
  for (let page = 0; page < 20; page += 1) {
    const params = new URLSearchParams({ pageSize: '300', key: apiKey });
    if (pageToken) params.set('pageToken', pageToken);
    const url = `${FIRESTORE_BASE}/${encodeURIComponent(projectId)}/databases/(default)/documents/${collection}?${params}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Firestore ${collection} request failed (${response.status}): ${body.slice(0, 300)}`);
    }
    const payload = await response.json();
    for (const doc of payload.documents ?? []) {
      records.push({ _docId: doc.name.split('/').pop(), ...parseFields(doc.fields) });
    }
    pageToken = payload.nextPageToken || '';
    if (!pageToken) break;
  }
  return records;
}

function businessId(business) {
  return String(business.id || business._docId || '').trim();
}

function businessLink(business, siteUrl) {
  const id = businessId(business);
  if (!id) return '';
  const slug = String(business.slug_c || '').trim();
  return `${siteUrl}/businesses/${encodeURIComponent(id)}${slug ? `/${encodeURIComponent(slug)}` : ''}`;
}

function isPremiumActive(business, today) {
  if (business.is_premium_c !== true) return false;
  const expiry = String(business.premium_expiry_c || '').trim();
  return !expiry || expiry >= today;
}

function isOfferActive(offer, today) {
  const start = String(offer.start_date_c || '').trim();
  const end = String(offer.end_date_c || '').trim();
  if (start && start > today) return false;
  if (end && end < today) return false;
  return true;
}

export async function loadDirectory({ projectId = DEFAULT_PROJECT_ID, apiKey }) {
  const [businesses, offers] = await Promise.all([
    fetchCollection('business_public', { projectId, apiKey }),
    fetchCollection('offers_public', { projectId, apiKey }),
  ]);
  return { businesses, offers };
}

function sortNewestFirst(a, b) {
  return String(b.CreatedOn || '').localeCompare(String(a.CreatedOn || ''));
}

function sortFeaturedFirst(a, b) {
  const orderA = Number(a.featured_order_c ?? 99);
  const orderB = Number(b.featured_order_c ?? 99);
  return orderA - orderB || sortNewestFirst(a, b);
}

function makeBusinessCandidate(business, type, siteUrl) {
  const id = businessId(business);
  const link = businessLink(business, siteUrl);
  if (!id || !link || !String(business.Name || '').trim()) return null;
  return {
    kind: 'business',
    type,
    key: `business:${id}`,
    link,
    business,
    title: String(business.Name || '').trim(),
  };
}

function makeOfferCandidate(offer, business, siteUrl) {
  const offerId = String(offer.id || offer._docId || '').trim();
  const id = businessId(business);
  if (!offerId || !id) return null;
  const offerName = String(offer.Name || '').trim();
  if (!offerName) return null;
  return {
    kind: 'offer',
    type: 'offer',
    key: `offer:${offerId}`,
    link: `${siteUrl}/offers/${encodeURIComponent(offerId)}`,
    offer,
    business,
    title: offerName,
  };
}

/**
 * Picks today's post. The rotation alternates new listings, featured listings
 * and offers; unavailable types fall back to the next available type.
 */
export function selectPost({ businesses = [], offers = [], today, siteUrl, forceType = 'auto', posted = new Set() }) {
  const newest = [...businesses].sort(sortNewestFirst);
  const featured = businesses.filter((b) => isPremiumActive(b, today)).sort(sortFeaturedFirst);
  const activeOffers = [];
  for (const offer of offers) {
    if (!isOfferActive(offer, today)) continue;
    const parentId = String(offer.business_c || '').trim();
    const business = businesses.find((b) => businessId(b) === parentId);
    if (!business) continue;
    const candidate = makeOfferCandidate(offer, business, siteUrl);
    if (candidate) activeOffers.push(candidate);
  }
  activeOffers.sort((a, b) => {
    const endA = String(a.offer.end_date_c || '9999-12-31');
    const endB = String(b.offer.end_date_c || '9999-12-31');
    return endA.localeCompare(endB);
  });

  const pools = {
    new: newest.map((b) => makeBusinessCandidate(b, 'new', siteUrl)).filter(Boolean),
    featured: featured.map((b) => makeBusinessCandidate(b, 'featured', siteUrl)).filter(Boolean),
    offer: activeOffers,
  };

  const dayNumber = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86400000);
  const rotation = ['new', 'featured', 'offer'];
  const requested = forceType && forceType !== 'auto' ? forceType : rotation[Math.abs(dayNumber) % rotation.length];
  const order = [...new Set([requested, 'new', 'featured', 'offer'])];

  for (const type of order) {
    const pool = pools[type] ?? [];
    if (!pool.length) continue;
    const unposted = pool.filter((candidate) => !posted.has(candidate.key));
    const chosen = unposted[0] ?? pool[Math.abs(dayNumber) % pool.length];
    return {
      candidate: chosen,
      type,
      requested,
      usedFallback: type !== requested,
      counts: { new: pools.new.length, featured: pools.featured.length, offer: pools.offer.length },
    };
  }
  return null;
}
