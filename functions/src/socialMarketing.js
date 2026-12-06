const { getApps, initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { defineSecret } = require('firebase-functions/params');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');

if (!getApps().length) initializeApp();

const db = getFirestore();
const REGION = 'asia-south1';
const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');
const META_PAGE_ID = defineSecret('META_PAGE_ID');
const META_PAGE_ACCESS_TOKEN = defineSecret('META_PAGE_ACCESS_TOKEN');
const META_GRAPH_VERSION = 'v27.0';
const DEFAULT_POST_TIMES = ['09:00', '13:00', '18:00'];

function requireAdmin(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to manage Facebook Marketing.');
  }
  const role = request.auth.token.role || request.auth.token.profile;
  if (request.auth.token.superAdmin !== true && role !== 'Admin_c') {
    throw new HttpsError('permission-denied', 'Only an Admin can manage Facebook Marketing.');
  }
}

function secretIsConfigured(secret) {
  try {
    return Boolean(secret.value());
  } catch {
    return false;
  }
}

function toIso(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return null;
}

function normalizeScheduleTimes(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 4) {
    throw new HttpsError('invalid-argument', 'Choose between one and four daily posting times.');
  }
  const times = [...new Set(value.map((item) => String(item).trim()))];
  if (times.length !== value.length || times.some((item) => !/^([01]\\d|2[0-3]):[0-5]\\d$/.test(item))) {
    throw new HttpsError('invalid-argument', 'Posting times must use HH:MM format without duplicates.');
  }
  const sorted = times.sort();
  const minuteValues = sorted.map((time) => {
    const [hour, minute] = time.split(':').map(Number);
    return hour * 60 + minute;
  });
  for (let index = 1; index < minuteValues.length; index += 1) {
    if (minuteValues[index] - minuteValues[index - 1] < 15) {
      throw new HttpsError('invalid-argument', 'Keep at least 15 minutes between automatic posting slots.');
    }
  }
  return sorted;
}

async function getApprovedBusinessFacts() {
  const [businessSnapshot, offerSnapshot] = await Promise.all([
    db.collection('businesses').where('status_c', '==', 'Approved').limit(6).get(),
    db.collection('offers').where('status_c', '==', 'Approved').limit(4).get(),
  ]);

  const businesses = businessSnapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      name: String(data.Name || '').slice(0, 120),
      category: String(data.category_c || '').slice(0, 80),
      district: String(data.district_c || '').slice(0, 80),
      description: String(data.description_c || '').slice(0, 240),
    };
  });

  const offers = offerSnapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      title: String(data.Name || '').slice(0, 120),
      description: String(data.description_c || '').slice(0, 240),
      discount: String(data.discount_c || '').slice(0, 80),
    };
  });

  return { businesses, offers };
}

async function generateCaption(topic = 'latest local business updates') {
  const apiKey = OPENAI_API_KEY.value();
  if (!apiKey) {
    throw new HttpsError('failed-precondition', 'OPENAI_API_KEY is not configured in Firebase Secret Manager.');
  }

  const facts = await getApprovedBusinessFacts();
  const prompt = [
    'You are the social media writer for Patna Business Directory (https://patnabiz.in).',
    'Write one useful, engaging Facebook Page post in natural Hindi. English business names may remain in English.',
    'Use only the verified facts in the supplied data. Never invent discounts, phone numbers, addresses, testimonials, statistics, or guarantees.',
    'Promote local discovery and invite business owners to register at https://patnabiz.in.',
    'Keep the post concise, friendly, non-repetitive, and suitable for a general audience. Add 3 to 5 relevant hashtags.',
    'Return JSON only with keys: title and message. The message must contain the full caption.',
    'Requested topic: ' + String(topic).slice(0, 180),
    'Verified website data: ' + JSON.stringify(facts),
  ].join('\\n');

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.7,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Create accurate, original social media copy. Return valid JSON.' },
        { role: 'user', content: prompt },
      ],
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpsError('unavailable', payload.error?.message || 'AI content generation failed.');
  }

  let parsed;
  try {
    parsed = JSON.parse(payload.choices?.[0]?.message?.content || '{}');
  } catch {
    throw new HttpsError('internal', 'AI returned an invalid post format. Please try again.');
  }

  const title = String(parsed.title || 'Patna Business Directory Update').trim().slice(0, 140);
  const message = String(parsed.message || '').trim().slice(0, 5000);
  if (message.length < 30) {
    throw new HttpsError('internal', 'AI generated an incomplete post. Please try again.');
  }
  return { title, message };
}

async function publishToFacebook(message) {
  const pageId = META_PAGE_ID.value();
  const accessToken = META_PAGE_ACCESS_TOKEN.value();
  if (!pageId || !accessToken) {
    throw new HttpsError('failed-precondition', 'META_PAGE_ID and META_PAGE_ACCESS_TOKEN must be configured in Firebase Secret Manager.');
  }

  const body = new URLSearchParams({
    message,
    access_token: accessToken,
  });
  const response = await fetch('https://graph.facebook.com/' + META_GRAPH_VERSION + '/' + encodeURIComponent(pageId) + '/feed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.id) {
    const detail = result.error?.message || 'Facebook did not confirm the post.';
    throw new HttpsError('unavailable', detail);
  }
  return result.id;
}

async function publishPostDocument(postId) {
  const postRef = db.collection('social_posts').doc(postId);
  const lock = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(postRef);
    if (!snapshot.exists) return { skip: true };
    const post = snapshot.data();
    if (post.status_c === 'Published' || post.status_c === 'Publishing') return { skip: true };
    if (!['Draft', 'Scheduled', 'Failed'].includes(post.status_c)) return { skip: true };
    transaction.update(postRef, {
      status_c: 'Publishing',
      last_error_c: FieldValue.delete(),
      ModifiedOn: FieldValue.serverTimestamp(),
    });
    return { message: post.message_c };
  });

  if (lock.skip) return { skipped: true };
  try {
    const facebookPostId = await publishToFacebook(lock.message);
    await postRef.update({
      status_c: 'Published',
      facebook_post_id_c: facebookPostId,
      published_at_c: FieldValue.serverTimestamp(),
      ModifiedOn: FieldValue.serverTimestamp(),
    });
    return { published: true, facebookPostId };
  } catch (error) {
    await postRef.update({
      status_c: 'Failed',
      last_error_c: String(error.message || 'Facebook publishing failed').slice(0, 500),
      ModifiedOn: FieldValue.serverTimestamp(),
    });
    throw error;
  }
}

exports.getSocialMarketingDashboard = onCall(
  { region: REGION, enforceAppCheck: true, secrets: [OPENAI_API_KEY, META_PAGE_ID, META_PAGE_ACCESS_TOKEN] },
  async (request) => {
    requireAdmin(request);
    const [settingsSnapshot, postsSnapshot] = await Promise.all([
      db.collection('social_agent_settings').doc('primary').get(),
      db.collection('social_posts').orderBy('created_at_c', 'desc').limit(30).get(),
    ]);
    const settings = settingsSnapshot.exists ? settingsSnapshot.data() : {
      enabled_c: false,
      schedule_times_c: DEFAULT_POST_TIMES,
      timezone_c: 'Asia/Kolkata',
    };
    return {
      settings: {
        enabled: settings.enabled_c === true,
        scheduleTimes: Array.isArray(settings.schedule_times_c) ? settings.schedule_times_c : DEFAULT_POST_TIMES,
        timezone: settings.timezone_c || 'Asia/Kolkata',
      },
      integration: {
        aiConfigured: secretIsConfigured(OPENAI_API_KEY),
        facebookConfigured: secretIsConfigured(META_PAGE_ID) && secretIsConfigured(META_PAGE_ACCESS_TOKEN),
      },
      posts: postsSnapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          title: data.title_c || 'Facebook Post',
          message: data.message_c || '',
          status: data.status_c || 'Draft',
          scheduledAt: toIso(data.scheduled_at_c),
          publishedAt: toIso(data.published_at_c),
          error: data.last_error_c || '',
          createdAt: toIso(data.created_at_c),
        };
      }),
    };
  },
);

exports.saveSocialMarketingSettings = onCall(
  { region: REGION, enforceAppCheck: true, secrets: [OPENAI_API_KEY, META_PAGE_ID, META_PAGE_ACCESS_TOKEN] },
  async (request) => {
    requireAdmin(request);
    const enabled = request.data?.enabled === true;
    const times = normalizeScheduleTimes(request.data?.scheduleTimes);
    if (enabled && (!secretIsConfigured(OPENAI_API_KEY) || !secretIsConfigured(META_PAGE_ID) || !secretIsConfigured(META_PAGE_ACCESS_TOKEN))) {
      throw new HttpsError('failed-precondition', 'Configure OpenAI and Meta secrets before enabling automatic posting.');
    }
    await db.collection('social_agent_settings').doc('primary').set({
      enabled_c: enabled,
      schedule_times_c: times,
      timezone_c: 'Asia/Kolkata',
      updated_by_c: request.auth.uid,
      ModifiedOn: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { success: true, enabled, scheduleTimes: times };
  },
);

exports.generateSocialPostDraft = onCall(
  { region: REGION, enforceAppCheck: true, secrets: [OPENAI_API_KEY] },
  async (request) => {
    requireAdmin(request);
    const draft = await generateCaption(request.data?.topic || 'latest business updates');
    const ref = await db.collection('social_posts').add({
      title_c: draft.title,
      message_c: draft.message,
      status_c: 'Draft',
      source_c: 'AI',
      created_by_c: request.auth.uid,
      created_at_c: FieldValue.serverTimestamp(),
      ModifiedOn: FieldValue.serverTimestamp(),
    });
    return { id: ref.id, ...draft, status: 'Draft' };
  },
);

exports.createSocialPost = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    requireAdmin(request);
    const title = typeof request.data?.title === 'string' ? request.data.title.trim().slice(0, 140) : '';
    const message = typeof request.data?.message === 'string' ? request.data.message.trim().slice(0, 5000) : '';
    const scheduledAtInput = request.data?.scheduledAt;
    if (!message || message.length < 20) {
      throw new HttpsError('invalid-argument', 'Write a Facebook caption of at least 20 characters.');
    }
    let scheduledAt = null;
    if (scheduledAtInput) {
      const date = new Date(scheduledAtInput);
      if (Number.isNaN(date.getTime()) || date.getTime() < Date.now() + 60000) {
        throw new HttpsError('invalid-argument', 'Choose a future posting time at least one minute from now.');
      }
      if (date.getTime() > Date.now() + 90 * 24 * 60 * 60 * 1000) {
        throw new HttpsError('invalid-argument', 'Posts can be scheduled up to 90 days ahead.');
      }
      scheduledAt = Timestamp.fromDate(date);
    }
    const ref = await db.collection('social_posts').add({
      title_c: title || 'Facebook Post',
      message_c: message,
      status_c: scheduledAt ? 'Scheduled' : 'Draft',
      scheduled_at_c: scheduledAt,
      source_c: 'Admin',
      created_by_c: request.auth.uid,
      created_at_c: FieldValue.serverTimestamp(),
      ModifiedOn: FieldValue.serverTimestamp(),
    });
    return { success: true, id: ref.id, status: scheduledAt ? 'Scheduled' : 'Draft' };
  },
);

exports.publishSocialPostNow = onCall(
  { region: REGION, enforceAppCheck: true, secrets: [META_PAGE_ID, META_PAGE_ACCESS_TOKEN] },
  async (request) => {
    requireAdmin(request);
    const postId = typeof request.data?.postId === 'string' ? request.data.postId.trim() : '';
    if (!postId || postId.length > 128) throw new HttpsError('invalid-argument', 'A valid post ID is required.');
    const result = await publishPostDocument(postId);
    return { success: result.published === true, ...result };
  },
);

exports.autoPublishSocialPosts = onSchedule(
  {
    schedule: 'every 15 minutes',
    timeZone: 'Asia/Kolkata',
    region: REGION,
    retryCount: 2,
    secrets: [OPENAI_API_KEY, META_PAGE_ID, META_PAGE_ACCESS_TOKEN],
  },
  async () => {
    const now = new Date();
    const settingsSnapshot = await db.collection('social_agent_settings').doc('primary').get();
    const settings = settingsSnapshot.exists ? settingsSnapshot.data() : {};
    const due = await db.collection('social_posts')
      .where('status_c', '==', 'Scheduled')
      .limit(50)
      .get();

    for (const document of due.docs) {
      const scheduledAt = document.data().scheduled_at_c;
      if (!scheduledAt || typeof scheduledAt.toMillis !== 'function' || scheduledAt.toMillis() > now.getTime()) continue;
      try {
        await publishPostDocument(document.id);
      } catch (error) {
        console.error('Scheduled Facebook post failed:', document.id, error.message);
      }
    }

    if (settings.enabled_c !== true) return;
    if (!secretIsConfigured(OPENAI_API_KEY) || !secretIsConfigured(META_PAGE_ID) || !secretIsConfigured(META_PAGE_ACCESS_TOKEN)) {
      console.warn('Automatic Facebook posting is enabled but required secrets are missing.');
      return;
    }

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const dateKey = values.year + '-' + values.month + '-' + values.day;
    const currentMinutes = Number(values.hour) * 60 + Number(values.minute);
    const times = Array.isArray(settings.schedule_times_c) ? settings.schedule_times_c : DEFAULT_POST_TIMES;
    const slot = times.find((time) => {
      const [hour, minute] = time.split(':').map(Number);
      const difference = currentMinutes - (hour * 60 + minute);
      return difference >= 0 && difference < 15;
    });
    if (!slot) return;

    const autoPostId = 'auto_' + dateKey + '_' + slot.replace(':', '');
    const postRef = db.collection('social_posts').doc(autoPostId);
    try {
      await postRef.create({
        title_c: 'Daily AI Marketing Post',
        message_c: '',
        status_c: 'Generating',
        source_c: 'AI Automation',
        schedule_slot_c: slot,
        created_at_c: FieldValue.serverTimestamp(),
        ModifiedOn: FieldValue.serverTimestamp(),
      });
    } catch (error) {
      if (error.code === 6 || error.code === 'already-exists') return;
      throw error;
    }

    try {
      const draft = await generateCaption('daily scheduled post for ' + dateKey + ' at ' + slot);
      await postRef.update({
        title_c: draft.title,
        message_c: draft.message,
        status_c: 'Publishing',
        ModifiedOn: FieldValue.serverTimestamp(),
      });
      const facebookPostId = await publishToFacebook(draft.message);
      await postRef.update({
        status_c: 'Published',
        facebook_post_id_c: facebookPostId,
        published_at_c: FieldValue.serverTimestamp(),
        ModifiedOn: FieldValue.serverTimestamp(),
      });
    } catch (error) {
      await postRef.update({
        status_c: 'Failed',
        last_error_c: String(error.message || 'Automatic posting failed').slice(0, 500),
        ModifiedOn: FieldValue.serverTimestamp(),
      });
      console.error('AI Facebook post generation/publishing failed:', error.message);
    }
  },
);
