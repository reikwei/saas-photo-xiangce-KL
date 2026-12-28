#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const sitemapPages = [
  { zh: '/', en: '/en', priority: '1.0', changefreq: 'weekly' },
  { zh: '/pricing', en: '/en/pricing', priority: '0.9', changefreq: 'monthly' },
  { zh: '/cases', en: '/en/cases', priority: '0.8', changefreq: 'monthly' },
  { zh: '/faq', en: '/en/faq', priority: '0.8', changefreq: 'monthly' },
  { zh: '/privacy', en: '/en/privacy', priority: '0.3', changefreq: 'yearly' },
  { zh: '/terms', en: '/en/terms', priority: '0.3', changefreq: 'yearly' },
];

function writeFile(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

function buildSitemap() {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [];
  for (const page of sitemapPages) {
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
          `    <lastmod>${today}</lastmod>`,
          `    <changefreq>${page.changefreq}</changefreq>`,
          `    <priority>${page.priority}</priority>`,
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
