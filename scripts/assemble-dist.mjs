#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

function placeholder(title) {
  return `<!doctype html>
<html lang="zh">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
  </head>
  <body>
    <div id="app"><h1>${title}</h1><p>前端尚未构建，请先运行 npm run build。</p></div>
  </body>
</html>
`;
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const albumDist = join(root, 'apps/album/dist');
if (existsSync(join(albumDist, 'index.html'))) {
  cpSync(albumDist, dist, { recursive: true });
  console.log('[assemble] apps/album/dist -> dist/');
} else {
  writeFileSync(join(dist, 'index.html'), placeholder('今日在岗相册（占位）'));
  console.log('[assemble] apps/album/dist 不存在，写入占位 dist/index.html');
}

const webDist = join(root, 'apps/web/dist');
const appDir = join(dist, 'app');
const siteDir = join(webDist, 'pages');
if (existsSync(join(webDist, 'index.html'))) {
  cpSync(webDist, appDir, {
    recursive: true,
    filter: (src) => src !== siteDir && !src.startsWith(`${siteDir}${sep}`),
  });
  console.log('[assemble] apps/web/dist -> dist/app/');
} else {
  mkdirSync(appDir, { recursive: true });
  writeFileSync(join(appDir, 'index.html'), placeholder('商家后台（占位）'));
  console.log('[assemble] apps/web/dist 不存在，写入占位 dist/app/index.html');
}

if (existsSync(siteDir)) {
  cpSync(siteDir, join(dist, 'site'), { recursive: true });
  for (const file of ['robots.txt', 'sitemap.xml']) {
    if (existsSync(join(siteDir, file))) {
      cpSync(join(siteDir, file), join(dist, file));
    }
  }
  console.log('[assemble] apps/web/dist/pages -> dist/site/（含 robots.txt / sitemap.xml）');
} else {
  console.log('[assemble] apps/web/dist/pages 不存在，跳过官网静态页');
}
