import fs from 'node:fs';

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY || '').trim();
const SITE_URL = 'https://spottribebali.com';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables.');
  process.exit(1);
}

const headers = {
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
  Range: '0-9999',
};

function toSlug(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function fetchTable(tableName, selectCols) {
  const endpoint = `${SUPABASE_URL}/rest/v1/${tableName}?select=${encodeURIComponent(selectCols)}`;
  const res = await fetch(endpoint, { headers });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`[${tableName}] HTTP ${res.status} ${res.statusText}: ${errText}`);
    return [];
  }

  const data = await res.json();
  console.log(`[${tableName}] fetched ${Array.isArray(data) ? data.length : 0} rows.`);
  return Array.isArray(data) ? data : [];
}

async function run() {
  const [places, articles] = await Promise.all([
    fetchTable('places', 'id,name'),
    fetchTable('articles', 'slug,created_at'),
  ]);

  const urlMap = new Map();
  const addUrl = (loc, lastmod = null, changefreq = 'weekly', priority = '0.7') => {
    if (!loc || urlMap.has(loc)) return;
    urlMap.set(loc, { loc, lastmod, changefreq, priority });
  };

  // Halaman utama statis
  addUrl(`${SITE_URL}/`, null, 'daily', '1.0');
  addUrl(`${SITE_URL}/journal.html`, null, 'daily', '0.9');
  addUrl(`${SITE_URL}/category.html`, null, 'weekly', '0.8');
  addUrl(`${SITE_URL}/community.html`, null, 'daily', '0.8');

  // Semua spot detail dari tabel 'places' dengan format ?slug=...
  for (const item of places) {
    const slug = toSlug(item?.name) || (item?.id != null ? String(item.id).trim() : '');
    if (!slug) continue;
    addUrl(`${SITE_URL}/spot-detail.html?slug=${encodeURIComponent(slug)}`, null, 'weekly', '0.7');
  }

  // Semua artikel statis dari tabel 'articles'
  for (const item of articles) {
    const slug = toSlug(item?.slug || '');
    if (!slug) continue;
    const dateStr = (item.created_at || '').split('T')[0] || null;
    addUrl(`${SITE_URL}/articles/${encodeURIComponent(slug)}.html`, dateStr, 'weekly', '0.8');
  }

  const entries = Array.from(urlMap.values())
    .map((entry) => {
      const lastmodTag = entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : '';
      return `  <url>
    <loc>${entry.loc}</loc>${lastmodTag}
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>\n`;

  fs.writeFileSync('sitemap.xml', xml, 'utf8');
  console.log(`Sitemap updated: ${urlMap.size} unique URLs.`);
}

run().catch((err) => {
  console.error('Fatal error generating sitemap:', err);
  process.exit(1);
});
