import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { verifyPassword } from '../lib/password';
import { isBasicAuthEnforced, loadBasicAuthSettings } from '../lib/systemConfig';
import { clientIp } from './rateLimit';

const REALM = 'Basic realm="Sakura Album Admin", charset="UTF-8"';
const BASIC_AUTH_FAIL_LIMIT = 30;
const BASIC_AUTH_FAIL_WINDOW_SECONDS = 60;

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const left = enc.encode(a);
  const right = enc.encode(b);
  let diff = left.length ^ right.length;
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

function parseBasicHeader(header: string | undefined): { username: string; password: string } | null {
  if (!header) return null;
  const match = /^Basic\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  let decoded: string;
  try {
    const binary = atob(match[1].trim());
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    decoded = new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
  const idx = decoded.indexOf(':');
  if (idx < 0) return null;
  return { username: decoded.slice(0, idx), password: decoded.slice(idx + 1) };
}

function unauthorized(c: Context<AppEnv>, status: 401 | 429 = 401): Response {
  c.header('Cache-Control', 'no-store');
  if (status === 401) c.header('WWW-Authenticate', REALM);
  else c.header('Retry-After', String(BASIC_AUTH_FAIL_WINDOW_SECONDS));
  if (c.req.path.startsWith('/api/')) {
    return c.json({ error: status === 429 ? 'rate_limited' : 'basic_auth_required' }, status);
  }
  return c.text(status === 429 ? 'Too Many Requests' : 'Unauthorized', status);
}

export const basicAuthProtection: MiddlewareHandler<AppEnv> = async (c, next) => {
  const settings = await loadBasicAuthSettings(c.env);
  const hostname = new URL(c.req.url).hostname.toLowerCase();
  if (!isBasicAuthEnforced(settings, c.env, hostname)) {
    await next();
    return;
  }

  const failKey = `rl:basic-auth:${clientIp(c)}`;
  let fails = 0;
  try {
    fails = Number((await c.env.KV.get(failKey)) ?? '0') || 0;
  } catch {
    fails = 0;
  }
  if (fails >= BASIC_AUTH_FAIL_LIMIT) return unauthorized(c, 429);

  const credentials = parseBasicHeader(c.req.header('Authorization'));
  const usernameOk = credentials ? timingSafeEqual(credentials.username, settings.username) : false;
  const passwordOk =
    credentials && settings.passwordHash
      ? await verifyPassword(credentials.password, settings.passwordHash)
      : false;
  if (!credentials || !usernameOk || !passwordOk) {
    try {
      await c.env.KV.put(failKey, String(fails + 1), {
        expirationTtl: BASIC_AUTH_FAIL_WINDOW_SECONDS,
      });
    } catch {
      // KV failures should not bypass the auth check
    }
    return unauthorized(c);
  }
  try {
    await c.env.KV.delete(failKey);
  } catch {
    // ignore KV failures on successful auth
  }

  await next();
};
