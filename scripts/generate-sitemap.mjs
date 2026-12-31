import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SITE_URL = 'https://spottribebali.com';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables.');
  process.exit(1);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const STATIC_PAGES = [
  { loc: `${SITE_URL}/`, changefreq: 'daily', priority: '1.0' },
  { loc: `${SITE_URL}/index.html`, changefreq: 'daily', priority: '0.9' },
  { loc: `${SITE_URL}/journal.html`, changefreq: 'daily', priority: '0.9' },
  { loc: `${SITE_URL}/category.html`, changefreq: 'weekly', priority: '0.8' },
  { loc: `${SITE_URL}/outdoor-activities.html`, changefreq: 'weekly', priority: '0.7' },
  { loc: `${SITE_URL}/tour-activities.html`, changefreq: 'weekly', priority: '0.7' },
  { loc: `${SITE_URL}/water-activities.html`, changefreq: 'weekly', priority: '0.7' },
  { loc: `${SITE_URL}/spa-massage.html`, changefreq: 'weekly', priority: '0.7' },
  { loc: `${SITE_URL}/community.html`, changefreq: 'weekly', priority: '0.7' },
  { loc: `${SITE_URL}/about.html`, changefreq: 'monthly', priority: '0.6' },
  { loc: `${SITE_URL}/terms.html`, changefreq: 'yearly', priority: '0.3' },
  { loc: `${SITE_URL}/privacy.html`, changefreq: 'yearly', priority: '0.3' },
  { loc: `${SITE_URL}/disclaimer.html`, changefreq: 'yearly', priority: '0.3' },
  { loc: `${SITE_URL}/cookie-policy.html`, changefreq: 'yearly', priority: '0.3' }
];

function sanitizeSlug(rawSlug = '', fallbackTitle = '') {
  const source = String(rawSlug || '').trim() || String(fallbackTitle || '').trim();
  return source
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatLastMod(dateVal) {
  const d = dateVal ? new Date(dateVal) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

async function fetchTable(tableName, orderBy = 'id.asc', limit = 2000) {
  const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
  const endpoint = `${baseUrl}/rest/v1/${tableName}?select=*&order=${encodeURIComponent(orderBy)}&limit=${limit}`;

  const res = await fetch(endpoint, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    const bodyText = await res.text();
    throw new Error(`Supabase REST error on "${tableName}" (${res.status}): ${bodyText}`);
  }

  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

function buildUrlSetXml(entries = []) {
  const urlsXml = entries
    .map(item => {
      const parts = [
        `    <loc>${escapeXml(item.loc)}</loc>`,
        item.lastmod ? `    <lastmod>${escapeXml(item.lastmod)}</lastmod>` : '',
        item.changefreq ? `    <changefreq>${escapeXml(item.changefreq)}</changefreq>` : '',
        item.priority ? `    <priority>${escapeXml(item.priority)}</priority>` : '',
      ].filter(Boolean);

      return `  <url>\n${parts.join('\n')}\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>
`;
}

async function run() {
  let places = [];
  let articles = [];

  try {
    [places, articles] = await Promise.all([
      fetchTable('places', 'id.asc', 2000),
      fetchTable('articles', 'created_at.desc', 1000),
    ]);
  } catch (err) {
    console.error('Failed to fetch data for sitemap:', err.message);
    process.exit(1);
  }

  const today = formatLastMod(new Date());
  const seenLocs = new Set();

  const spotEntries = [];
  for (const spot of places) {
    const slug = sanitizeSlug(spot.slug, spot.name);
    if (!slug) continue;
    const loc = `${SITE_URL}/spots/${slug}.html`;
    if (seenLocs.has(loc)) continue;
    seenLocs.add(loc);

    spotEntries.push({
      loc,
      lastmod: formatLastMod(spot.updated_at || spot.created_at || today),
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  const articleEntries = [];
  for (const article of articles) {
    const slug = sanitizeSlug(article.slug, article.title);
    if (!slug) continue;
    const loc = `${SITE_URL}/articles/${slug}.html`;
    if (seenLocs.has(loc)) continue;
    seenLocs.add(loc);

    articleEntries.push({
      loc,
      lastmod: formatLastMod(article.updated_at || article.created_at || today),
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  const staticEntries = STATIC_PAGES
    .filter(page => {
      if (seenLocs.has(page.loc)) return false;
      seenLocs.add(page.loc);
      return true;
    })
    .map(page => ({
      ...page,
      lastmod: today,
    }));

  const allEntries = [...staticEntries, ...spotEntries, ...articleEntries];

  await fs.writeFile(path.join(rootDir, 'sitemap.xml'), buildUrlSetXml(allEntries), 'utf8');

  console.log(
    `Updated sitemap.xml -> total: ${allEntries.length} (static: ${staticEntries.length}, spots: ${spotEntries.length}, articles: ${articleEntries.length})`
  );
}

run();
