import type { TenantRouteStatus } from '@kl-album/shared';
import type { Env } from '../env';

export interface RouteProvisionResult {
  route_status: TenantRouteStatus;
  route_error: string | null;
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
