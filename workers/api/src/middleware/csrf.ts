import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '::1'
  );
}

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
      const envName =
        c.env.ENVIRONMENT ?? (isLocalHostname(requestUrl.hostname) ? 'development' : 'production');
      const sameHost = originUrl.host === host;
      const localAllowed = envName !== 'production' && isLocalHostname(originUrl.hostname);
      if (!sameHost && !localAllowed) return c.json({ error: 'csrf_failed' }, 403);
    }
  }
  await next();
};
