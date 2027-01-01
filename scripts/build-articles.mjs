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

const BALI_AREAS = [
  'sanur', 'jimbaran', 'ubud', 'canggu',
  'seminyak', 'nusa dua', 'uluwatu', 'kuta', 'airport',
  'nusa penida', 'nusa lembongan', 'kintamani', 'lovina', 'amed', 'legian', 'bingin',
  'bedugul', 'munduk', 'sekumpul'
];

const AUTO_AREAS = [
  'sanur', 'ubud', 'canggu', 'seminyak',
  'jimbaran', 'nusa dua', 'uluwatu', 'kuta', 'airport'
];

const PILLAR_INDICATORS = [
  'where to stay', 'complete guide', 'bali guide',
  'best hotels', 'best resorts', 'beachfront hotels'
];

const TOPIC_KEYWORDS = [
  'beachfront', 'villa', 'resort', 'hotel', 'kids', 'family',
  'harbour', 'harbor', 'fast boat', 'budget', 'affordable', 'luxury',
  'surf', 'spa', 'massage', 'waterfall', 'snorkeling', 'sunset', 'dinner', 'seafood'
];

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
  ['bedugul', 'Bedugul'],
  ['munduk', 'Munduk'],
  ['sekumpul', 'Sekumpul'],
  ['buyan', 'Buyan'],
  ['tamblingan', 'Tamblingan'],
  ['kebun raya bedugul', 'Kebun Raya Bedugul'],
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

function stripTitlePrefix(raw = '') {
  return String(raw || '')
    .replace(/^title:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalizeWordToken(token = '') {
  if (!token) return token;
  const lower = token.toLowerCase();
  if (SPECIAL_WORDS.has(lower)) {
    return SPECIAL_WORDS.get(lower);
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function toTitleCase(rawTitle = '') {
  const cleaned = stripTitlePrefix(rawTitle);
  if (!cleaned) return 'Bali Travel Guide';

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

function toIsoDate(value = '', fallback = '') {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toISOString().slice(0, 10);
}

function stripTags(html = '') {
  return String(html)
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDescription(raw = '') {
  const clean = stripTags(raw)
    .replace(/\[Explore Tours\s*&\s*Tickets\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) {
    return 'Explore curated Bali guides, local stays, and island experiences on SpotTribe Bali.';
  }

  const maxLen = 158;
  if (clean.length <= maxLen) return clean;

  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > 90 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[.,;:!?-]+$/, '').trim()}...`;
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
    .replace(/^title-+/i, '')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function cleanArticleCopyArtifacts(html = '') {
  return String(html)
    .replace(/\bBaraong\b/g, 'Barong')
    .replace(/\s*\[Explore Tours\s*&\s*Tickets\]/gi, '')
    .replace(/\s+([.,;:!?])/g, '$1');
}

function repairBrokenAffiliateWidgets(html = '') {
  return String(html).replace(
    /<div\b[^>]*class=["'][^"']*aff-widget-slot[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi,
    (fullMatch, inner) => {
      if (!/klk-aff-widget/i.test(inner)) return fullMatch;

      const insMatch = inner.match(/<ins\b[^>]*class=["'][^"']*klk-aff-widget[^"']*["'][^>]*>[\s\S]*?<\/ins>/i);
      if (!insMatch) return fullMatch;

      const cleanIns = insMatch[0].replace(/href=["']\/\/www\.klook\.com\/["']/i, 'href="https://www.klook.com/"');
      const cleanScript = '<script type="text/javascript" async src="https://affiliate.klook.com/widget/fetch-iframe-init.js"></script>';

      return `<div class="aff-widget-slot">\n${cleanIns}\n${cleanScript}\n</div>`;
    }
  );
}

function normalizeSearchText(article = {}) {
  return `${stripTitlePrefix(article.title || '')} ${sanitizeSlug(article.slug || '')}`
    .toLowerCase()
    .replace(/-/g, ' ');
}

function detectArea(article = {}) {
  const text = normalizeSearchText(article);
  return BALI_AREAS.find(area => text.includes(area)) || null;
}

function detectAutoArea(article = {}) {
  const text = normalizeSearchText(article);
  return AUTO_AREAS.find(area => text.includes(area)) || null;
}

function findAutoPillarForArea(area, allArticles) {
  const areaArticles = allArticles.filter(art => detectAutoArea(art) === area);
  if (areaArticles.length === 0) return null;

  const scored = areaArticles.map(art => {
    const titleLower = stripTitlePrefix(art.title || '').toLowerCase();
    let score = 0;

    PILLAR_INDICATORS.forEach(word => {
      if (titleLower.includes(word)) score += 10;
    });

    if (/vs\.?|kids|cheap|affordable|harbour|harbor|airport to/.test(titleLower)) {
      score -= 5;
    }

    return { article: art, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].article;
}

function linkPhraseWithoutNestedAnchor(paragraphInner, phrase, href) {
  const escapedPhrase = String(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const segments = paragraphInner.split(/(<a\b[^>]*>[\s\S]*?<\/a>)/gi);
  let linked = false;

  const regex = new RegExp(`\\b(${escapedPhrase})\\b`, 'i');
  const updated = segments.map(seg => {
    if (linked || /^<a\b/i.test(seg)) return seg;
    if (regex.test(seg)) {
      linked = true;
      return seg.replace(
        regex,
        `<a href="${escapeAttr(href)}" style="color: #0d9488; text-decoration: underline; font-weight: 500;">$1</a>`
      );
    }
    return seg;
  });

  return { html: updated.join(''), linked };
}

function applyPhrasePillarLinksToHtml(contentHtml = '', currentArticle, allArticles) {
  const html = String(contentHtml || '');
  if (!html.trim()) return '<p>No content available.</p>';

  const area = detectAutoArea(currentArticle);
  if (!area) return html;

  const pillarArticle = findAutoPillarForArea(area, allArticles);
  const currentSlug = sanitizeSlug(currentArticle.slug || '');
  const pillarSlug = sanitizeSlug(pillarArticle?.slug || '');

  if (!pillarSlug || pillarSlug === currentSlug) return html;

  const cleanUrl = `/articles/${pillarSlug}.html`;
  if (html.includes(cleanUrl)) return html;

  const areaCap = area.replace(/\b\w/g, c => c.toUpperCase());
  const targetPhrases = [
    `where to stay in ${areaCap}`,
    `beachfront hotels in ${areaCap}`,
    `${areaCap} beachfront hotels`,
    `${areaCap} hotels on the beach`,
    `best hotels in ${areaCap}`,
    `resorts in ${areaCap}`,
    'beachfront resorts',
    'garden hotels',
    'seaside walking path'
  ];

  let linkedOnce = false;

  return html.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, (fullMatch, attrs, inner) => {
    if (linkedOnce || /<(img|iframe|div|script)\b/i.test(inner)) {
      return fullMatch;
    }

    for (const phrase of targetPhrases) {
      const res = linkPhraseWithoutNestedAnchor(inner, phrase, cleanUrl);
      if (res.linked) {
        linkedOnce = true;
        return `<p${attrs}>${res.html}</p>`;
      }
    }

    return fullMatch;
  });
}

function rotateArray(list = [], shift = 0) {
  if (!list.length) return [];
  const normalizedShift = ((shift % list.length) + list.length) % list.length;
  return [...list.slice(normalizedShift), ...list.slice(0, normalizedShift)];
}

function getMeshTargetsForArticle(currentArticle, allArticles, maxLinks = 2) {
  const currentSlug = sanitizeSlug(currentArticle.slug || '');
  const currentArea = detectArea(currentArticle);
  const currentText = normalizeSearchText(currentArticle);
  const currentTopics = TOPIC_KEYWORDS.filter(topic => currentText.includes(topic));

  const candidates = allArticles
    .map(art => ({
      ...art,
      cleanSlug: sanitizeSlug(art.slug || ''),
      cleanTitle: toTitleCase(art.title || 'Bali Travel Guide'),
      area: detectArea(art)
    }))
    .filter(art => art.cleanSlug && art.cleanSlug !== currentSlug);

  if (!candidates.length) return [];

  const sameArea = currentArea
    ? candidates.filter(art => art.area === currentArea)
    : [];

  const sameTopic = candidates.filter(art => {
    if (sameArea.some(s => s.cleanSlug === art.cleanSlug)) return false;
    const candText = normalizeSearchText(art);
    return currentTopics.some(topic => candText.includes(topic));
  });

  const others = candidates.filter(art => {
    const inSameArea = sameArea.some(s => s.cleanSlug === art.cleanSlug);
    const inSameTopic = sameTopic.some(s => s.cleanSlug === art.cleanSlug);
    return !inSameArea && !inSameTopic;
  });

  const currentIndex = Math.max(
    0,
    allArticles.findIndex(a => sanitizeSlug(a.slug || '') === currentSlug)
  );

  const rotatedSameArea = rotateArray(sameArea, currentIndex);
  const rotatedFallback = rotateArray([...sameTopic, ...others], currentIndex);

  return [...rotatedSameArea, ...rotatedFallback].slice(0, maxLinks);
}

function buildAnchorPhraseForTarget(target, currentArea) {
  const areaCapitalized = currentArea
    ? currentArea.replace(/\b\w/g, c => c.toUpperCase())
    : '';

  const targetText = normalizeSearchText(target);
  if (/kids|family/.test(targetText)) {
    return `${areaCapitalized ? areaCapitalized + ' ' : ''}family-friendly stay guide`.trim();
  }
  if (/harbour|harbor|fast boat/.test(targetText)) {
    return `${areaCapitalized ? areaCapitalized + ' ' : ''}harbour & fast boat guide`.trim();
  }
  if (/affordable|budget|cheap/.test(targetText)) {
    return `affordable ${areaCapitalized ? areaCapitalized + ' ' : ''}stays guide`.trim();
  }
  if (/beachfront/.test(targetText)) {
    return `${areaCapitalized ? areaCapitalized + ' ' : ''}beachfront hotel guide`.trim();
  }
  if (/vs/.test(targetText)) {
    return `${target.cleanTitle} comparison`;
  }
  return target.cleanTitle;
}

function injectMeshInlineLinks(contentHtml = '', currentArticle, allArticles) {
  const html = String(contentHtml || '');
  if (!html.trim()) return '<p>No content available.</p>';

  const targets = getMeshTargetsForArticle(currentArticle, allArticles, 2);
  if (!targets.length) return html;

  const currentArea = detectArea(currentArticle);
  const availableTargets = targets.filter(
    t => !html.includes(`/articles/${t.cleanSlug}.html`)
  );
  if (!availableTargets.length) return html;

  const paragraphs = [...html.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)];
  if (!paragraphs.length) return html;

  const eligibleIndices = [];
  paragraphs.forEach((match, idx) => {
    const inner = match[2] || '';
    const hasMedia = /<(img|iframe|div|script)\b/i.test(inner);
    if (!hasMedia && stripTags(inner).length >= 75) {
      eligibleIndices.push(idx);
    }
  });

  if (!eligibleIndices.length) return html;

  const paragraphUpdates = new Map();
  paragraphs.forEach((match, idx) => {
    paragraphUpdates.set(idx, { attrs: match[1] || '', inner: match[2] || '' });
  });

  const areaCapitalized = currentArea
    ? currentArea.replace(/\b\w/g, c => c.toUpperCase())
    : '';

  let targetCursor = 0;

  for (const pIdx of eligibleIndices) {
    if (targetCursor >= availableTargets.length) break;

    const target = availableTargets[targetCursor];
    const href = `/articles/${target.cleanSlug}.html`;
    const entry = paragraphUpdates.get(pIdx);

    const candidatePhrases = [
      buildAnchorPhraseForTarget(target, currentArea),
      areaCapitalized ? `beachfront hotels in ${areaCapitalized}` : '',
      areaCapitalized ? `where to stay in ${areaCapitalized}` : '',
      areaCapitalized ? `best hotels in ${areaCapitalized}` : '',
      areaCapitalized
    ].filter(Boolean);

    let insertedInMiddle = false;
    for (const phrase of candidatePhrases) {
      const res = linkPhraseWithoutNestedAnchor(entry.inner, phrase, href);
      if (res.linked) {
        entry.inner = res.html;
        insertedInMiddle = true;
        break;
      }
    }

    if (!insertedInMiddle) {
      const anchorLabel = escapeHtmlText(target.cleanTitle);
      const midSentence = ` For more details, see our ${anchorLabel} <a href="${escapeAttr(href)}" style="color: #0d9488; text-decoration: underline; font-weight: 500;">guide</a>.`;
      const sentences = entry.inner.match(/[^.!?]+[.!?]+(?:\s|$)/g);
      if (sentences && sentences.length >= 2) {
        const midIdx = Math.floor(sentences.length / 2);
        sentences[midIdx] = `${sentences[midIdx].trimEnd()}${midSentence} `;
        entry.inner = sentences.join('').trimEnd();
      } else {
        entry.inner = `${entry.inner.trimEnd()}${midSentence}`;
      }
    }

    paragraphUpdates.set(pIdx, entry);
    targetCursor++;
  }

  let currentPIndex = 0;
  return html.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, (fullMatch) => {
    const idx = currentPIndex++;
    const updated = paragraphUpdates.get(idx);
    if (!updated) return fullMatch;
    return `<p${updated.attrs}>${updated.inner}</p>`;
  });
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
  const buildFallbackDate = new Date().toISOString().slice(0, 10);

  for (const article of articles) {
    const cleanRawTitle = stripTitlePrefix(article.title || 'Bali Travel Guide');
    const slug = sanitizeSlug(article.slug || cleanRawTitle);
    if (!slug) continue;

    const titleText = toTitleCase(cleanRawTitle);
    const descText = formatDescription(
      article.description || article.summary || article.content || ''
    );
    const canonicalUrl = `${SITE_URL}/articles/${slug}.html`;
    const coverImage = resolveCoverImage(article);
    const dateBadge = formatDateBadge(article.created_at);
    const datePublishedIso = toIsoDate(article.created_at, buildFallbackDate);
    const dateModifiedIso = toIsoDate(article.updated_at, datePublishedIso);

    let contentHtml =
      article.content && String(article.content).trim()
        ? cleanArticleCopyArtifacts(repairBrokenAffiliateWidgets(String(article.content)))
        : '<p>No content available.</p>';

    contentHtml = applyPhrasePillarLinksToHtml(contentHtml, article, articles);
    contentHtml = injectMeshInlineLinks(contentHtml, article, articles);

    let html = template
      .replaceAll('{{TITLE}}', escapeHtmlText(titleText))
      .replaceAll('{{TITLE_JSON}}', escapeJsonString(titleText))
      .replaceAll('{{DESCRIPTION}}', escapeAttr(descText))
      .replaceAll('{{DESCRIPTION_JSON}}', escapeJsonString(descText))
      .replaceAll('{{CANONICAL_URL}}', escapeAttr(canonicalUrl))
      .replaceAll('{{IMAGE}}', escapeAttr(coverImage))
      .replaceAll('{{DATE}}', escapeHtmlText(dateBadge))
      .replaceAll('{{DATE_PUBLISHED}}', datePublishedIso)
      .replaceAll('{{DATE_MODIFIED}}', dateModifiedIso)
      .replaceAll('{{SLUG}}', escapeAttr(slug))
      .replaceAll('{{CONTENT}}', contentHtml);

    if (/data-article-slug=["'][^"']*["']/i.test(html)) {
      html = html.replace(
        /data-article-slug=["'][^"']*["']/i,
        `data-article-slug="${escapeAttr(slug)}"`
      );
    } else {
      html = html.replace('<body ', `<body data-article-slug="${escapeAttr(slug)}" `);
    }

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
