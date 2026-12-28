import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';

function sanitizeIp(raw: string | undefined): string {
  if (!raw) return '';
  const first = raw.split(',')[0]?.trim() ?? '';
  return first.slice(0, 64).replace(/[^0-9a-fA-F:.]/g, '');
}

export function clientIp(c: {
  req: { header: (name: string) => string | undefined };
}): string {
  const cfIp = sanitizeIp(c.req.header('CF-Connecting-IP'));
  if (cfIp) return cfIp;
  const forwarded = sanitizeIp(c.req.header('X-Forwarded-For'));
  if (forwarded) return forwarded;
  return '127.0.0.1';
}

export async function consumeRateLimit(
  kv: KVNamespace,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number }> {
  let count = 0;
  try {
    count = Number((await kv.get(key)) ?? '0') || 0;
  } catch {
    count = 0;
  }
  if (count >= limit) return { allowed: false, remaining: 0 };
  try {
    await kv.put(key, String(count + 1), { expirationTtl: Math.max(60, windowSeconds) });
  } catch {
    // KV failures should not block requests
  }
  return { allowed: true, remaining: Math.max(0, limit - count - 1) };
}

export function rateLimit(options: {
  limit: number;
  windowSeconds: number;
  keyPrefix: string;
}): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const key = `rl:${options.keyPrefix}:${clientIp(c)}`;
    const { allowed } = await consumeRateLimit(c.env.KV, key, options.limit, options.windowSeconds);
    if (!allowed) return c.json({ error: 'rate_limited' }, 429);
    await next();
  };
}
