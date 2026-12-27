import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';

export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  const res = c.res;
  const headers = new Headers(res.headers);
  if (!headers.has('X-Content-Type-Options')) headers.set('X-Content-Type-Options', 'nosniff');
  if (!headers.has('Referrer-Policy')) headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  const body = res.status === 204 || res.status === 304 ? null : res.body;
  c.res = new Response(body, { status: res.status, statusText: res.statusText, headers });
};
