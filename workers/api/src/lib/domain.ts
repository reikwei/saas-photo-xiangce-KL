import type { Tenant } from '@kl-album/shared';
import type { Env } from '../env';
import { writeAudit } from './audit';
import {
  albumBaseDomain,
  appBaseUrl,
  createCustomHostname,
  deleteCustomHostname,
  getCustomHostname,
} from './cf';

export const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export const ADMIN_DOMAIN_GUIDANCE =
  '需在 Cloudflare 控制台为 welotg.com 开通 Cloudflare for SaaS 并设置回退源，然后重试';
export const APP_DOMAIN_GUIDANCE =
  '域名已保存，平台将手动协助完成配置，请稍后点击「刷新状态」查看进度或联系客服';

export function cnameTarget(env: Env): string {
  try {
    return new URL(appBaseUrl(env)).hostname;
  } catch {
    return 'p.welotg.com';
  }
}

export function isValidCustomDomain(env: Env, domain: string): boolean {
  const baseDomain = albumBaseDomain(env).toLowerCase();
  return (
    DOMAIN_RE.test(domain) &&
    domain !== baseDomain &&
    !domain.endsWith(`.${baseDomain}`) &&
    !domain.startsWith('*.')
  );
}

export async function isDomainTaken(env: Env, domain: string, tenantId: string): Promise<boolean> {
  const dup = await env.DB.prepare(
    'SELECT id FROM tenants WHERE lower(custom_domain) = lower(?) AND id != ?',
  )
    .bind(domain, tenantId)
    .first<{ id: string }>();
  return Boolean(dup);
}

export interface BindDomainResult {
  ok: boolean;
  manual_required?: boolean;
  error?: string;
  guidance?: string;
  custom_domain: string;
  custom_hostname_id?: string | null;
  custom_hostname_status: string;
  verification?: unknown;
}

export async function bindTenantDomain(
  env: Env,
  tenant: Tenant,
  domain: string,
  options: { userId: string | null; guidance: string },
): Promise<BindDomainResult> {
  let cfResult: { ok: boolean; id?: string; status?: string; verification?: unknown; error?: string };
  if (tenant.custom_hostname_id && tenant.custom_domain === domain) {
    const refreshed = await getCustomHostname(env, tenant.custom_hostname_id);
    cfResult = refreshed.ok
      ? {
          ok: true,
          id: tenant.custom_hostname_id,
          status: refreshed.status,
          verification: refreshed.verification,
        }
      : { ok: false, error: refreshed.error };
  } else {
    if (tenant.custom_hostname_id && tenant.custom_domain && tenant.custom_domain !== domain) {
      await deleteCustomHostname(env, tenant.custom_hostname_id);
    }
    cfResult = await createCustomHostname(env, domain);
  }

  if (cfResult.ok && cfResult.id) {
    const hostnameStatus = cfResult.status || 'pending';
    await env.DB.prepare(
      'UPDATE tenants SET custom_domain = ?, custom_hostname_id = ?, custom_hostname_status = ? WHERE id = ?',
    )
      .bind(domain, cfResult.id, hostnameStatus, tenant.id)
      .run();
    await writeAudit(env, {
      tenantId: tenant.id,
      userId: options.userId,
      action: 'tenant.domain',
      target: `tenant:${tenant.id}`,
      detail: {
        custom_domain: { from: tenant.custom_domain, to: domain },
        custom_hostname_id: cfResult.id,
        custom_hostname_status: hostnameStatus,
        ok: true,
      },
    });
    return {
      ok: true,
      custom_domain: domain,
      custom_hostname_id: cfResult.id,
      custom_hostname_status: hostnameStatus,
      ...(cfResult.verification !== undefined && cfResult.verification !== null
        ? { verification: cfResult.verification }
        : {}),
    };
  }

  const error = cfResult.error || 'cloudflare_api_failed';
  await env.DB.prepare(
    "UPDATE tenants SET custom_domain = ?, custom_hostname_id = NULL, custom_hostname_status = 'manual_required' WHERE id = ?",
  )
    .bind(domain, tenant.id)
    .run();
  await writeAudit(env, {
    tenantId: tenant.id,
    userId: options.userId,
    action: 'tenant.domain',
    target: `tenant:${tenant.id}`,
    detail: {
      custom_domain: { from: tenant.custom_domain, to: domain },
      custom_hostname_status: 'manual_required',
      ok: false,
      error,
    },
  });
  return {
    ok: false,
    manual_required: true,
    error,
    guidance: options.guidance,
    custom_domain: domain,
    custom_hostname_id: null,
    custom_hostname_status: 'manual_required',
  };
}

export interface DomainStatusResult {
  custom_domain: string | null;
  custom_hostname_status: string | null;
  ssl_status?: string | null;
  verification?: unknown;
}

export async function refreshTenantDomainStatus(
  env: Env,
  tenant: Tenant,
): Promise<DomainStatusResult> {
  let status = tenant.custom_hostname_status;
  let sslStatus: string | null | undefined;
  let verification: unknown;
  if (tenant.custom_hostname_id) {
    const refreshed = await getCustomHostname(env, tenant.custom_hostname_id);
    if (refreshed.ok) {
      if (refreshed.status) status = refreshed.status;
      sslStatus = refreshed.ssl_status ?? null;
      verification = refreshed.verification ?? null;
      if (status && status !== tenant.custom_hostname_status) {
        await env.DB.prepare('UPDATE tenants SET custom_hostname_status = ? WHERE id = ?')
          .bind(status, tenant.id)
          .run();
      }
    }
  }
  return {
    custom_domain: tenant.custom_domain,
    custom_hostname_status: status,
    ...(sslStatus !== undefined ? { ssl_status: sslStatus } : {}),
    ...(verification !== undefined && verification !== null ? { verification } : {}),
  };
}

export async function removeTenantDomain(
  env: Env,
  tenant: Tenant,
  userId: string | null,
): Promise<void> {
  if (tenant.custom_hostname_id) {
    await deleteCustomHostname(env, tenant.custom_hostname_id);
  }
  await env.DB.prepare(
    'UPDATE tenants SET custom_domain = NULL, custom_hostname_id = NULL, custom_hostname_status = NULL WHERE id = ?',
  )
    .bind(tenant.id)
    .run();
  await writeAudit(env, {
    tenantId: tenant.id,
    userId,
    action: 'tenant.domain_remove',
    target: `tenant:${tenant.id}`,
    detail: {
      custom_domain: { from: tenant.custom_domain, to: null },
      custom_hostname_id: { from: tenant.custom_hostname_id, to: null },
    },
  });
}
