import { useEffect } from 'react';

export const SITE_URL = 'https://patnabiz.in';
export const SITE_NAME = 'Patna Business Directory';
export const DEFAULT_TITLE = 'Patna Business Directory | Bihar Local Businesses, Shops & Services';
export const DEFAULT_DESCRIPTION = 'Patna और बिहार के verified local businesses, shops, services, doctors, restaurants और professionals खोजें। Category, district और city के हिसाब से भरोसेमंद बिज़नेस ढूँढें।';
export const DEFAULT_IMAGE = `${SITE_URL}/brand-logo.jpeg`;

export function absoluteUrl(value) {
  if (!value) return `${SITE_URL}/`;
  if (/^https?:\/\//i.test(value)) return value;
  return `${SITE_URL}${value.startsWith('/') ? value : `/${value}`}`;
}

function setMeta(attribute, key, content) {
  if (content == null || content === '') return;
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', String(content));
}

function setLink(rel, href) {
  if (!href) return;
  let element = document.head.querySelector(`link[rel="${rel}"]`);
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', rel);
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
}

function clampDescription(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= 160) return text;
  return `${text.slice(0, 157).trimEnd()}…`;
}

function applyJsonLd(value) {
  const existing = document.getElementById('seo-jsonld');
  if (!value) {
    existing?.remove();
    return;
  }
  const element = existing ?? document.createElement('script');
  element.id = 'seo-jsonld';
  element.type = 'application/ld+json';
  element.textContent = value;
  if (!existing) document.head.appendChild(element);
}

export function applySeo({
  title,
  description,
  canonical,
  image,
  type = 'website',
  noindex = false,
  keywords,
  jsonLd,
}) {
  const pageTitle = title
    ? (String(title).includes(SITE_NAME) ? String(title) : `${title} | ${SITE_NAME}`)
    : DEFAULT_TITLE;
  const pageDescription = clampDescription(description || DEFAULT_DESCRIPTION);
  const pageCanonical = absoluteUrl(canonical || `${window.location.origin}${window.location.pathname}`);
  const pageImage = absoluteUrl(image || DEFAULT_IMAGE);
  const robots = noindex
    ? 'noindex, nofollow, noarchive'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  document.title = pageTitle;
  setMeta('name', 'description', pageDescription);
  setMeta('name', 'robots', robots);
  setMeta('name', 'googlebot', robots);
  if (keywords) setMeta('name', 'keywords', keywords);

  setMeta('property', 'og:title', pageTitle);
  setMeta('property', 'og:description', pageDescription);
  setMeta('property', 'og:url', pageCanonical);
  setMeta('property', 'og:type', type);
  setMeta('property', 'og:image', pageImage);
  setMeta('property', 'og:image:alt', pageTitle);
  setMeta('property', 'og:site_name', SITE_NAME);
  setMeta('property', 'og:locale', 'hi_IN');

  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', pageTitle);
  setMeta('name', 'twitter:description', pageDescription);
  setMeta('name', 'twitter:image', pageImage);

  setLink('canonical', pageCanonical);
  applyJsonLd(jsonLd ? JSON.stringify(jsonLd) : '');
}

export function useSeo(config = {}) {
  const {
    enabled = true,
    title,
    description,
    canonical,
    image,
    type = 'website',
    noindex = false,
    keywords,
    jsonLd,
  } = config;
  const jsonLdKey = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    if (!enabled) return;
    applySeo({
      title,
      description,
      canonical,
      image,
      type,
      noindex,
      keywords,
      jsonLd: jsonLdKey ? JSON.parse(jsonLdKey) : undefined,
    });
  }, [enabled, title, description, canonical, image, type, noindex, keywords, jsonLdKey]);
}
