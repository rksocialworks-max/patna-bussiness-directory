// Caption generation for the Facebook auto-poster.
// Template-first, with an optional Gemini polish step. If Gemini is not
// configured or fails, the template post is used so the daily job never stops.

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function trimTo(text, maxLength) {
  const value = clean(text);
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1).replace(/\s+\S*$/, '')}…`;
}

function formatPhone(value) {
  const raw = clean(value);
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return raw;
}

export function formatHindiDate(value) {
  const text = clean(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  try {
    return new Intl.DateTimeFormat('hi-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${text}T00:00:00Z`));
  } catch {
    return text;
  }
}

export function locationLine(business) {
  const area = clean(business.area_c);
  const city = clean(business.city_c);
  const district = clean(business.district_c);
  // Some listings put a full address in city_c; skip it so the poster stays readable.
  const cityIsAddress = city.length > 34 || /\d/.test(city);
  const parts = [];
  const push = (value) => {
    if (!value) return;
    if (parts.some((item) => item.toLowerCase() === value.toLowerCase())) return;
    parts.push(value);
  };
  push(area);
  if (!cityIsAddress) push(city);
  if (district && !parts.some((item) => item.toLowerCase().includes(district.toLowerCase()))) push(district);
  return trimTo(parts.join(', '), 64) || 'बिहार';
}

function categoryLine(business) {
  const category = clean(business.category_c);
  const subcategory = clean(business.subcategory_c);
  if (category && subcategory) return `${category} · ${subcategory}`;
  return category || subcategory || 'स्थानीय बिज़नेस';
}

function hashtagsFor(candidate) {
  const tags = ['#PatnaBusinessDirectory', '#Patna', '#Bihar', '#LocalBusiness'];
  if (candidate.type === 'offer') tags.push('#PatnaOffers');
  const category = clean(candidate.business?.category_c)
    .replace(/[^a-zA-Z0-9]+/g, '')
    .slice(0, 28);
  if (category) tags.push(`#${category}`);
  return [...new Set(tags)].join(' ');
}

function businessFacts(candidate) {
  const business = candidate.business;
  return {
    type: candidate.type,
    businessName: clean(business.Name),
    category: clean(business.category_c),
    subcategory: clean(business.subcategory_c),
    area: clean(business.area_c),
    city: clean(business.city_c),
    district: clean(business.district_c),
    description: trimTo(business.description_c, 360),
    phone: formatPhone(business.phone_c || business.whatsapp_c),
    offerName: candidate.type === 'offer' ? clean(candidate.offer?.Name) : '',
    discount: candidate.type === 'offer' ? clean(candidate.offer?.discount_c) : '',
    startDate: candidate.type === 'offer' ? formatHindiDate(candidate.offer?.start_date_c) : '',
    endDate: candidate.type === 'offer' ? formatHindiDate(candidate.offer?.end_date_c) : '',
    link: candidate.link,
  };
}

function buildBody(candidate, facts) {
  if (candidate.type === 'offer') {
    const lines = [
      `🎉 खास ऑफर — ${facts.offerName}`,
      '',
      `🏪 ${facts.businessName}`,
      `📍 ${locationLine(candidate.business)}`,
    ];
    if (facts.discount) lines.push(`🎁 ${facts.discount}% छूट`);
    if (facts.startDate || facts.endDate) {
      const range = [facts.startDate, facts.endDate].filter(Boolean).join(' से ');
      if (range) lines.push(`📅 ${range}${facts.endDate ? ' तक' : ''}`);
    }
    if (facts.description) lines.push('', trimTo(facts.description, 220));
    lines.push('', 'यह ऑफर सीमित समय के लिए है। ऑफर का पूरा विवरण देखने के लिए नीचे दिए लिंक पर जाएँ।');
    return lines.join('\n');
  }

  const lead = candidate.type === 'featured'
    ? '⭐ आज का फ़ीचर्ड बिज़नेस'
    : '✨ नया बिज़नेस — पटना बिज़नेस डायरेक्टरी पर';
  const lines = [
    lead,
    '',
    `🏪 ${facts.businessName}`,
    `📍 ${locationLine(candidate.business)}`,
    `🗂️ ${categoryLine(candidate.business)}`,
  ];
  if (facts.description) lines.push('', trimTo(facts.description, 240));
  lines.push('', `${facts.businessName} अब पटना बिज़नेस डायरेक्टरी पर उपलब्ध है। स्थानीय लोगों तक पहुँचने के लिए इसे देखें और साझा करें।`);
  return lines.join('\n');
}

function buildFooter(candidate, facts, siteUrl) {
  const lines = [];
  if (facts.phone) lines.push(`📞 संपर्क: ${facts.phone}`);
  lines.push(`🔗 पूरी जानकारी: ${facts.link}`);
  lines.push('', `अपना बिज़नेस भी मुफ़्त में जोड़िए: ${siteUrl}`);
  lines.push('', hashtagsFor(candidate));
  return lines.join('\n');
}

export function buildTemplateCaption(candidate, siteUrl) {
  const facts = businessFacts(candidate);
  return `${buildBody(candidate, facts)}\n\n${buildFooter(candidate, facts, siteUrl)}`;
}

function buildPrompt(candidate, facts) {
  const details = [
    `पोस्ट का प्रकार: ${facts.type === 'offer' ? 'खास ऑफर' : facts.type === 'featured' ? 'फ़ीचर्ड बिज़नेस' : 'नया बिज़नेस'}`,
    `बिज़नेस का नाम: ${facts.businessName}`,
    `श्रेणी: ${facts.category || 'नहीं दिया गया'}`,
    `उप-श्रेणी: ${facts.subcategory || 'नहीं दी गई'}`,
    `क्षेत्र: ${facts.area || 'नहीं दिया गया'}`,
    `शहर: ${facts.city || 'नहीं दिया गया'}`,
    `ज़िला: ${facts.district || 'नहीं दिया गया'}`,
    `विवरण: ${facts.description || 'नहीं दिया गया'}`,
  ];
  if (facts.type === 'offer') {
    details.push(`ऑफर: ${facts.offerName}`);
    details.push(`छूट: ${facts.discount ? `${facts.discount}%` : 'नहीं दी गई'}`);
    details.push(`वैधता: ${[facts.startDate, facts.endDate].filter(Boolean).join(' से ') || 'नहीं दी गई'}`);
  }

  return [
    'आप "पटना बिज़नेस डायरेक्टरी" (patnabiz.in) के लिए Facebook पोस्ट लिखने वाले हिंदी कॉपीराइटर हैं।',
    'नीचे दी गई जानकारी के आधार पर शुद्ध हिंदी (देवनागरी) में एक आकर्षक Facebook पोस्ट लिखिए।',
    '',
    'नियम:',
    '1. केवल दी गई जानकारी का उपयोग करें। कोई नया तथ्य, कीमत, छूट, रेटिंग या दावा न जोड़ें।',
    '2. 2-3 छोटे पैराग्राफ लिखें, कुल 70-110 शब्द।',
    '3. 2-3 उपयुक्त इमोजी का उपयोग करें, लेकिन ज़रूरत से ज़्यादा नहीं।',
    '4. लिंक, URL, फ़ोन नंबर, हैशटैग या "संपर्क" वाली लाइन न लिखें — वे हम खुद जोड़ेंगे।',
    '5. झूठी या बढ़ा-चढ़ाकर बात न लिखें। सरल, भरोसेमंद और स्थानीय भाषा रखें।',
    '6. सिर्फ़ पोस्ट का मुख्य टेक्स्ट लौटाएँ, कोई शीर्षक या व्याख्या नहीं।',
    '',
    'जानकारी:',
    ...details.map((line) => `- ${line}`),
  ].join('\n');
}

async function polishWithGemini(candidate, facts, { apiKey, model }) {
  const response = await fetch(
    `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildPrompt(candidate, facts) }] }],
        generationConfig: { temperature: 0.75, maxOutputTokens: 800 },
      }),
      signal: AbortSignal.timeout(25000),
    },
  );

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Gemini request failed (${response.status}): ${body.slice(0, 240)}`);
  }

  const payload = await response.json();
  const text = (payload.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text || '')
    .join('')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^\s*#.*$/gm, '')
    .replace(/\*\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (clean(text).length < 80) return null;
  return text;
}

export async function buildCaption(candidate, { siteUrl, geminiApiKey, geminiModel = 'gemini-2.5-flash' }) {
  const facts = businessFacts(candidate);
  const template = buildTemplateCaption(candidate, siteUrl);
  if (!geminiApiKey) {
    return { text: template, source: 'template', aiError: null };
  }
  try {
    const polished = await polishWithGemini(candidate, facts, { apiKey: geminiApiKey, model: geminiModel });
    if (!polished) return { text: template, source: 'template', aiError: 'Gemini returned an empty caption.' };
    const footer = buildFooter(candidate, facts, siteUrl);
    return { text: `${polished}\n\n${footer}`, source: 'ai', aiError: null };
  } catch (error) {
    return { text: template, source: 'template', aiError: error?.message || String(error) };
  }
}
