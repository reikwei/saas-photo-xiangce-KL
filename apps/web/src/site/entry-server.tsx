import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { SiteApp } from './SiteApp';
import { buildHeadTags, escapeHtml, getLcpImage, getRouteMeta } from './seo';

function stripAutoImagePreloads(html: string): string {
  return html.replace(/<link rel="preload" as="image" href="[^"]*"(?: fetchPriority="[^"]*")?\/>/g, '');
}

export function render(url: string): string {
  return stripAutoImagePreloads(
    renderToString(
      <MemoryRouter initialEntries={[url]}>
        <SiteApp />
      </MemoryRouter>,
    ),
  );
}

export function renderDocument(url: string, assetTags: string): { html: string; status: number } {
  const meta = getRouteMeta(url);
  const body = render(url);
  const head = buildHeadTags(url);
  const lcpImage = getLcpImage(url);
  const preload = lcpImage
    ? `\n    <link rel="preload" as="image" href="${lcpImage}" fetchpriority="high" />`
    : '';
  const lang = meta.lang === 'zh' ? 'zh-CN' : 'en';
  const html = `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#fbf8f4" />
    <link rel="icon" href="/app/favicon.ico" sizes="any" />
    <link rel="icon" type="image/png" href="/app/logo.png" />
    <link rel="apple-touch-icon" href="/app/logo.png" />
    ${head}${preload}
    ${assetTags}
  </head>
  <body>
    <div id="root">${body}</div>
  </body>
</html>
`;
  return { html, status: meta.status };
}

export function renderOgDocument(url: string): string {
  const meta = getRouteMeta(url);
  const head = buildHeadTags(url, { jsonLd: false });
  const lang = meta.lang === 'zh' ? 'zh-CN' : 'en';
  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    ${head}
  </head>
  <body>
    <h1>${escapeHtml(meta.title)}</h1>
    <p>${escapeHtml(meta.description)}</p>
    <p><a href="${escapeHtml(meta.canonical)}">${escapeHtml(meta.canonical)}</a></p>
  </body>
</html>
`;
}
