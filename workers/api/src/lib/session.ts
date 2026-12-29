import { SESSION_COOKIE, SESSION_TTL_SECONDS } from '@kl-album/shared';
import type { Env } from '../env';

export interface SessionData {
  userId: string;
  tenantId: string | null;
  role: string;
  impersonatedBy?: string | null;
  sessver?: number;
}

const SESSION_VERSION_PREFIX = 'sessver:';

export function generateSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function getSessionVersion(env: Env, userId: string): Promise<number> {
  try {
    const raw = await env.KV.get(`${SESSION_VERSION_PREFIX}${userId}`);
    const value = Number(raw ?? '0');
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

export async function bumpSessionVersion(env: Env, userId: string): Promise<number> {
  const next = (await getSessionVersion(env, userId)) + 1;
  await env.KV.put(`${SESSION_VERSION_PREFIX}${userId}`, String(next));
  return next;
}

export async function updateSessionVersion(env: Env, token: string, version: number): Promise<void> {
  try {
    const raw = await env.KV.get(`sess:${token}`);
    if (!raw) return;
    const parsed = JSON.parse(raw) as SessionData;
    if (!parsed || typeof parsed.userId !== 'string') return;
    parsed.sessver = version;
    await env.KV.put(`sess:${token}`, JSON.stringify(parsed), {
      expirationTtl: SESSION_TTL_SECONDS,
    });
  } catch {
    // ignore KV failures when refreshing the current session
  }
}

export async function createSession(env: Env, data: SessionData): Promise<string> {
  const token = generateSessionToken();
  const sessver =
    typeof data.sessver === 'number' ? data.sessver : await getSessionVersion(env, data.userId);
  await env.KV.put(`sess:${token}`, JSON.stringify({ ...data, sessver }), {
    expirationTtl: SESSION_TTL_SECONDS,
  });
  return token;
}

export async function getSession(env: Env, token: string): Promise<SessionData | null> {
  try {
    const raw = await env.KV.get(`sess:${token}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionData;
    if (!parsed || typeof parsed.userId !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function destroySession(env: Env, token: string): Promise<void> {
  try {
    await env.KV.delete(`sess:${token}`);
  } catch {
    // ignore KV failures on logout
  }
}

export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

export function getSessionToken(c: {
  req: { header: (name: string) => string | undefined };
}): string | null {
  const cookies = parseCookies(c.req.header('Cookie'));
  return cookies[SESSION_COOKIE] ?? null;
}

export function isSecureRequest(url: string, forwardedProto?: string | null): boolean {
  if (forwardedProto && forwardedProto.split(',')[0].trim() === 'https') return true;
  return url.startsWith('https://');
}

export function buildSessionCookie(
  token: string,
  secure: boolean,
  maxAge: number = SESSION_TTL_SECONDS,
): string {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearCookie(secure: boolean): string {
  const parts = [`${SESSION_COOKIE}=`, 'HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export const STAFF_MARKER_COOKIE = 'kl_staff';
export const STAFF_MARKER_MAX_AGE = 365 * 24 * 60 * 60;

export function buildStaffMarkerCookie(url: string, secure: boolean, baseDomain?: string): string {
  let domain = '';
  try {
    const host = new URL(url).hostname.toLowerCase();
    const root = (baseDomain ?? 'welotg.com').trim().toLowerCase().replace(/^\.+/, '');
    if (root && (host === root || host.endsWith(`.${root}`))) domain = `Domain=.${root}`;
  } catch {
    domain = '';
  }
  const parts = [
    `${STAFF_MARKER_COOKIE}=1`,
    'Path=/',
    ...(domain ? [domain] : []),
    'SameSite=Lax',
    `Max-Age=${STAFF_MARKER_MAX_AGE}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
