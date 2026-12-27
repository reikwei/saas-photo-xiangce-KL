import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { verifyPassword } from '../lib/password';
import { isBasicAuthEnforced, loadBasicAuthSettings } from '../lib/systemConfig';

const REALM = 'Basic realm="Sakura Album Admin", charset="UTF-8"';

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

function unauthorized(c: Context<AppEnv>): Response {
  c.header('WWW-Authenticate', REALM);
  if (c.req.path.startsWith('/api/')) {
    return c.json({ error: 'basic_auth_required' }, 401);
  }
  return c.text('Unauthorized', 401);
}

export const basicAuthProtection: MiddlewareHandler<AppEnv> = async (c, next) => {
  const settings = await loadBasicAuthSettings(c.env);
  const hostname = new URL(c.req.url).hostname.toLowerCase();
  if (!isBasicAuthEnforced(settings, c.env, hostname)) {
    await next();
    return;
  }

  const credentials = parseBasicHeader(c.req.header('Authorization'));
  if (!credentials) return unauthorized(c);
  if (!timingSafeEqual(credentials.username, settings.username)) return unauthorized(c);
  const passwordOk = await verifyPassword(credentials.password, settings.passwordHash);
  if (!passwordOk) return unauthorized(c);

  await next();
};
