import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { verifyPassword } from '../lib/password';
import { timingSafeEqual } from '../lib/secure';
import { isBasicAuthEnforced, loadBasicAuthSettings } from '../lib/systemConfig';
import { clientIp, hitCounter, resetCounter } from './rateLimit';

const REALM = 'Basic realm="Sakura Album Admin", charset="UTF-8"';
const BASIC_AUTH_FAIL_LIMIT = 30;
const BASIC_AUTH_FAIL_WINDOW_SECONDS = 60;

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

  // 失败计数放入 D1 原子自增（原 KV 读-改-写在并发/多 PoP 下可被突破 30 次阈值）
  const failKey = `rl:basic-auth:${clientIp(c)}`;
  const credentials = parseBasicHeader(c.req.header('Authorization'));
  const usernameOk = credentials ? timingSafeEqual(credentials.username, settings.username) : false;
  const passwordOk =
    credentials && settings.passwordHash
      ? await verifyPassword(credentials.password, settings.passwordHash)
      : false;
  if (!credentials || !usernameOk || !passwordOk) {
    let fails = 0;
    try {
      fails = await hitCounter(c.env, failKey, BASIC_AUTH_FAIL_WINDOW_SECONDS);
    } catch {
      // 计数写入失败时仍返回 401，不绕过凭据校验
      fails = 0;
    }
    if (fails > BASIC_AUTH_FAIL_LIMIT) return unauthorized(c, 429);
    return unauthorized(c);
  }
  await resetCounter(c.env, failKey);

  await next();
};
