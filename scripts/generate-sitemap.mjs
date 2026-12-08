import fs from 'node:fs';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SITE_URL = 'https://spottribebali.com';

const headers = {
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
};

async function run() {
  // Sesuaikan nama tabel ('spots' dan 'articles') & kolom jika di Supabase berbeda
  const [spotsRes, articlesRes] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/spots?select=slug,updated_at,created_at`, { headers }),
    fetch(`${SUPABASE_URL}/rest/v1/articles?select=slug,updated_at,created_at`, { headers }),
  ]);

  const spots = spotsRes.ok ? await spotsRes.json() : [];
  const articles = articlesRes.ok ? await articlesRes.json() : [];

  const urlMap = new Map();
  const addUrl = (loc, lastmod = null, changefreq = 'weekly', priority = '0.7') => {
    if (!loc || urlMap.has(loc)) return;
    urlMap.set(loc, { loc, lastmod, changefreq, priority });
  };

  // Halaman utama statis
  addUrl(`${SITE_URL}/`, null, 'daily', '1.0');
  addUrl(`${SITE_URL}/category.html`, null, 'weekly', '0.8');
  addUrl(`${SITE_URL}/community.html`, null, 'daily', '0.8');

  // Semua spots unik dari Supabase
  if (Array.isArray(spots)) {
    for (const item of spots) {
      if (!item?.slug) continue;
      const slug = String(item.slug).trim();
      const dateStr = (item.updated_at || item.created_at || '').split('T')[0] || null;
      addUrl(`${SITE_URL}/spot-detail.html?slug=${encodeURIComponent(slug)}`, dateStr, 'weekly', '0.7');
    }
  }

  // Semua articles unik dari Supabase
  if (Array.isArray(articles)) {
    for (const item of articles) {
      if (!item?.slug) continue;
      const slug = String(item.slug).trim();
      const dateStr = (item.updated_at || item.created_at || '').split('T')[0] || null;
      addUrl(`${SITE_URL}/article.html?slug=${encodeURIComponent(slug)}`, dateStr, 'weekly', '0.8');
    }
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

run();
