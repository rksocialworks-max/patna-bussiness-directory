// Branded 1080x1080 poster generation for Facebook posts.
// Uses sharp + SVG so the daily workflow does not need a headless browser.

import path from 'node:path';
import sharp from 'sharp';
import { formatHindiDate, locationLine } from './caption.mjs';

const WIDTH = 1080;
const HEIGHT = 1080;
const COLORS = {
  cream: '#FFF8EC',
  navy: '#304878',
  gold: '#E59700',
  red: '#D64545',
  green: '#168A63',
  white: '#FFFFFF',
  ink: '#1F2A44',
  muted: '#5B6780',
};
const FONT = "'Noto Sans Devanagari','Nirmala UI','Mangal','DejaVu Sans',sans-serif";

function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function trimTo(text, maxLength) {
  const value = clean(text);
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1).replace(/\s+\S*$/, '')}…`;
}

const XML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => XML_ESCAPES[char]);
}

function wrapText(value, maxChars, maxLines) {
  const words = clean(value).split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const safeWord = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
    if (!line) {
      line = safeWord;
    } else if (`${line} ${safeWord}`.length <= maxChars) {
      line = `${line} ${safeWord}`;
    } else {
      lines.push(line);
      line = safeWord;
      if (lines.length === maxLines) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    const original = words.join(' ');
    if (original.length > joined.length) {
      lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s+\S*$/, '')}…`;
    }
  }
  return lines;
}

function categoryLine(business) {
  const category = clean(business.category_c);
  const subcategory = clean(business.subcategory_c);
  if (category && subcategory) return `${category} · ${subcategory}`;
  return category || subcategory || 'स्थानीय बिज़नेस';
}

function titleSizeFor(title) {
  if (title.length <= 16) return 84;
  if (title.length <= 28) return 70;
  if (title.length <= 42) return 60;
  return 50;
}

function charsForSize(size) {
  return Math.max(14, Math.floor(900 / (size * 0.56)));
}

function textLine(x, y, text, { size, weight = 700, fill = COLORS.ink, anchor = 'middle', letterSpacing = 0 } = {}) {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}"${letterSpacing ? ` letter-spacing="${letterSpacing}"` : ''}>${esc(text)}</text>`;
}

function badge(text, fill) {
  const width = Math.min(700, 74 + text.length * 25);
  const x = Math.round((WIDTH - width) / 2);
  return [
    `<rect x="${x}" y="252" width="${width}" height="60" rx="30" fill="${fill}" />`,
    textLine(WIDTH / 2, 292, text, { size: 30, fill: COLORS.white }),
  ].join('');
}

function colorStrips(y) {
  const segment = WIDTH / 4;
  return [
    ['gold', COLORS.gold],
    ['navy', COLORS.navy],
    ['red', COLORS.red],
    ['green', COLORS.green],
  ].map(([, fill], index) => `<rect x="${Math.round(index * segment)}" y="${y}" width="${Math.ceil(segment)}" height="8" fill="${fill}" />`).join('');
}

function buildBusinessSvg(candidate) {
  const business = candidate.business;
  const title = clean(business.Name) || 'स्थानीय बिज़नेस';
  const titleSize = titleSizeFor(title);
  const titleLines = wrapText(title, charsForSize(titleSize), 3);
  const lineHeight = Math.round(titleSize * 1.18);
  const firstBaseline = 396;
  const lastBaseline = firstBaseline + (titleLines.length - 1) * lineHeight;

  const category = categoryLine(business);
  const location = locationLine(business);
  const locationLines = wrapText(location, 52, 2);
  const description = trimTo(business.description_c, 118);
  const descriptionLines = description ? wrapText(description, 52, 2) : [];
  const phone = clean(business.phone_c || business.whatsapp_c);

  const categoryY = lastBaseline + 58;
  const locationStart = categoryY + 44;
  const descriptionStart = locationStart + (locationLines.length - 1) * 40 + 56;
  const phoneY = descriptionStart + descriptionLines.length * 42 + (descriptionLines.length ? 22 : 0);

  return [
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.cream}" />`,
    `<rect width="${WIDTH}" height="210" fill="${COLORS.white}" />`,
    colorStrips(210),
    badge(candidate.type === 'featured' ? 'आज का फ़ीचर्ड बिज़नेस' : 'नया बिज़नेस', candidate.type === 'featured' ? COLORS.navy : COLORS.green),
    ...titleLines.map((line, index) => textLine(WIDTH / 2, firstBaseline + index * lineHeight, line, {
      size: titleSize,
      fill: COLORS.navy,
    })),
    textLine(WIDTH / 2, categoryY, category, { size: 31, fill: COLORS.gold }),
    ...locationLines.map((line, index) => textLine(WIDTH / 2, locationStart + index * 40, line, {
      size: 30,
      weight: 500,
      fill: COLORS.muted,
    })),
    ...descriptionLines.map((line, index) => textLine(WIDTH / 2, descriptionStart + index * 42, line, {
      size: 30,
      weight: 500,
      fill: COLORS.ink,
    })),
    phone ? textLine(WIDTH / 2, phoneY, `संपर्क: ${phone}`, { size: 31, fill: COLORS.red }) : '',
    colorStrips(892),
    `<rect y="900" width="${WIDTH}" height="180" fill="${COLORS.navy}" />`,
    textLine(WIDTH / 2, 970, 'www.patnabiz.in', { size: 44, fill: COLORS.white, letterSpacing: 1 }),
    textLine(WIDTH / 2, 1022, 'अपना बिज़नेस मुफ़्त में जोड़िए', { size: 27, weight: 600, fill: COLORS.gold }),
  ].join('');
}

function buildOfferSvg(candidate) {
  const offer = candidate.offer;
  const business = candidate.business;
  const title = clean(offer.Name) || 'खास ऑफर';
  const titleSize = titleSizeFor(title);
  const titleLines = wrapText(title, charsForSize(titleSize), 3);
  const lineHeight = Math.round(titleSize * 1.18);
  const firstBaseline = 396;
  const lastBaseline = firstBaseline + (titleLines.length - 1) * lineHeight;

  const businessName = clean(business.Name);
  const discount = clean(offer.discount_c);
  const start = formatHindiDate(offer.start_date_c);
  const end = formatHindiDate(offer.end_date_c);
  const validity = [start, end].filter(Boolean).join(' से ');
  const validityLines = validity ? wrapText(`${validity}${end ? ' तक' : ''}`, 48, 2) : [];
  const description = trimTo(offer.description_c || business.description_c, 108);
  const descriptionLines = description ? wrapText(description, 54, 2) : [];
  const phone = clean(business.phone_c || business.whatsapp_c);

  let cursor = lastBaseline + 54;
  const businessY = cursor;
  cursor = discount ? businessY + 88 : businessY + 52;
  const discountY = cursor;
  cursor = (discount ? discountY : businessY) + 50;
  const validityStart = cursor;
  cursor = validityStart + validityLines.length * 38 + (validityLines.length ? 16 : 0);
  const descriptionStart = cursor;
  cursor = descriptionStart + descriptionLines.length * 40 + (descriptionLines.length ? 18 : 0);
  const phoneY = cursor;

  return [
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.cream}" />`,
    `<rect width="${WIDTH}" height="210" fill="${COLORS.white}" />`,
    colorStrips(210),
    badge('खास ऑफर', COLORS.red),
    ...titleLines.map((line, index) => textLine(WIDTH / 2, firstBaseline + index * lineHeight, line, {
      size: titleSize,
      fill: COLORS.navy,
    })),
    textLine(WIDTH / 2, businessY, businessName, { size: 33, weight: 600, fill: COLORS.ink }),
    discount ? textLine(WIDTH / 2, discountY, `${discount}% छूट`, { size: 72, fill: COLORS.gold }) : '',
    ...validityLines.map((line, index) => textLine(WIDTH / 2, validityStart + index * 38, `मान्य: ${line}`, {
      size: 27,
      weight: 500,
      fill: COLORS.muted,
    })),
    ...descriptionLines.map((line, index) => textLine(WIDTH / 2, descriptionStart + index * 40, line, {
      size: 29,
      weight: 500,
      fill: COLORS.ink,
    })),
    phone ? textLine(WIDTH / 2, phoneY, `संपर्क: ${phone}`, { size: 30, fill: COLORS.red }) : '',
    colorStrips(892),
    `<rect y="900" width="${WIDTH}" height="180" fill="${COLORS.navy}" />`,
    textLine(WIDTH / 2, 970, 'www.patnabiz.in', { size: 44, fill: COLORS.white, letterSpacing: 1 }),
    textLine(WIDTH / 2, 1022, 'अपना बिज़नेस मुफ़्त में जोड़िए', { size: 27, weight: 600, fill: COLORS.gold }),
  ].join('');
}

async function loadLogo(repoRoot) {
  const logoPath = path.join(repoRoot, 'public', 'brand-logo.jpeg');
  try {
    return await sharp(logoPath)
      .resize({ width: 430, withoutEnlargement: true })
      .png()
      .toBuffer({ resolveWithObject: true });
  } catch {
    return null;
  }
}

export { buildBusinessSvg, buildOfferSvg };

export async function renderPoster(candidate, { repoRoot }) {
  const inner = candidate.type === 'offer' ? buildOfferSvg(candidate) : buildBusinessSvg(candidate);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${inner}</svg>`;
  const base = await sharp(Buffer.from(svg)).png().toBuffer();
  const logo = await loadLogo(repoRoot);
  if (!logo) return base;

  return sharp(base)
    .composite([{
      input: logo.data,
      top: 28,
      left: Math.round((WIDTH - logo.info.width) / 2),
    }])
    .png()
    .toBuffer();
}
