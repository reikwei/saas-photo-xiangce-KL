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
