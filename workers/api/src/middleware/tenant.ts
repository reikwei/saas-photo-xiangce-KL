import type { MiddlewareHandler } from 'hono';
import { isTenantSuspended } from '@kl-album/shared';
import type { AppEnv } from '../env';

export const tenantMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const tenant = c.get('tenant');
  if (!tenant) return c.json({ error: 'forbidden' }, 403);
  await next();
};

export const tenantWriteGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const tenant = c.get('tenant');
    if (tenant && isTenantSuspended(tenant)) {
      return c.json({ error: 'tenant_suspended' }, 403);
    }
  }
  await next();
};
