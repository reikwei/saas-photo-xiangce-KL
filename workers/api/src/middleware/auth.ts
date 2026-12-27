import type { MiddlewareHandler } from 'hono';
import type { Plan, SessionUser, Tenant, User } from '@kl-album/shared';
import type { AppEnv } from '../env';
import { getSession, getSessionToken, getSessionVersion } from '../lib/session';
import { loadPlan } from '../lib/plans';

export const authMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getSessionToken(c);
  if (!token) return c.json({ error: 'unauthorized' }, 401);
  const session = await getSession(c.env, token);
  if (!session) return c.json({ error: 'unauthorized' }, 401);

  const sessionVersion = typeof session.sessver === 'number' ? session.sessver : 0;
  const currentVersion = await getSessionVersion(c.env, session.userId);
  if (sessionVersion !== currentVersion) return c.json({ error: 'unauthorized' }, 401);

  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(session.userId)
    .first<User>();
  if (!user || user.active !== 1) return c.json({ error: 'unauthorized' }, 401);

  const sessionUser: SessionUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tenant_id: user.tenant_id,
    staff_id: user.staff_id,
  };
  c.set('user', sessionUser);
  c.set('sessionToken', token);

  const impersonatedBy = session.impersonatedBy ?? null;
  c.set('impersonatedBy', impersonatedBy);
  let impersonatedByName: string | null = null;
  if (impersonatedBy) {
    const admin = await c.env.DB.prepare('SELECT name, email FROM users WHERE id = ?')
      .bind(impersonatedBy)
      .first<{ name: string | null; email: string }>();
    impersonatedByName = admin?.name ?? admin?.email ?? null;
  }
  c.set('impersonatedByName', impersonatedByName);

  if (user.tenant_id) {
    const tenant = await c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?')
      .bind(user.tenant_id)
      .first<Tenant>();
    if (!tenant) return c.json({ error: 'unauthorized' }, 401);
    c.set('tenant', tenant);
    c.set('plan', await loadPlan(c.env, tenant.plan));
  } else {
    c.set('tenant', null);
    c.set('plan', null as Plan | null);
  }

  await next();
};
