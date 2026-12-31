import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SITE_URL = 'https://spottribebali.com';
const DEFAULT_SPOT_IMAGE = 'https://riyupzmllltjrelqytwi.supabase.co/storage/v1/object/public/spot-images/IMG_2449.jpeg';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables.');
  process.exit(1);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const templatePath = path.join(rootDir, 'spot-detail.template.html');
const outputDir = path.join(rootDir, 'spots');

const SMALL_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor',
  'of', 'on', 'or', 'so', 'the', 'to', 'up', 'yet', 'with', 'vs', 'via'
]);

const SPECIAL_WORDS = new Map([
  ['bali', 'Bali'],
  ['ubud', 'Ubud'],
  ['kuta', 'Kuta'],
  ['seminyak', 'Seminyak'],
  ['canggu', 'Canggu'],
  ['sanur', 'Sanur'],
  ['uluwatu', 'Uluwatu'],
  ['nusa dua', 'Nusa Dua'],
  ['nusa penida', 'Nusa Penida'],
  ['nusa lembongan', 'Nusa Lembongan'],
  ['gili trawangan', 'Gili Trawangan'],
  ['gili air', 'Gili Air'],
  ['kintamani', 'Kintamani'],
  ['lovina', 'Lovina'],
  ['amed', 'Amed'],
  ['jimbaran', 'Jimbaran'],
  ['legian', 'Legian'],
  ['bingin', 'Bingin'],
  ['padang padang', 'Padang Padang'],
  ['tanah lot', 'Tanah Lot'],
  ['besakih', 'Besakih'],
  ['ulun danu', 'Ulun Danu'],
  ['ngurah rai', 'Ngurah Rai'],
  ['atv', 'ATV'],
  ['spa', 'Spa'],
  ['vip', 'VIP'],
  ['2026', '2026'],
  ['2027', '2027']
]);

function capitalizeWordToken(token = '') {
  if (!token) return token;
  const lower = token.toLowerCase();
  if (SPECIAL_WORDS.has(lower)) {
    return SPECIAL_WORDS.get(lower);
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function toTitleCase(rawTitle = '') {
  const cleaned = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Bali Spot';

  let withPhrases = cleaned.toLowerCase();
  for (const [phrase, proper] of SPECIAL_WORDS.entries()) {
    if (phrase.includes(' ')) {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      withPhrases = withPhrases.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), proper);
    }
  }

  const words = withPhrases.split(' ');
  return words
    .map((word, idx) => {
      if (/[A-Z]/.test(word.slice(1)) || /^\d+$/.test(word)) {
        return word;
      }

      const cleanLower = word.toLowerCase();
      if (SPECIAL_WORDS.has(cleanLower)) {
        return SPECIAL_WORDS.get(cleanLower);
      }

      const isFirst = idx === 0;
      const isLast = idx === words.length - 1;
      const prevEndsColon = idx > 0 && words[idx - 1].endsWith(':');

      if (!isFirst && !isLast && !prevEndsColon && SMALL_WORDS.has(cleanLower)) {
        return cleanLower;
      }

      return word
        .split('-')
        .map((part, pIdx) => {
          const partLower = part.toLowerCase();
          if (SPECIAL_WORDS.has(partLower)) {
            return SPECIAL_WORDS.get(partLower);
          }
          if (pIdx > 0 && SMALL_WORDS.has(partLower)) {
            return partLower;
          }
          return capitalizeWordToken(part);
        })
        .join('-');
    })
    .join(' ');
}

function escapeAttr(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeJsonString(str = '') {
  return JSON.stringify(String(str ?? '')).slice(1, -1);
}

function sanitizeDescriptionHtml(rawHtml = '') {
  const str = String(rawHtml || '').trim();
  if (!str) return '';
  return str
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '');
}

function stripTags(html = '') {
  return String(html)
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDescription(spot = {}) {
  const raw = spot.description || spot.amenity || '';
  const clean = stripTags(raw);
  if (!clean) {
    const loc = spot.area || spot.regency || 'Bali';
    return `Explore ${spot.name || 'this spot'} in ${loc} with highlights, map directions, and traveler insights on SpotTribe Bali.`;
  }
  return clean.length > 158 ? `${clean.slice(0, 155).trim()}...` : clean;
}

function extractFirstGalleryImage(gallery) {
  if (!gallery) return '';
  if (Array.isArray(gallery)) {
    return gallery.find(item => typeof item === 'string' && item.trim()) || '';
  }
  if (typeof gallery === 'string') {
    try {
      const parsed = JSON.parse(gallery);
      if (Array.isArray(parsed)) {
        return parsed.find(item => typeof item === 'string' && item.trim()) || '';
      }
    } catch {
      return '';
    }
  }
  return '';
}

function resolveSpotImage(spot = {}) {
  const raw =
    spot.image_url ||
    spot.image ||
    spot.cover_image ||
    extractFirstGalleryImage(spot.gallery) ||
    '';
  const trimmed = String(raw).trim();
  if (!trimmed) return DEFAULT_SPOT_IMAGE;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('./')) return `${SITE_URL}/${trimmed.slice(2)}`;
  if (trimmed.startsWith('../')) return `${SITE_URL}/${trimmed.slice(3)}`;
  if (trimmed.startsWith('/')) return `${SITE_URL}${trimmed}`;
  return `${SITE_URL}/${trimmed}`;
}

function sanitizeSlug(rawSlug = '', fallbackName = '') {
  const source = String(rawSlug || '').trim() || String(fallbackName || '').trim();
  return source
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildAmenitiesHtml(amenityRaw = '') {
  const items = String(amenityRaw || '')
    .split(/[•,]/)
    .map(item => item.trim())
    .filter(Boolean);

  if (!items.length) {
    return '<span class="text-xs text-slate-400 italic">No specific facilities listed.</span>';
  }

  return items
    .map(item => `<span class="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">${escapeHtmlText(item)}</span>`)
    .join('\n          ');
}

async function fetchPlaces() {
  const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
  const endpoint = `${baseUrl}/rest/v1/places?select=*&order=id.asc&limit=2000`;

  const res = await fetch(endpoint, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    const bodyText = await res.text();
    throw new Error(`Supabase REST error (${res.status}): ${bodyText}`);
  }

  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

async function run() {
  const template = await fs.readFile(templatePath, 'utf8');
  await fs.mkdir(outputDir, { recursive: true });

  let places = [];
  try {
    places = await fetchPlaces();
  } catch (err) {
    console.error('Failed to fetch places from Supabase:', err.message);
    process.exit(1);
  }

  const generatedFiles = new Set();

  for (const spot of places) {
    const slug = sanitizeSlug(spot.slug, spot.name);
    if (!slug) continue;

    const fileName = `${slug}.html`;
    if (generatedFiles.has(fileName)) continue;

    const cleanName = toTitleCase(spot.name || 'Bali Spot');
    const cleanLocation = toTitleCase(spot.area || spot.regency || 'Bali');
    const cleanCategory = toTitleCase(spot.category || 'Spot');
    const metaTitle = `${cleanName} (${cleanLocation})`;
    const descText = formatDescription({ ...spot, name: cleanName, area: cleanLocation });
    const canonicalUrl = `${SITE_URL}/spots/${slug}.html`;
    const coverImage = resolveSpotImage(spot);

    const querySearch = encodeURIComponent(`${cleanName} ${cleanLocation}`);
    const mapEmbedUrl = `https://maps.google.com/maps?q=${querySearch}&z=16&output=embed`;
    const mapSearchUrl = `https://www.google.com/maps/search/?api=1&query=${querySearch}`;

    const cleanDescription = sanitizeDescriptionHtml(spot.description || '');
    const descriptionHtml =
      cleanDescription
        ? cleanDescription
        : `<p>Enjoy authentic island vibes at ${escapeHtmlText(cleanName)} in ${escapeHtmlText(cleanLocation)}.</p>`;

    const amenitiesHtml = buildAmenitiesHtml(spot.amenity || '');

    const html = template
      .replaceAll('{{SLUG}}', escapeAttr(slug))
      .replaceAll('{{NAME}}', escapeHtmlText(cleanName))
      .replaceAll('{{NAME_JSON}}', escapeJsonString(cleanName))
      .replaceAll('{{TITLE}}', escapeHtmlText(metaTitle))
      .replaceAll('{{TITLE_JSON}}', escapeJsonString(metaTitle))
      .replaceAll('{{LOCATION}}', escapeHtmlText(cleanLocation))
      .replaceAll('{{LOCATION_JSON}}', escapeJsonString(cleanLocation))
      .replaceAll('{{CATEGORY}}', escapeHtmlText(cleanCategory))
      .replaceAll('{{DESCRIPTION}}', escapeAttr(descText))
      .replaceAll('{{DESCRIPTION_JSON}}', escapeJsonString(descText))
      .replaceAll('{{CANONICAL_URL}}', escapeAttr(canonicalUrl))
      .replaceAll('{{IMAGE}}', escapeAttr(coverImage))
      .replaceAll('{{MAP_EMBED_URL}}', escapeAttr(mapEmbedUrl))
      .replaceAll('{{MAP_SEARCH_URL}}', escapeAttr(mapSearchUrl))
      .replaceAll('{{DESCRIPTION_HTML}}', descriptionHtml)
      .replaceAll('{{AMENITIES_HTML}}', amenitiesHtml);

    await fs.writeFile(path.join(outputDir, fileName), html, 'utf8');
    generatedFiles.add(fileName);
  }

  const existingFiles = await fs.readdir(outputDir);
  for (const file of existingFiles) {
    if (file.endsWith('.html') && !generatedFiles.has(file)) {
      await fs.unlink(path.join(outputDir, file));
    }
  }

  console.log(`Generated ${generatedFiles.size} static spot HTML files in /spots/.`);
}

run();
