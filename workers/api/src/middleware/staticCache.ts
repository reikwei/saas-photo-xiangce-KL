import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';

const HASHED_ASSET_RE = /^\/(?:app\/)?assets\/.+-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/i;
const IMAGE_ASSET_RE = /^\/(?:app\/site\/.+|(?:app\/)?(?:logo\.(?:png|webp)|og-image\.png|favicon\.ico))$/i;
const SITE_FILE_RE = /^\/(?:robots\.txt|sitemap\.xml)$/;

export const staticCache: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  const path = c.req.path;
  let cacheControl: string | null = null;
  if (HASHED_ASSET_RE.test(path)) {
    cacheControl = 'public, max-age=31536000, immutable';
  } else if (IMAGE_ASSET_RE.test(path)) {
    cacheControl = 'public, max-age=604800';
  } else if (SITE_FILE_RE.test(path)) {
    cacheControl = 'public, max-age=3600';
  }
  if (!cacheControl) return;
  c.header('Cache-Control', cacheControl);
};
