import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Env } from '../env';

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

type DbEnv = Pick<Env, 'DB'>;

// 原子自增计数（D1 单条 UPSERT ... RETURNING），窗口过期后自动从 1 重新计数。
// 替代原先 KV get → put 的读-改-写（并发/多 PoP 下会丢计数）。
export async function hitCounter(env: DbEnv, key: string, windowSeconds: number): Promise<number> {
  const now = Date.now();
  const windowMs = Math.max(1, windowSeconds) * 1000;
  const expiresAt = now + windowMs;
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, expires_at) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.expires_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
       expires_at = CASE WHEN rate_limits.expires_at <= ? THEN ? ELSE rate_limits.expires_at END
     RETURNING count`,
  )
    .bind(key, expiresAt, now, now, expiresAt)
    .first<{ count: number }>();
  return Number(row?.count ?? 1);
}

export async function peekCounter(env: DbEnv, key: string): Promise<number> {
  const row = await env.DB.prepare('SELECT count, expires_at FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ count: number; expires_at: number }>();
  if (!row) return 0;
  if (Number(row.expires_at) <= Date.now()) return 0;
  return Number(row.count ?? 0);
}

export async function resetCounter(env: DbEnv, key: string): Promise<void> {
  try {
    await env.DB.prepare('DELETE FROM rate_limits WHERE key = ?').bind(key).run();
  } catch {
    // 计数清理失败不影响业务
  }
}

export async function consumeRateLimit(
  env: DbEnv,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number }> {
  const count = await hitCounter(env, key, windowSeconds);
  const allowed = count <= limit;
  return { allowed, remaining: allowed ? Math.max(0, limit - count) : 0 };
}

export function rateLimit(options: {
  limit: number;
  windowSeconds: number;
  keyPrefix: string;
}): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const key = `rl:${options.keyPrefix}:${clientIp(c)}`;
    const { allowed } = await consumeRateLimit(c.env, key, options.limit, options.windowSeconds);
    if (!allowed) return c.json({ error: 'rate_limited' }, 429);
    await next();
  };
}
