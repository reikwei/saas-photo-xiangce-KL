import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export function fail(
  c: Context,
  status: ContentfulStatusCode,
  error: string,
  extra?: Record<string, unknown>,
) {
  return c.json({ error, ...(extra ?? {}) }, status);
}

export function runInBackground(c: Context, promise: Promise<unknown>): void {
  const safe = promise.catch((err) => {
    console.error('[background] task failed:', err instanceof Error ? err.message : String(err));
  });
  try {
    c.executionCtx.waitUntil(safe);
  } catch {
    void safe;
  }
}
