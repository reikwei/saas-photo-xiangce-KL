import { Hono } from 'hono';
import {
  LOGIN_IP_RATE_LIMIT,
  LOGIN_RATE_LIMIT,
  LOGIN_RATE_WINDOW_SECONDS,
  accountUpdateSchema,
  loginSchema,
  type AccountUpdateResponse,
  type AuthResponse,
  type ImpersonateResponse,
  type Plan,
  type Tenant,
  type User,
} from '@kl-album/shared';
import type { AppEnv } from '../env';
import { writeAudit } from '../lib/audit';
import { hashPassword, verifyPassword } from '../lib/password';
import {
  buildClearCookie,
  buildSessionCookie,
  buildStaffMarkerCookie,
  bumpSessionVersion,
  createSession,
  destroySession,
  getSession,
  getSessionToken,
  isSecureRequest,
  updateSessionVersion,
} from '../lib/session';
import { loadPlan } from '../lib/plans';
import { parseJson } from '../lib/validate';
import { authMiddleware } from '../middleware/auth';
import { clientIp, consumeRateLimit, resetCounter } from '../middleware/rateLimit';

export const authRoutes = new Hono<AppEnv>();

const DUMMY_PASSWORD_HASH =
  'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const ACCOUNT_UPDATE_RATE_LIMIT = 30;
const ACCOUNT_UPDATE_RATE_WINDOW_SECONDS = 60;

function toLoginTenant(tenant: Tenant) {
  return {
    id: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    plan: tenant.plan,
    status: tenant.status,
    trial_ends_at: tenant.trial_ends_at,
    period_ends_at: tenant.period_ends_at,
  };
}

authRoutes.post('/login', async (c) => {
  const parsed = await parseJson(c, loginSchema);
  if (!parsed.ok) return parsed.response;
  const { email, password } = parsed.data;

  const ip = clientIp(c);
  const ipRl = await consumeRateLimit(
    c.env,
    `rl:login-ip:${ip}`,
    LOGIN_IP_RATE_LIMIT,
    LOGIN_RATE_WINDOW_SECONDS,
  );
  if (!ipRl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const rlKey = `rl:login:${ip}:${email}`;
  const rl = await consumeRateLimit(
    c.env,
    rlKey,
    LOGIN_RATE_LIMIT,
    LOGIN_RATE_WINDOW_SECONDS,
  );
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const user = await c.env.DB.prepare('SELECT * FROM users WHERE lower(email) = lower(?)')
    .bind(email)
    .first<User>();
  if (!user) {
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    return c.json({ error: 'invalid_credentials' }, 401);
  }

  const passwordOk = await verifyPassword(password, user.password_hash);
  if (!passwordOk) return c.json({ error: 'invalid_credentials' }, 401);
  if (user.active !== 1) return c.json({ error: 'account_disabled' }, 403);

  let tenant: Tenant | null = null;
  let plan: Plan | null = null;
  if (user.role !== 'platform') {
    if (!user.tenant_id) return c.json({ error: 'invalid_credentials' }, 401);
    tenant = await c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?')
      .bind(user.tenant_id)
      .first<Tenant>();
    if (!tenant) return c.json({ error: 'invalid_credentials' }, 401);
    plan = await loadPlan(c.env, tenant.plan);
  }

  const token = await createSession(c.env, {
    userId: user.id,
    tenantId: user.tenant_id,
    role: user.role,
  });
  await resetCounter(c.env, rlKey);
  await writeAudit(c.env, {
    tenantId: user.tenant_id,
    userId: user.id,
    action: 'user.login',
    target: `user:${user.id}`,
    detail: { email: user.email, role: user.role, ip },
  });

  const secure = isSecureRequest(c.req.url, c.req.header('X-Forwarded-Proto'));
  c.header('Set-Cookie', buildSessionCookie(token, secure));
  c.header(
    'Set-Cookie',
    buildStaffMarkerCookie(c.req.url, secure, c.env.ALBUM_BASE_DOMAIN),
    { append: true },
  );

  const body: AuthResponse = {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenant_id: user.tenant_id,
      staff_id: user.staff_id,
    },
    tenant: tenant ? toLoginTenant(tenant) : null,
    plan,
    impersonated: false,
  };
  return c.json(body);
});

authRoutes.post('/logout', async (c) => {
  const token = getSessionToken(c);
  if (token) {
    const session = await getSession(c.env, token);
    await destroySession(c.env, token);
    if (session) {
      await writeAudit(c.env, {
        tenantId: session.tenantId,
        userId: session.userId,
        action: 'user.logout',
        target: `user:${session.userId}`,
        detail: { role: session.role, ip: clientIp(c) },
      });
    }
  }
  const secure = isSecureRequest(c.req.url, c.req.header('X-Forwarded-Proto'));
  c.header('Set-Cookie', buildClearCookie(secure));
  return c.json({ ok: true });
});

authRoutes.post('/exit-impersonation', authMiddleware, async (c) => {
  const sessionUser = c.get('user');
  const impersonatedBy = c.get('impersonatedBy');
  const tenant = c.get('tenant');
  const secure = isSecureRequest(c.req.url, c.req.header('X-Forwarded-Proto'));

  if (!impersonatedBy) {
    c.header('Set-Cookie', buildClearCookie(secure));
    return c.json({ error: 'not_impersonating' }, 403);
  }

  const admin = await c.env.DB.prepare(
    "SELECT * FROM users WHERE id = ? AND role = 'platform' AND active = 1",
  )
    .bind(impersonatedBy)
    .first<User>();
  if (!admin) {
    await destroySession(c.env, c.get('sessionToken'));
    c.header('Set-Cookie', buildClearCookie(secure));
    return c.json({ error: 'admin_unavailable' }, 403);
  }

  const token = await createSession(c.env, {
    userId: admin.id,
    tenantId: null,
    role: 'platform',
  });
  await destroySession(c.env, c.get('sessionToken'));
  c.header('Set-Cookie', buildSessionCookie(token, secure));
  c.header(
    'Set-Cookie',
    buildStaffMarkerCookie(c.req.url, secure, c.env.ALBUM_BASE_DOMAIN),
    { append: true },
  );

  await writeAudit(c.env, {
    tenantId: tenant?.id ?? null,
    userId: admin.id,
    action: 'tenant.exit_impersonate',
    target: `user:${sessionUser.id}`,
    detail: { impersonated_user_id: sessionUser.id, impersonated_email: sessionUser.email },
  });

  const body: ImpersonateResponse = { ok: true, redirect: '/admin/' };
  return c.json(body);
});

authRoutes.get('/me', authMiddleware, async (c) => {
  const user = c.get('user');
  const tenant = c.get('tenant');
  const plan = c.get('plan');
  const impersonated = !!c.get('impersonatedBy');
  const body: AuthResponse = {
    user,
    tenant: tenant ? toLoginTenant(tenant) : null,
    plan,
    impersonated,
    ...(impersonated ? { impersonated_by: c.get('impersonatedByName') } : {}),
  };
  return c.json(body);
});

authRoutes.patch('/account', authMiddleware, async (c) => {
  const sessionUser = c.get('user');
  const rl = await consumeRateLimit(
    c.env,
    `rl:account:${sessionUser.id}`,
    ACCOUNT_UPDATE_RATE_LIMIT,
    ACCOUNT_UPDATE_RATE_WINDOW_SECONDS,
  );
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);
  const parsed = await parseJson(c, accountUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  const existing = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(sessionUser.id)
    .first<User>();
  if (!existing) return c.json({ error: 'unauthorized' }, 401);

  const passwordOk = await verifyPassword(input.current_password, existing.password_hash);
  if (!passwordOk) return c.json({ error: 'wrong_password' }, 400);

  const changes: Record<string, unknown> = {};
  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.name !== undefined && input.name !== existing.name) {
    changes.name = { from: existing.name, to: input.name };
    sets.push('name = ?');
    params.push(input.name);
  }
  if (input.email !== undefined && input.email !== existing.email.toLowerCase()) {
    if (existing.role !== 'platform') {
      return c.json({ error: 'email_locked' }, 403);
    }
    const dup = await c.env.DB.prepare(
      'SELECT id FROM users WHERE lower(email) = lower(?) AND id != ?',
    )
      .bind(input.email, existing.id)
      .first<{ id: string }>();
    if (dup) return c.json({ error: 'email_taken' }, 409);
    changes.email = { from: existing.email, to: input.email };
    sets.push('email = ?');
    params.push(input.email);
  }
  let passwordChanged = false;
  if (input.new_password !== undefined) {
    passwordChanged = true;
    changes.password = { changed: true };
    sets.push('password_hash = ?');
    params.push(await hashPassword(input.new_password));
  }

  if (sets.length > 0) {
    await c.env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...params, existing.id)
      .run();
  }

  if (passwordChanged) {
    try {
      const version = await bumpSessionVersion(c.env, existing.id);
      await updateSessionVersion(c.env, c.get('sessionToken'), version);
    } catch (err) {
      console.error('[auth] session version bump failed:', err instanceof Error ? err.message : String(err));
    }
  }

  await writeAudit(c.env, {
    tenantId: existing.tenant_id,
    userId: existing.id,
    action: 'user.account_update',
    target: `user:${existing.id}`,
    detail: { changes },
  });

  const updated = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(existing.id)
    .first<User>();
  const body: AccountUpdateResponse = {
    user: {
      id: updated!.id,
      email: updated!.email,
      name: updated!.name,
      role: updated!.role,
      tenant_id: updated!.tenant_id,
      staff_id: updated!.staff_id,
    },
  };
  return c.json(body);
});
