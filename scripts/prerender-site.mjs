#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const webDist = join(root, 'apps/web/dist');
const siteDist = join(webDist, 'pages');
const ssrEntry = join(root, 'apps/web/dist-ssr/entry-server.js');
const SITE_ORIGIN = 'https://photo.welotg.com';

const routes = [
  { path: '/', out: 'index.html' },
  { path: '/pricing', out: 'pricing/index.html' },
  { path: '/cases', out: 'cases/index.html' },
  { path: '/faq', out: 'faq/index.html' },
  { path: '/privacy', out: 'privacy/index.html' },
  { path: '/terms', out: 'terms/index.html' },
  { path: '/en', out: 'en/index.html' },
  { path: '/en/pricing', out: 'en/pricing/index.html' },
  { path: '/en/cases', out: 'en/cases/index.html' },
  { path: '/en/faq', out: 'en/faq/index.html' },
  { path: '/en/privacy', out: 'en/privacy/index.html' },
  { path: '/en/terms', out: 'en/terms/index.html' },
];

const SITE_COMMON_FILES = [
  'apps/web/src/index.css',
  'apps/web/src/site/content.ts',
  'apps/web/src/site/seo.ts',
  'apps/web/src/site/SiteApp.tsx',
  'apps/web/src/site/shared.tsx',
  'apps/web/src/site/entry-server.tsx',
];

const sitemapPages = [
  { zh: '/', en: '/en', files: ['apps/web/src/site/HomePage.tsx'] },
  { zh: '/pricing', en: '/en/pricing', files: ['apps/web/src/site/PricingPage.tsx'] },
  { zh: '/cases', en: '/en/cases', files: ['apps/web/src/site/CasesPage.tsx'] },
  { zh: '/faq', en: '/en/faq', files: ['apps/web/src/site/FaqPage.tsx'] },
  { zh: '/privacy', en: '/en/privacy', files: ['apps/web/src/site/LegalPages.tsx'] },
  { zh: '/terms', en: '/en/terms', files: ['apps/web/src/site/LegalPages.tsx'] },
];

const SEO_LIMITS = { titleMin: 20, titleMax: 60, descriptionMin: 70, descriptionMax: 160 };
const FULL_WIDTH_RE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;

function displayWidth(value) {
  return [...value].reduce((sum, ch) => sum + (FULL_WIDTH_RE.test(ch) ? 2 : 1), 0);
}

function decodeEntities(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function validateSeo(routePath, html) {
  const title = decodeEntities(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
  const description = decodeEntities(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
  const titleWidth = displayWidth(title);
  const descriptionWidth = displayWidth(description);
  const errors = [];
  if (titleWidth < SEO_LIMITS.titleMin || titleWidth > SEO_LIMITS.titleMax) {
    errors.push(`title 宽度 ${titleWidth} 不在 ${SEO_LIMITS.titleMin}–${SEO_LIMITS.titleMax} 范围: ${title}`);
  }
  if (descriptionWidth < SEO_LIMITS.descriptionMin || descriptionWidth > SEO_LIMITS.descriptionMax) {
    errors.push(
      `description 宽度 ${descriptionWidth} 不在 ${SEO_LIMITS.descriptionMin}–${SEO_LIMITS.descriptionMax} 范围: ${description}`,
    );
  }
  if (errors.length > 0) {
    throw new Error(`[prerender] SEO 长度校验失败 ${routePath}:\n  - ${errors.join('\n  - ')}`);
  }
}

function gitLastModified(files) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...files], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
  } catch {
    // git 不可用时回退到文件修改时间
  }
  let latest = 0;
  for (const file of files) {
    try {
      latest = Math.max(latest, statSync(join(root, file)).mtimeMs);
    } catch {
      // 忽略缺失文件
    }
  }
  return new Date(latest || Date.now()).toISOString().slice(0, 10);
}

function writeFile(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

function buildSitemap() {
  const urls = [];
  for (const page of sitemapPages) {
    const lastmod = gitLastModified([...SITE_COMMON_FILES, ...page.files]);
    const zhUrl = `${SITE_ORIGIN}${page.zh === '/' ? '/' : page.zh}`;
    const enUrl = `${SITE_ORIGIN}${page.en}`;
    const alternates = [
      `    <xhtml:link rel="alternate" hreflang="zh-CN" href="${zhUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${zhUrl}" />`,
    ].join('\n');
    for (const loc of [zhUrl, enUrl]) {
      urls.push(
        [
          '  <url>',
          `    <loc>${loc}</loc>`,
          `    <lastmod>${lastmod}</lastmod>`,
          alternates,
          '  </url>',
        ].join('\n'),
      );
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

const robots = `User-agent: *
Allow: /
Allow: /app/assets/
Allow: /app/site/
Allow: /app/logo.png
Allow: /app/og-image.png
Allow: /app/favicon.ico
Disallow: /app
Disallow: /app/
Disallow: /admin
Disallow: /admin/
Disallow: /signup
Disallow: /tgall
Disallow: /api/
Disallow: /media/

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`;

const clientHtml = readFileSync(join(webDist, 'index.html'), 'utf8');
const assetTags = clientHtml
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line.includes('/app/assets/'))
  .join('\n    ');

if (!assetTags) {
  console.error('[prerender] 未在 apps/web/dist/index.html 中找到 /app/assets/ 资源标签');
  process.exit(1);
}

const { renderDocument, renderOgDocument } = await import(pathToFileURL(ssrEntry).href);

let count = 0;
for (const route of routes) {
  const { html } = renderDocument(route.path, assetTags);
  validateSeo(route.path, html);
  writeFile(join(siteDist, route.out), html);
  writeFile(join(siteDist, 'og', route.out), renderOgDocument(route.path));
  count += 1;
}

const notFound = renderDocument('/404', assetTags);
writeFile(join(siteDist, '404.html'), notFound.html);
const notFoundEn = renderDocument('/en/404', assetTags);
writeFile(join(siteDist, 'en/404.html'), notFoundEn.html);
writeFile(join(siteDist, 'robots.txt'), robots);
writeFile(join(siteDist, 'sitemap.xml'), buildSitemap());

console.log(`[prerender] 已生成 ${count} 个静态页面 + ${count} 个社交预览页 + 404.html + en/404.html + robots.txt + sitemap.xml -> apps/web/dist/pages/`);
