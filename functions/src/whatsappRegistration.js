const crypto = require('crypto');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');

if (!getApps().length) initializeApp();
const db = getFirestore();

const WA_VERIFY_TOKEN = defineSecret('WHATSAPP_VERIFY_TOKEN');
const WA_ACCESS_TOKEN = defineSecret('WHATSAPP_ACCESS_TOKEN');
const WA_PHONE_NUMBER_ID = defineSecret('WHATSAPP_PHONE_NUMBER_ID');
const WA_APP_SECRET = defineSecret('WHATSAPP_APP_SECRET');
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

const REGION = 'asia-south1';
const FIELDS = [
  { key: 'businessName', label: 'व्यवसाय का नाम', required: true },
  { key: 'category', label: 'बिजनेस कैटेगरी', required: true },
  { key: 'ownerName', label: 'मालिक का नाम', required: true },
  { key: 'district', label: 'जिला', required: true },
  { key: 'city', label: 'शहर/क्षेत्र', required: true },
  { key: 'address', label: 'पूरा दुकान/ऑफिस पता', required: true },
  { key: 'description', label: 'व्यवसाय का छोटा विवरण', required: true },
];

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '').slice(-10);
}
function safeText(value, max = 500) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function verifySignature(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret || !signature.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const received = signature.slice(7);
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}
async function aiExtract(text, field, existing) {
  let key = '';
  try { key = GEMINI_API_KEY.value() || ''; } catch { key = ''; }
  if (!key) return safeText(text, field.key === 'description' ? 1000 : 200);
  const prompt = [
    'You are a multilingual business-registration assistant for Patna Business Directory.',
    'Extract the answer for the requested field from the user message. Do not invent facts.',
    'Return ONLY JSON with keys: value (string), reply (short Hindi response).',
    'If the message does not answer the field, value must be empty.',
    'Current field: ' + field.key + ' (' + field.label + ').',
    'Already collected: ' + JSON.stringify(existing),
    'User message: ' + text,
  ].join('\n');
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(key), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } }),
    });
    if (!response.ok) return safeText(text, field.key === 'description' ? 1000 : 200);
    const payload = await response.json();
    const output = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(output);
    return { value: safeText(parsed.value, field.key === 'description' ? 1000 : 200), reply: safeText(parsed.reply, 300) };
  } catch {
    return safeText(text, field.key === 'description' ? 1000 : 200);
  }
}
async function sendWhatsApp(to, text) {
  const token = WA_ACCESS_TOKEN.value();
  const phoneId = WA_PHONE_NUMBER_ID.value();
  if (!token || !phoneId) throw new Error('WhatsApp credentials are not configured');
  const url = 'https://graph.facebook.com/v21.0/' + encodeURIComponent(phoneId) + '/messages';
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { body: String(text).slice(0, 4000) } }),
  });
  if (!response.ok) throw new Error('WhatsApp send failed with HTTP ' + response.status);
}
function buildSummary(data) {
  return [
    'आपकी बिजनेस लिस्टिंग तैयार है 🎉',
    '',
    'बिजनेस: ' + (data.businessName || '-'),
    'कैटेगरी: ' + (data.category || '-'),
    'मालिक: ' + (data.ownerName || '-'),
    'जिला: ' + (data.district || '-'),
    'शहर/क्षेत्र: ' + (data.city || '-'),
    'पता: ' + (data.address || '-'),
    'विवरण: ' + (data.description || '-'),
    '',
    'सबमिट करने के लिए YES लिखें। किसी जानकारी को बदलने के लिए EDIT लिखें, या CANCEL लिखकर रुकें।',
  ].join('\n');
}
async function processMessageCore(phone, text) {
  const sessionRef = db.collection('whatsapp_registration_sessions').doc(phone);
  const sessionSnap = await sessionRef.get();
  const session = sessionSnap.exists ? sessionSnap.data() : { data: {}, step: 0, state: 'collecting' };
  const input = safeText(text, 1500);
  const upper = input.toUpperCase();

  if (['CANCEL', 'CANCEL REGISTRATION', 'रद्द', 'बंद'].includes(upper)) {
    await sessionRef.delete().catch(() => {});
    await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
    return 'रजिस्ट्रेशन रोक दिया गया है। जब चाहें START लिखकर फिर शुरू कर सकते हैं।';
  }
  if (['START', 'REGISTER', 'REGISTRATION', 'शुरू', 'रजिस्टर'].includes(upper) && session.step === 0 && Object.keys(session.data || {}).length === 0) {
    await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
    return 'नमस्कार! 👋 Patna Business Directory पर आपका व्यवसाय मुफ्त रजिस्टर किया जा सकता है।\\n\\nसबसे पहले अपने व्यवसाय का नाम बताएं।';
  }
  if (session.state === 'confirm') {
    if (['YES', 'Y', 'हाँ', 'हां', 'CONFIRM', 'जी', 'ठीक'].includes(upper)) {
      const submissionRef = db.collection('whatsapp_registration_submissions').doc();
      await submissionRef.create({
        ...session.data,
        phone,
        source: 'whatsapp',
        status: 'pending_review',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        conversationId: phone,
      });
      await sessionRef.delete();
      await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
      return 'धन्यवाद! ✅ आपकी जानकारी Admin Approval के लिए भेज दी गई है। स्वीकृति के बाद आपको WhatsApp पर सूचना मिलेगी।\\nRegistration ID: ' + submissionRef.id;
    }
    if (['EDIT', 'बदलें', 'सुधार'].includes(upper)) {
      session.step = 0;
      session.state = 'collecting';
      session.data = {};
      await sessionRef.set(session, { merge: true });
      await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
      return 'ठीक है, हम जानकारी दोबारा भरेंगे। आपके व्यवसाय का नाम क्या है?';
    }
    await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
    return 'कृपया YES लिखकर सबमिट करें, EDIT लिखकर जानकारी दोबारा भरें, या CANCEL लिखें।';
  }

  const field = FIELDS[Number(session.step || 0)];
  if (!field) {
    session.state = 'confirm';
    await sessionRef.set(session, { merge: true });
    await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
    return buildSummary(session.data);
  }
  const extracted = await aiExtract(input, field, session.data || {});
  const value = typeof extracted === 'string' ? extracted : extracted.value;
  if (!value) {
    await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
    return 'मुझे यह जानकारी समझ नहीं आई। कृपया ' + field.label + ' बताएं।';
  }
  session.data[field.key] = value;
  session.step = Number(session.step || 0) + 1;
  const next = FIELDS[session.step];
  if (next) {
    session.state = 'collecting';
    await sessionRef.set(session, { merge: true });
    await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
    return 'धन्यवाद! ' + next.label + ' बताएं।';
  }
  session.state = 'confirm';
  await sessionRef.set(session, { merge: true });
  await msgRef.create({ processedAt: FieldValue.serverTimestamp() });
  return buildSummary(session.data);
}

async function processMessage(phone, messageId, text) {
  const msgRef = db.collection('whatsapp_processed_messages').doc(messageId);
  const reserved = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(msgRef);
    if (snapshot.exists && snapshot.data()?.status !== 'failed') return false;
    transaction.set(msgRef, { status: 'processing', receivedAt: FieldValue.serverTimestamp() });
    return true;
  });
  if (!reserved) return null;
  try {
    const reply = await processMessageCore(phone, text);
    await msgRef.update({ status: 'processed', processedAt: FieldValue.serverTimestamp() });
    return reply;
  } catch (error) {
    await msgRef.update({ status: 'failed', failedAt: FieldValue.serverTimestamp() }).catch(() => {});
    throw error;
  }
}

exports.whatsappRegistrationWebhook = onRequest({
  region: REGION,
  secrets: [WA_VERIFY_TOKEN, WA_ACCESS_TOKEN, WA_PHONE_NUMBER_ID, WA_APP_SECRET, GEMINI_API_KEY],
  maxInstances: 10,
}, async (req, res) => {
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === WA_VERIFY_TOKEN.value() && typeof challenge === 'string') return res.status(200).send(challenge);
    return res.sendStatus(403);
  }
  if (req.method !== 'POST') return res.sendStatus(405);
  const rawBody = req.rawBody;
  const signature = req.get('x-hub-signature-256');
  if (!verifySignature(rawBody, signature, WA_APP_SECRET.value())) return res.sendStatus(401);
  res.sendStatus(200);
  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
  for (const entry of entries) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      for (const message of value.messages || []) {
        if (message.type !== 'text' || !message.from || !message.id) continue;
        const phone = normalizePhone(message.from);
        try {
          const reply = await processMessage(phone, message.id, message.text?.body || '');
          if (reply) await sendWhatsApp(phone, reply);
        } catch (error) {
          // Do not log message bodies, phone numbers, tokens, or customer data.
          console.error('WhatsApp registration processing failed:', error?.message || 'unknown error');
        }
      }
    }
  }
});
