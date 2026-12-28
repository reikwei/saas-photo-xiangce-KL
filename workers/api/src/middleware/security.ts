import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { isSecureRequest } from '../lib/session';

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://pimg.welotg.com",
  "media-src 'self' blob: https://pimg.welotg.com",
  "font-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  const res = c.res;
  const headers = new Headers(res.headers);
  if (!headers.has('X-Content-Type-Options')) headers.set('X-Content-Type-Options', 'nosniff');
  if (!headers.has('Referrer-Policy')) headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!headers.has('Content-Security-Policy')) headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  if (!headers.has('X-Frame-Options')) headers.set('X-Frame-Options', 'DENY');
  if (!headers.has('Permissions-Policy')) {
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  }
  if (
    !headers.has('Strict-Transport-Security') &&
    isSecureRequest(c.req.url, c.req.header('X-Forwarded-Proto'))
  ) {
    headers.set('Strict-Transport-Security', 'max-age=31536000');
  }
  if (
    !headers.has('Cache-Control') &&
    (c.req.path === '/api' || c.req.path.startsWith('/api/'))
  ) {
    headers.set('Cache-Control', 'no-store');
  }
  const body = res.status === 204 || res.status === 304 ? null : res.body;
  c.res = new Response(body, { status: res.status, statusText: res.statusText, headers });
};
