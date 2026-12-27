import { SESSION_COOKIE, SESSION_TTL_SECONDS } from '@kl-album/shared';
import type { Env } from '../env';

export interface SessionData {
  userId: string;
  tenantId: string | null;
  role: string;
  impersonatedBy?: string | null;
}

export function generateSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createSession(env: Env, data: SessionData): Promise<string> {
  const token = generateSessionToken();
  await env.KV.put(`sess:${token}`, JSON.stringify(data), {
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
