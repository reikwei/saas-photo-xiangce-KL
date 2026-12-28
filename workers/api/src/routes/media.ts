import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../env';

export const mediaRoutes = new Hono<AppEnv>();

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';
const MEDIA_KEY_RE =
  /^t\/[A-Za-z0-9_-]{1,64}\/s\/[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-]{1,64}\.(?:jpg|jpeg|png|webp|mp4|webm|mov)$/;
const ALLOWED_CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

function parseRangeHeader(
  header: string,
  size: number,
): { offset: number; length: number } | 'invalid' | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return 'invalid';
  const startRaw = match[1] ?? '';
  const endRaw = match[2] ?? '';
  if (!startRaw && !endRaw) return 'invalid';
  if (!startRaw) {
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid';
    const length = Math.min(suffix, size);
    return { offset: size - length, length };
  }
  const start = Number(startRaw);
  if (!Number.isFinite(start) || start < 0 || start >= size) return 'invalid';
  if (!endRaw) return { offset: start, length: size - start };
  const end = Number(endRaw);
  if (!Number.isFinite(end) || end < start) return 'invalid';
  const clampedEnd = Math.min(end, size - 1);
  return { offset: start, length: clampedEnd - start + 1 };
}

async function handleMedia(c: Context<AppEnv>): Promise<Response> {
  const rawKey = c.req.path.slice('/media/'.length);
  let key: string;
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    return c.json({ error: 'not_found' }, 404);
  }
  if (!key || !MEDIA_KEY_RE.test(key)) return c.json({ error: 'not_found' }, 404);

  const head = await c.env.R2.head(key);
  if (!head) return c.json({ error: 'not_found' }, 404);

  const rawContentType = (head.httpMetadata?.contentType || '').toLowerCase();
  const contentType = ALLOWED_CONTENT_TYPES.has(rawContentType)
    ? rawContentType
    : 'application/octet-stream';
  const total = head.size;
  const baseHeaders: Record<string, string> = {
    'Content-Type': contentType,
    'Cache-Control': IMMUTABLE_CACHE,
    'Accept-Ranges': 'bytes',
  };

  const rangeHeader = c.req.header('Range');
  if (rangeHeader) {
    const parsed = parseRangeHeader(rangeHeader, total);
    if (parsed === 'invalid') {
      return new Response(null, {
        status: 416,
        headers: { ...baseHeaders, 'Content-Range': `bytes */${total}` },
      });
    }
    if (parsed) {
      const obj = await c.env.R2.get(key, {
        range: { offset: parsed.offset, length: parsed.length },
      });
      if (!obj) return c.json({ error: 'not_found' }, 404);
      const headers = new Headers(baseHeaders);
      headers.set(
        'Content-Range',
        `bytes ${parsed.offset}-${parsed.offset + parsed.length - 1}/${total}`,
      );
      headers.set('Content-Length', String(parsed.length));
      if (c.req.method === 'HEAD') return new Response(null, { status: 206, headers });
      return new Response(obj.body, { status: 206, headers });
    }
  }

  const obj = await c.env.R2.get(key);
  if (!obj) return c.json({ error: 'not_found' }, 404);
  const headers = new Headers(baseHeaders);
  headers.set('Content-Length', String(obj.size));
  if (c.req.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(obj.body, { status: 200, headers });
}

mediaRoutes.on(['GET', 'HEAD'], '/*', handleMedia);
