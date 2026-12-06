#!/usr/bin/env node
// Daily Facebook Page auto-poster for Patna Business Directory.
//
// Usage:
//   node scripts/facebook-auto-post.mjs --dry-run
//   node scripts/facebook-auto-post.mjs
//   node scripts/facebook-auto-post.mjs --type=offer --dry-run
//
// Required for live posting: FB_PAGE_ID, FB_PAGE_ACCESS_TOKEN.
// Required always: FIREBASE_API_KEY (the public Firebase web API key).
// Optional: GEMINI_API_KEY, GEMINI_MODEL, SITE_URL, FB_GRAPH_VERSION.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { istDate, loadDirectory, selectPost } from './social/data.mjs';
import { buildCaption } from './social/caption.mjs';
import { renderPoster } from './social/poster.mjs';
import { FacebookClient } from './social/facebook.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

// Local development convenience. GitHub Actions supplies real environment variables.
for (const file of ['.env.social', '.env.local']) {
  try {
    process.loadEnvFile?.(path.join(repoRoot, file));
  } catch {
    // The file is optional.
  }
}

const config = {
  pageId: process.env.FB_PAGE_ID?.trim() || '',
  pageToken: process.env.FB_PAGE_ACCESS_TOKEN?.trim() || '',
  pageName: process.env.FB_PAGE_NAME?.trim() || 'Patna Bussiness Directory',
  graphVersion: process.env.FB_GRAPH_VERSION?.trim() || 'v23.0',
  firebaseApiKey: process.env.FIREBASE_API_KEY?.trim() || process.env.VITE_FIREBASE_API_KEY?.trim() || '',
  projectId: process.env.FIREBASE_PROJECT_ID?.trim() || 'patnabiz-b2fcb',
  siteUrl: (process.env.SITE_URL?.trim() || 'https://patnabiz.in').replace(/\/+$/, ''),
  timezone: process.env.POST_TIMEZONE?.trim() || 'Asia/Kolkata',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
};

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run') || process.env.DRY_RUN === 'true';
const noImage = argv.includes('--no-image');
const typeArg = argv.find((arg) => arg.startsWith('--type='))?.split('=')[1] || process.env.POST_TYPE || 'auto';
const allowedTypes = new Set(['auto', 'new', 'featured', 'offer']);
if (!allowedTypes.has(typeArg)) {
  throw new Error(`Unknown post type "${typeArg}". Use auto, new, featured, or offer.`);
}

async function main() {
  const today = istDate(config.timezone);
  console.log(`[social] Starting Facebook auto-post (${dryRun ? 'dry run' : 'live'}) for ${today}.`);

  if (!config.firebaseApiKey) {
    throw new Error('FIREBASE_API_KEY is required. Set it in .env.social or the workflow environment.');
  }

  const directory = await loadDirectory({ projectId: config.projectId, apiKey: config.firebaseApiKey });
  console.log(`[social] Loaded ${directory.businesses.length} public businesses and ${directory.offers.length} offers.`);

  const facebook = config.pageId && config.pageToken
    ? new FacebookClient({ pageId: config.pageId, accessToken: config.pageToken, version: config.graphVersion })
    : null;
  if (!facebook && !dryRun) {
    throw new Error('FB_PAGE_ID and FB_PAGE_ACCESS_TOKEN are required for a live post.');
  }

  if (facebook) {
    const page = await facebook.verifyPage({ expectedId: config.pageId, expectedName: config.pageName });
    console.log(`[social] Connected to Page "${page.name}" (${page.id}).`);
    if (page.nameMismatch) {
      console.warn(`[social] WARNING: Page name is "${page.name}", expected "${config.pageName}".`);
    }
    if (page.idMismatch) {
      const detail = `token belongs to page ${page.id} ("${page.name}"), but FB_PAGE_ID is ${config.pageId}`;
      if (dryRun) {
        console.warn(`[social] WARNING: ${detail}`);
      } else {
        throw new Error(`Refusing to publish: ${detail}. Check FB_PAGE_ID and FB_PAGE_ACCESS_TOKEN.`);
      }
    }
  }

  const posted = facebook ? await facebook.recentPostKeys() : new Set();
  const selection = selectPost({
    ...directory,
    today,
    siteUrl: config.siteUrl,
    forceType: typeArg,
    posted,
  });

  if (!selection) {
    console.log('[social] No eligible businesses or offers found. Nothing to post today.');
    return;
  }

  const { candidate } = selection;
  console.log(`[social] Selected ${candidate.type} → ${candidate.title} (${candidate.key}).`);
  if (selection.usedFallback) {
    console.log(`[social] Requested ${selection.requested}, but fell back to ${selection.type}.`);
  }

  const caption = await buildCaption(candidate, {
    siteUrl: config.siteUrl,
    geminiApiKey: config.geminiApiKey,
    geminiModel: config.geminiModel,
  });
  if (caption.aiError) {
    console.warn(`[social] AI polish skipped: ${caption.aiError}`);
  }
  console.log(`[social] Caption generated with ${caption.source === 'ai' ? 'Gemini polish' : 'the Hindi template'}.`);

  let image = null;
  if (noImage) {
    console.log('[social] --no-image supplied; publishing as a text post.');
  } else {
    try {
      image = await renderPoster(candidate, { repoRoot });
      console.log(`[social] Poster generated (${Math.round(image.length / 1024)} KB).`);
    } catch (error) {
      console.warn(`[social] Poster generation failed; the text post will still be published: ${error.message}`);
    }
  }

  if (dryRun) {
    const outputDir = path.join(repoRoot, '.tmp', 'facebook-auto-post');
    await fs.mkdir(outputDir, { recursive: true });
    const stem = `${today}-${candidate.type}-${candidate.key.replace(/[^a-z0-9]+/gi, '-')}`;
    const imagePath = image ? path.join(outputDir, `${stem}.png`) : '';
    const textPath = path.join(outputDir, `${stem}.txt`);
    if (image) await fs.writeFile(imagePath, image);
    await fs.writeFile(textPath, caption.text, 'utf8');
    await fs.writeFile(
      `${path.join(outputDir, stem)}.json`,
      JSON.stringify({
        date: today,
        type: candidate.type,
        key: candidate.key,
        title: candidate.title,
        link: candidate.link,
        captionSource: caption.source,
        aiError: caption.aiError,
        image: imagePath,
        counts: selection.counts,
      }, null, 2),
      'utf8',
    );

    console.log('\n[social] Dry run complete. Nothing was published.');
    console.log(`[social] Poster: ${imagePath || '(disabled)'}`);
    console.log(`[social] Caption: ${textPath}`);
    console.log('\n----- CAPTION PREVIEW -----');
    console.log(caption.text);
    console.log('---------------------------\n');
    return;
  }

  const result = await facebook.publish({ caption: caption.text, imageBuffer: image });
  const permalink = await facebook.permalink(result.id);
  console.log(`[social] Published a ${result.kind} post (${result.id})${permalink ? `: ${permalink}` : '.'}`);
}

main().catch((error) => {
  console.error(`[social] ERROR: ${error?.message || error}`);
  process.exitCode = 1;
});
