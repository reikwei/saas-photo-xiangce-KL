import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { isLocalHostname, isProductionEnv } from '../lib/env';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const csrfProtection: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!SAFE_METHODS.has(c.req.method.toUpperCase())) {
    const origin = c.req.header('Origin');
    if (origin) {
      let originUrl: URL | null = null;
      try {
        originUrl = new URL(origin);
      } catch {
        originUrl = null;
      }
      if (!originUrl) return c.json({ error: 'csrf_failed' }, 403);
      const requestUrl = new URL(c.req.url);
      const host = c.req.header('Host') ?? requestUrl.host;
      const production = isProductionEnv(c.env, requestUrl.hostname);
      const sameHost = originUrl.host === host && originUrl.protocol === requestUrl.protocol;
      const localAllowed = !production && isLocalHostname(originUrl.hostname);
      if (!sameHost && !localAllowed) return c.json({ error: 'csrf_failed' }, 403);
    }
  }
  await next();
};
