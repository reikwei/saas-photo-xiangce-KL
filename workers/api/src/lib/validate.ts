import type { Context } from 'hono';

export type ParseResult<T> = { ok: true; data: T } | { ok: false; response: Response };

export interface SchemaLike<T> {
  safeParse(input: unknown): SafeParseResult<T>;
}

export type SafeParseResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: {
        issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>;
      };
    };

export async function parseJson<T>(c: Context, schema: SchemaLike<T>): Promise<ParseResult<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return { ok: false, response: c.json({ error: 'invalid_request' }, 400) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: c.json(
        {
          error: 'invalid_request',
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
        400,
      ),
    };
  }
  return { ok: true, data: parsed.data };
}
