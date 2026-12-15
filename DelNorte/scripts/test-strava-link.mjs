#!/usr/bin/env node
/**
 * Standalone Strava share-link resolution / OpenGraph extraction test.
 *
 * Phase 1 of the share-link parser spec. Zero dependencies, Node 18+.
 *
 * Usage:
 *   node scripts/test-strava-link.mjs https://strava.app.link/iRg4jVGgC8b
 *   node scripts/test-strava-link.mjs            (uses the default link above)
 */

const CRAWLER_UA = 'facebookexternalhit/1.1 (+http://facebook.com)';
const DEFAULT_URL = 'https://strava.app.link/iRg4jVGgC8b';

const urlArg = process.argv[2] ?? DEFAULT_URL;

if (process.argv[2] && !/^https:\/\/(strava\.app\.link|(www\.)?strava\.com)\//i.test(urlArg)) {
  console.error('Usage: node scripts/test-strava-link.mjs <strava share url>');
  process.exit(1);
}

// ---------- fetch ----------

let response;
let html;
try {
  response = await fetch(urlArg, {
    redirect: 'follow',
    headers: {
      'User-Agent': CRAWLER_UA,
      'Accept': 'text/html,application/xhtml+xml',
    },
  });
  html = await response.text();
} catch (err) {
  console.log('=== RESULT ===');
  console.log('status:            FETCH_FAILED');
  console.log('error:            ' + err.message);
  process.exit(2);
}

const resolvedUrl = response.url;

// ---------- meta tag extraction ----------

function extractMeta(html, key) {
  // <meta property="og:title" content="..."> or <meta name="og:title" content="...">
  // Attribute order can vary; match the tag, then pull its content respecting
  // the opening quote character (Strava emits &#x27; for apostrophes, so the
  // raw text itself contains no quote chars of the other kind).
  const re = new RegExp(
    `<meta[^>]+(?:property|name)\\s*=\\s*["']${key}["'][^>]*>`,
    'i',
  );
  const tag = html.match(re)?.[0];
  if (!tag) return null;
  const content = tag.match(/content\s*=\s*("([^"]*)"|'([^']*)')/i);
  const raw = content?.[2] ?? content?.[3];
  return raw ? decodeEntities(raw) : null;
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#x27': "'" };
function decodeEntities(s) {
  return s
    .replace(/&(amp|lt|gt|quot|apos|#39|#x27);/g, (m, e) => entities[e] ?? m);
}

const ogTitle = extractMeta(html, 'og:title');
const ogDescription = extractMeta(html, 'og:description');

const activityId = resolvedUrl.match(/\/activities\/(\d+)/)?.[1]
  ?? html.match(/strava\.com\/activities\/(\d+)/)?.[1]
  ?? null;

// ---------- metric parsing (same rules as the production module) ----------

function parseDistanceMeters(text) {
  if (!text) return null;
  const m = text.match(/([\d.,]+)\s*(km|mi|kilometers|miles)\b/i);
  if (!m) return null;
  const value = parseFloat(m[1].replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  return /^m/i.test(m[2]) ? Math.round(value * 1609.344) : Math.round(value * 1000);
}

function parseElevationMeters(text) {
  if (!text) return null;
  const m = text.match(/([\d.,]+)\s*(m|ft|meters|feet)\s*(?:of\s*)?(?:elevation|gain|climb)/i);
  if (!m) return null;
  const value = parseFloat(m[1].replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  return /^f/i.test(m[2]) ? Math.round(value * 0.3048) : Math.round(value);
}

function parseMovingSeconds(text) {
  if (!text) return null;
  // "2h 34m" / "1:23:45" / "47 min"
  let m = text.match(/(\d+)\s*h\s*(\d+)\s*m/i);
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60;
  m = text.match(/(\d+):(\d{2}):(\d{2})/);
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  m = text.match(/(\d+)\s*min/i);
  if (m) return Number(m[1]) * 60;
  return null;
}

function inferSportType(text) {
  if (!text) return 'Walk';
  const t = text.toLowerCase();
  if (/\bhike|hiking|berg\b/.test(t)) return 'Hike';
  if (/\brun|running\b/.test(t)) return 'Run';
  return 'Walk';
}

const combinedText = `${ogTitle ?? ''} ${ogDescription ?? ''}`;

const metrics = {
  activityId: activityId ? Number(activityId) : null,
  name: ogTitle,
  distance: parseDistanceMeters(combinedText),
  total_elevation_gain: parseElevationMeters(combinedText),
  moving_time: parseMovingSeconds(combinedText),
  sport_type: inferSportType(combinedText),
};

// ---------- status classification ----------

let status;
const loginWall = resolvedUrl.includes('/login') || /log in|sign in to strava/i.test(combinedText);
const missingDistance = metrics.distance === null;

if (response.ok && !loginWall && metrics.activityId && !missingDistance) {
  status = 'PUBLIC_OK';
} else if (loginWall || missingDistance) {
  status = 'PRIVATE_OR_LOGIN_WALL';
} else {
  status = 'BLOCKED';
}

// ---------- output ----------

const metaTags = html.match(/<meta[^>]+(?:property|name)\s*=\s*["'][^"']*["'][^>]*>/gi) ?? [];

console.log('=== RAW HTML META TAGS (first 40) ===');
console.log(metaTags.slice(0, 40).join('\n') || '(none found)');

console.log('\n=== RESOLUTION ===');
console.log('requested url:      ' + urlArg);
console.log('http status:        ' + response.status);
console.log('resolved url:       ' + resolvedUrl);
console.log('activity id:        ' + (metrics.activityId ?? 'not found'));

console.log('\n=== OPENGRAPH ===');
console.log('og:title:           ' + (ogTitle ?? '(not found)'));
console.log('og:description:     ' + (ogDescription ?? '(not found)'));

console.log('\n=== PARSED METRICS (Strava-API shape) ===');
console.log(JSON.stringify(metrics, null, 2));

console.log('\n=== RESULT ===');
console.log('status: ' + status);
