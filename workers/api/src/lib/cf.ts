import type { TenantRouteStatus } from '@kl-album/shared';
import type { Env } from '../env';

export interface RouteProvisionResult {
  route_status: TenantRouteStatus;
  route_error: string | null;
}

export interface CustomHostnameResult {
  ok: boolean;
  id?: string;
  status?: string;
  ssl_status?: string | null;
  verification?: unknown;
  error?: string;
}

const DEFAULT_CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const DEFAULT_ZONE_ID = 'd3817b2dfc1885116930e8e6a8680450';
const DEFAULT_WORKER_NAME = 'kl-album-api';
const DEFAULT_BASE_DOMAIN = 'welotg.com';

export function albumBaseDomain(env: Env): string {
  const raw = (env.ALBUM_BASE_DOMAIN || DEFAULT_BASE_DOMAIN).trim().replace(/^\.+|\.+$/g, '');
  return raw || DEFAULT_BASE_DOMAIN;
}

export function albumUrl(env: Env, slug: string): string {
  return `https://${slug}.${albumBaseDomain(env)}`;
}

export function appBaseUrl(env: Env): string {
  return (env.APP_BASE_URL || 'https://p.welotg.com').trim().replace(/\/+$/, '');
}

async function saveRouteStatus(
  env: Env,
  tenantId: string,
  status: TenantRouteStatus,
  error: string | null,
): Promise<void> {
  await env.DB.prepare('UPDATE tenants SET route_status = ?, route_error = ? WHERE id = ?')
    .bind(status, error, tenantId)
    .run();
}

export async function provisionTenantRoute(
  env: Env,
  tenant: { id: string; slug: string; route_status?: string | null },
): Promise<RouteProvisionResult> {
  const token = (env.CF_API_TOKEN ?? '').trim();
  if (!token) {
    if (tenant.route_status === 'active') {
      return { route_status: 'active', route_error: null };
    }
    await saveRouteStatus(env, tenant.id, 'pending', null);
    return { route_status: 'pending', route_error: null };
  }

  const base = (env.CF_API_BASE || DEFAULT_CF_API_BASE).trim().replace(/\/+$/, '');
  const zoneId = (env.CF_ZONE_ID || DEFAULT_ZONE_ID).trim();
  const script = (env.CF_WORKER_NAME || DEFAULT_WORKER_NAME).trim();
  const pattern = `${tenant.slug}.${albumBaseDomain(env)}/*`;

  let result: RouteProvisionResult;
  try {
    const res = await fetch(`${base}/zones/${encodeURIComponent(zoneId)}/workers/routes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pattern, script }),
      signal: AbortSignal.timeout(8000),
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    const obj = (data && typeof data === 'object' ? data : {}) as {
      success?: boolean;
      errors?: Array<{ code?: number; message?: string }>;
    };
    if (res.ok && obj.success !== false) {
      result = { route_status: 'active', route_error: null };
    } else {
      const errors = Array.isArray(obj.errors) ? obj.errors : [];
      const codes = errors.map((e) => Number(e?.code)).filter((n) => Number.isFinite(n));
      const message =
        errors
          .map((e) => e?.message)
          .filter(Boolean)
          .join('; ') || `HTTP ${res.status}`;
      const alreadyExists =
        codes.includes(10020) || /already exists|duplicate|route exists/i.test(message);
      if (alreadyExists) {
        result = { route_status: 'active', route_error: null };
      } else {
        result = {
          route_status: 'failed',
          route_error: `HTTP ${res.status}: ${message}`.slice(0, 500),
        };
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    result = { route_status: 'failed', route_error: `request_failed: ${message}`.slice(0, 500) };
  }

  await saveRouteStatus(env, tenant.id, result.route_status, result.route_error);
  return result;
}

interface CfCustomHostnamePayload {
  success?: boolean;
  result?: {
    id?: unknown;
    status?: unknown;
    ssl?: { status?: unknown } | null;
    ownership_verification?: unknown;
  } | null;
  errors?: Array<{ code?: number; message?: string }>;
}

function cfErrorSummary(status: number, obj: CfCustomHostnamePayload): string {
  const errors = Array.isArray(obj.errors) ? obj.errors : [];
  const message = errors
    .map((e) => e?.message)
    .filter(Boolean)
    .join('; ');
  return `HTTP ${status}: ${message || 'cloudflare_api_failed'}`.slice(0, 500);
}

async function cfCustomHostnameRequest(
  env: Env,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; data: CfCustomHostnamePayload; error?: string }> {
  const token = (env.CF_API_TOKEN ?? '').trim();
  if (!token) return { ok: false, status: 0, data: {}, error: 'CF_API_TOKEN not configured' };
  const base = (env.CF_API_BASE || DEFAULT_CF_API_BASE).trim().replace(/\/+$/, '');
  const zoneId = (env.CF_ZONE_ID || DEFAULT_ZONE_ID).trim();
  try {
    const res = await fetch(`${base}/zones/${encodeURIComponent(zoneId)}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(8000),
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    const obj = (data && typeof data === 'object' ? data : {}) as CfCustomHostnamePayload;
    if (res.ok && obj.success !== false) {
      return { ok: true, status: res.status, data: obj };
    }
    return { ok: false, status: res.status, data: obj, error: cfErrorSummary(res.status, obj) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 0, data: {}, error: `request_failed: ${message}`.slice(0, 500) };
  }
}

function mapCustomHostname(data: CfCustomHostnamePayload): {
  id?: string;
  status?: string;
  ssl_status: string | null;
  verification: unknown;
} {
  const result = data.result ?? {};
  return {
    ...(typeof result.id === 'string' ? { id: result.id } : {}),
    ...(typeof result.status === 'string' ? { status: result.status } : {}),
    ssl_status:
      result.ssl && typeof result.ssl === 'object' && typeof result.ssl.status === 'string'
        ? result.ssl.status
        : null,
    verification: result.ownership_verification ?? null,
  };
}

export async function createCustomHostname(
  env: Env,
  hostname: string,
): Promise<CustomHostnameResult> {
  const res = await cfCustomHostnameRequest(env, 'POST', '/custom_hostnames', {
    hostname,
    ssl: { method: 'http', type: 'dv' },
  });
  if (!res.ok) return { ok: false, error: res.error || 'cloudflare_api_failed' };
  const mapped = mapCustomHostname(res.data);
  if (!mapped.id) return { ok: false, error: 'cloudflare_api_missing_id' };
  return {
    ok: true,
    id: mapped.id,
    status: mapped.status ?? 'pending',
    ssl_status: mapped.ssl_status,
    verification: mapped.verification,
  };
}

export async function getCustomHostname(env: Env, id: string): Promise<CustomHostnameResult> {
  const res = await cfCustomHostnameRequest(
    env,
    'GET',
    `/custom_hostnames/${encodeURIComponent(id)}`,
  );
  if (!res.ok) return { ok: false, error: res.error || 'cloudflare_api_failed' };
  const mapped = mapCustomHostname(res.data);
  return {
    ok: true,
    ...(mapped.id ? { id: mapped.id } : {}),
    ...(mapped.status ? { status: mapped.status } : {}),
    ssl_status: mapped.ssl_status,
    verification: mapped.verification,
  };
}

export async function deleteCustomHostname(env: Env, id: string): Promise<CustomHostnameResult> {
  const res = await cfCustomHostnameRequest(
    env,
    'DELETE',
    `/custom_hostnames/${encodeURIComponent(id)}`,
  );
  if (!res.ok) return { ok: false, error: res.error || 'cloudflare_api_failed' };
  return { ok: true };
}
