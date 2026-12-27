#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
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
if (existsSync(join(webDist, 'index.html'))) {
  cpSync(webDist, appDir, { recursive: true });
  console.log('[assemble] apps/web/dist -> dist/app/');
} else {
  mkdirSync(appDir, { recursive: true });
  writeFileSync(join(appDir, 'index.html'), placeholder('商家后台（占位）'));
  console.log('[assemble] apps/web/dist 不存在，写入占位 dist/app/index.html');
}
