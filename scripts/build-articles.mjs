import fs from 'node:fs/promises';
import path from 'node:path';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SITE_URL = 'https://spottribebali.com';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables.');
  process.exit(1);
}

const rootDir = process.cwd();
const templatePath = path.join(rootDir, 'article.template.html');
const outputDir = path.join(rootDir, 'articles');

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

function stripTags(html = '') {
  return String(html)
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDescription(raw = '') {
  const clean = stripTags(raw);
  if (!clean) {
    return 'Explore curated Bali guides, local stays, and island experiences on SpotTribe Bali.';
  }
  return clean.length > 158 ? `${clean.slice(0, 155).trim()}...` : clean;
}

function extractFirstImage(html = '') {
  const match = String(html).match(/<img[^>]+src=["']([^"']+)["']/i);
  return match ? match[1] : '';
}

function resolveCoverImage(article = {}) {
  const raw =
    article.cover_image ||
    article.image_url ||
    article.thumbnail ||
    extractFirstImage(article.content || '') ||
    '';
  const trimmed = String(raw).trim();
  if (!trimmed) return `${SITE_URL}/favicon.png`;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('./')) return `${SITE_URL}/${trimmed.slice(2)}`;
  if (trimmed.startsWith('../')) return `${SITE_URL}/${trimmed.slice(3)}`;
  if (trimmed.startsWith('/')) return `${SITE_URL}${trimmed}`;
  return `${SITE_URL}/${trimmed}`;
}

function formatDateBadge(createdAt = '') {
  if (!createdAt) return '';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  const formatted = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Makassar',
  });
  return `•  ${formatted}`;
}

function sanitizeSlug(slug = '') {
  return String(slug)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function fetchArticles() {
  const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
  const endpoint = `${baseUrl}/rest/v1/articles?select=*&order=created_at.desc&limit=1000`;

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

  let articles = [];
  try {
    articles = await fetchArticles();
  } catch (err) {
    console.error('Failed to fetch articles from Supabase:', err.message);
    process.exit(1);
  }

  const generatedFiles = new Set();

  for (const article of articles) {
    const slug = sanitizeSlug(article.slug || '');
    if (!slug) continue;

    const titleText = String(article.title || 'Bali Travel Guide').trim();
    const descText = formatDescription(
      article.description || article.summary || article.content || ''
    );
    const canonicalUrl = `${SITE_URL}/articles/${slug}.html`;
    const coverImage = resolveCoverImage(article);
    const dateBadge = formatDateBadge(article.created_at);
    const contentHtml =
      article.content && String(article.content).trim()
        ? String(article.content)
        : '<p>No content available.</p>';

    const html = template
      .replaceAll('{{TITLE}}', escapeHtmlText(titleText))
      .replaceAll('{{DESCRIPTION}}', escapeAttr(descText))
      .replaceAll('{{CANONICAL_URL}}', escapeAttr(canonicalUrl))
      .replaceAll('{{IMAGE}}', escapeAttr(coverImage))
      .replaceAll('{{DATE}}', escapeHtmlText(dateBadge))
      .replaceAll('{{CONTENT}}', contentHtml)
      .replace('<body ', `<body data-article-slug="${escapeAttr(slug)}" `);

    const fileName = `${slug}.html`;
    await fs.writeFile(path.join(outputDir, fileName), html, 'utf8');
    generatedFiles.add(fileName);
  }

  const existingFiles = await fs.readdir(outputDir);
  for (const file of existingFiles) {
    if (file.endsWith('.html') && !generatedFiles.has(file)) {
      await fs.unlink(path.join(outputDir, file));
    }
  }

  console.log(`Generated ${generatedFiles.size} static article HTML files in /articles/.`);
}

run();
