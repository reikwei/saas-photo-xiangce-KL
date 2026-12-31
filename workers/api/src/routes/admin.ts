import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  ADMIN_AUDIT_PAGE_SIZE,
  ADMIN_PAGE_SIZE,
  INVOICE_STATUSES,
  LEAD_STATUSES,
  TENANT_STATUSES,
  adminPlanUpdateSchema,
  adminSystemConfigUpdateSchema,
  adminTenantUpdateSchema,
  domainSchema,
  extendTrialSchema,
  invoiceMarkPaidSchema,
  leadUpdateSchema,
  parseDbTime,
  ulid,
  type AdminAuditItem,
  type AdminAuditListResponse,
  type AdminDomainBindResponse,
  type AdminDomainRemoveResponse,
  type AdminDomainStatusResponse,
  type AdminInvoiceListItem,
  type AdminInvoiceListResponse,
  type AdminInvoiceMarkPaidResponse,
  type AdminInvoiceVoidResponse,
  type AdminLeadListResponse,
  type AdminNewLeadsCountResponse,
  type AdminPlanListResponse,
  type AdminStatsResponse,
  type AdminSystemConfigResponse,
  type AdminTenantDetailResponse,
  type AdminTenantListItem,
  type AdminTenantListResponse,
  type AdminTelegramResponse,
  type AdminUnpaidCountResponse,
  type AppTeamUser,
  type ImpersonateResponse,
  type Invoice,
  type Lead,
  type Plan,
  type ProvisionRouteResponse,
  type TelegramActionResponse,
  type TelegramBinding,
  type TelegramSetupResponse,
  type TelegramTestResponse,
  type TelegramWebhookInfo,
  type Tenant,
  type User,
} from '@kl-album/shared';
import type { AppEnv } from '../env';
import { writeAudit } from '../lib/audit';
import { appBaseUrl, provisionTenantRoute } from '../lib/cf';
import {
  ADMIN_DOMAIN_GUIDANCE,
  bindTenantDomain,
  isDomainTaken,
  isValidCustomDomain,
  refreshTenantDomainStatus,
  removeTenantDomain,
} from '../lib/domain';
import { loadPlan } from '../lib/plans';
import { hashPassword } from '../lib/password';
import { loadShop, toAdminShop } from '../lib/shop';
import {
  BASIC_AUTH_ENABLED_KEY,
  BASIC_AUTH_PASSWORD_HASH_KEY,
  BASIC_AUTH_USERNAME_KEY,
  TGALL_ENABLED_KEY,
  TGALL_PASSWORD_KEY,
  TG_CHANNEL_ID_KEY,
  ensureTelegramSubscribeCode,
  loadBasicAuthSettings,
  loadTgallSettings,
  savePlatformSetting,
  toBasicAuthStatus,
} from '../lib/systemConfig';
import { addMonthsClamped, addYearsClamped } from '../lib/time';
import {
  callTelegramApi,
  deleteBinding,
  listPlatformBindings,
  notifyTelegram,
  telegramConfigured,
} from '../lib/telegram';
import {
  buildSessionCookie,
  buildStaffMarkerCookie,
  createSession,
  isSecureRequest,
} from '../lib/session';
import { parseJson } from '../lib/validate';
import { authMiddleware } from '../middleware/auth';
import { requireRole } from '../middleware/role';

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.use('*', authMiddleware, requireRole('platform'));

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;

function parsePage(raw: string | undefined): number {
  const n = Number.parseInt(raw ?? '1', 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function normalizeIsoDate(value: string): string | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts).toISOString();
}

function invalid(c: Context<AppEnv>, issues: Array<{ path: string; message: string }>) {
  return c.json({ error: 'invalid_request', issues }, 400);
}

async function loadTenant(env: AppEnv['Bindings'], id: string): Promise<Tenant | null> {
  return env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(id).first<Tenant>();
}

const AUDIT_SELECT = `SELECT a.id, a.tenant_id, t.name AS tenant_name, a.user_id, u.email AS user_email,
  a.action, a.target, a.detail, a.created_at
  FROM audit_logs a
  LEFT JOIN tenants t ON t.id = a.tenant_id
  LEFT JOIN users u ON u.id = a.user_id`;

adminRoutes.get('/stats', async (c) => {
  const tenants = await c.env.DB.prepare('SELECT * FROM tenants').all<Tenant>();
  const rows = tenants.results ?? [];
  const now = Date.now();
  const cutoff = now + 30 * 24 * 60 * 60 * 1000;
  let trial = 0;
  let active = 0;
  let suspended = 0;
  let cancelled = 0;
  let expiring30d = 0;
  for (const t of rows) {
    if (t.status === 'trial') trial++;
    else if (t.status === 'active') active++;
    else if (t.status === 'suspended') suspended++;
    else if (t.status === 'cancelled') cancelled++;
    if (t.status === 'trial' || t.status === 'active') {
      const raw = t.status === 'trial' ? (t.trial_ends_at ?? t.period_ends_at) : t.period_ends_at;
      const expiry = parseDbTime(raw ?? null);
      if (Number.isFinite(expiry) && expiry <= cutoff) expiring30d++;
    }
  }

  const mrrRow = await c.env.DB.prepare(
    `SELECT COALESCE(SUM(p.price_month), 0) AS mrr
     FROM tenants t JOIN plans p ON p.id = t.plan
     WHERE t.status = 'active'`,
  ).first<{ mrr: number }>();
  const leadsRow = await c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM leads WHERE status = 'new'")
    .first<{ cnt: number }>();
  const recent = await c.env.DB.prepare(
    'SELECT id, slug, name, created_at FROM tenants ORDER BY created_at DESC, id DESC LIMIT 5',
  ).all<{ id: string; slug: string; name: string; created_at: string }>();

  const body: AdminStatsResponse = {
    tenants_total: rows.length,
    trial,
    active,
    suspended,
    cancelled,
    expiring_30d: expiring30d,
    mrr: Number(mrrRow?.mrr ?? 0),
    leads_new: Number(leadsRow?.cnt ?? 0),
    recent_signups: recent.results ?? [],
  };
  return c.json(body);
});

adminRoutes.get('/tenants', async (c) => {
  const search = (c.req.query('search') ?? '').trim();
  const status = (c.req.query('status') ?? '').trim();
  const plan = (c.req.query('plan') ?? '').trim();
  const page = parsePage(c.req.query('page'));

  const where: string[] = [];
  const params: unknown[] = [];
  if (search) {
    const like = `%${escapeLike(search)}%`;
    where.push(
      "(t.slug LIKE ? ESCAPE '\\' OR t.name LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM users u WHERE u.tenant_id = t.id AND u.role = 'owner' AND u.email LIKE ? ESCAPE '\\'))",
    );
    params.push(like, like, like);
  }
  if (status && (TENANT_STATUSES as readonly string[]).includes(status)) {
    where.push('t.status = ?');
    params.push(status);
  }
  if (plan) {
    where.push('t.plan = ?');
    params.push(plan);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const totalRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM tenants t ${whereSql}`)
    .bind(...params)
    .first<{ cnt: number }>();
  const total = Number(totalRow?.cnt ?? 0);

  const offset = (page - 1) * ADMIN_PAGE_SIZE;
  const rows = await c.env.DB.prepare(
    `SELECT t.id, t.slug, t.name, t.plan, t.status, t.trial_ends_at, t.period_ends_at, t.created_at,
       t.route_status, t.route_error,
       (SELECT COUNT(*) FROM staff s WHERE s.tenant_id = t.id AND s.active = 1) AS staff_count,
       (SELECT u.email FROM users u WHERE u.tenant_id = t.id AND u.role = 'owner' ORDER BY u.created_at ASC, u.id ASC LIMIT 1) AS owner_email
     FROM tenants t ${whereSql}
     ORDER BY t.created_at DESC, t.id DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(...params, ADMIN_PAGE_SIZE, offset)
    .all<AdminTenantListItem>();

  const body: AdminTenantListResponse = {
    items: (rows.results ?? []).map((row) => ({
      ...row,
      staff_count: Number(row.staff_count ?? 0),
    })),
    page,
    page_size: ADMIN_PAGE_SIZE,
    total,
  };
  return c.json(body);
});

adminRoutes.get('/tenants/:id', async (c) => {
  const id = c.req.param('id');
  const tenant = await loadTenant(c.env, id);
  if (!tenant) return c.json({ error: 'not_found' }, 404);

  const plan = await loadPlan(c.env, tenant.plan);
  const shop = await loadShop(c.env, tenant);
  const usersRows = await c.env.DB.prepare(
    'SELECT id, email, name, role, active, staff_id, created_at FROM users WHERE tenant_id = ? ORDER BY created_at ASC, email ASC',
  )
    .bind(id)
    .all<AppTeamUser>();
  const users = usersRows.results ?? [];
  const ownerRow = users.find((u) => u.role === 'owner') ?? null;
  const owner = ownerRow ? { id: ownerRow.id, email: ownerRow.email, name: ownerRow.name } : null;

  const staffRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM staff WHERE tenant_id = ? AND active = 1',
  )
    .bind(id)
    .first<{ cnt: number }>();
  const mediaRow = await c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM media WHERE tenant_id = ?')
    .bind(id)
    .first<{ cnt: number }>();
  const zoneRow = await c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM zones WHERE tenant_id = ?')
    .bind(id)
    .first<{ cnt: number }>();

  const invoices = await c.env.DB.prepare(
    'SELECT * FROM invoices WHERE tenant_id = ? ORDER BY created_at DESC, id DESC',
  )
    .bind(id)
    .all<Invoice>();
  const audit = await c.env.DB.prepare(
    `${AUDIT_SELECT} WHERE a.tenant_id = ? ORDER BY a.created_at DESC, a.id DESC LIMIT 20`,
  )
    .bind(id)
    .all<AdminAuditItem>();

  const body: AdminTenantDetailResponse = {
    tenant,
    plan,
    shop: toAdminShop(shop),
    owner,
    users,
    counts: {
      staff: Number(staffRow?.cnt ?? 0),
      media: Number(mediaRow?.cnt ?? 0),
      zones: Number(zoneRow?.cnt ?? 0),
    },
    invoices: invoices.results ?? [],
    audit: audit.results ?? [],
  };
  return c.json(body);
});

adminRoutes.patch('/tenants/:id', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const existing = await loadTenant(c.env, id);
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, adminTenantUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  const issues: Array<{ path: string; message: string }> = [];
  const updates: Record<string, unknown> = {};
  let domainAction: { type: 'bind'; domain: string } | { type: 'remove' } | null = null;

  if (input.plan !== undefined) {
    const planRow = await c.env.DB.prepare('SELECT id FROM plans WHERE id = ?')
      .bind(input.plan)
      .first<{ id: string }>();
    if (!planRow) issues.push({ path: 'plan', message: 'unknown_plan' });
    else updates.plan = input.plan;
  }
  if (input.status !== undefined) updates.status = input.status;
  if (input.name !== undefined) updates.name = input.name;

  for (const key of ['trial_ends_at', 'period_ends_at'] as const) {
    if (input[key] !== undefined) {
      if (input[key] === null) {
        updates[key] = null;
      } else {
        const normalized = normalizeIsoDate(input[key] as string);
        if (!normalized) issues.push({ path: key, message: 'invalid_iso_date' });
        else updates[key] = normalized;
      }
    }
  }

  if (input.custom_domain !== undefined) {
    if (input.custom_domain === null) {
      if (existing.custom_domain !== null) domainAction = { type: 'remove' };
    } else if (!isValidCustomDomain(c.env, input.custom_domain)) {
      issues.push({ path: 'custom_domain', message: 'invalid_domain' });
    } else if (await isDomainTaken(c.env, input.custom_domain, id)) {
      return c.json({ error: 'domain_taken' }, 409);
    } else if (input.custom_domain !== existing.custom_domain) {
      domainAction = { type: 'bind', domain: input.custom_domain };
    }
  }

  if (issues.length > 0) return invalid(c, issues);

  const changes: Record<string, { from: unknown; to: unknown }> = {};
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, value] of Object.entries(updates)) {
    const prev = (existing as unknown as Record<string, unknown>)[key] ?? null;
    if (prev !== value) {
      changes[key] = { from: prev, to: value };
      sets.push(`${key} = ?`);
      params.push(value);
    }
  }
  if (sets.length > 0) {
    await c.env.DB.prepare(`UPDATE tenants SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...params, id)
      .run();
  }
  // 自定义域名统一走 Cloudflare for SaaS 流程（绑定/刷新/删除），不再仅改数据库
  if (domainAction) {
    if (domainAction.type === 'remove') {
      await removeTenantDomain(c.env, existing, admin.id);
      changes.custom_domain = { from: existing.custom_domain, to: null };
    } else {
      await bindTenantDomain(c.env, existing, domainAction.domain, {
        userId: admin.id,
        guidance: ADMIN_DOMAIN_GUIDANCE,
      });
      changes.custom_domain = { from: existing.custom_domain, to: domainAction.domain };
    }
  }

  await writeAudit(c.env, {
    tenantId: id,
    userId: admin.id,
    action: 'tenant.update',
    target: `tenant:${id}`,
    detail: { changes },
  });

  const tenant = await loadTenant(c.env, id);
  return c.json({ tenant });
});

adminRoutes.post('/tenants/:id/suspend', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const existing = await loadTenant(c.env, id);
  if (!existing) return c.json({ error: 'not_found' }, 404);

  await c.env.DB.prepare("UPDATE tenants SET status = 'suspended' WHERE id = ?").bind(id).run();
  await writeAudit(c.env, {
    tenantId: id,
    userId: admin.id,
    action: 'tenant.suspend',
    target: `tenant:${id}`,
    detail: { changes: { status: { from: existing.status, to: 'suspended' } } },
  });
  const tenant = await loadTenant(c.env, id);
  return c.json({ tenant });
});

adminRoutes.post('/tenants/:id/resume', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const existing = await loadTenant(c.env, id);
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const now = Date.now();
  const currentEnd = existing.period_ends_at ? parseDbTime(existing.period_ends_at) : NaN;
  let periodEndsAt = existing.period_ends_at;
  let periodChanged = false;
  if (!existing.period_ends_at || !Number.isFinite(currentEnd) || currentEnd <= now) {
    periodEndsAt = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
    periodChanged = true;
  }

  await c.env.DB.prepare("UPDATE tenants SET status = 'active', period_ends_at = ? WHERE id = ?")
    .bind(periodEndsAt, id)
    .run();
  const changes: Record<string, { from: unknown; to: unknown }> = {
    status: { from: existing.status, to: 'active' },
  };
  if (periodChanged) {
    changes.period_ends_at = { from: existing.period_ends_at, to: periodEndsAt };
  }
  await writeAudit(c.env, {
    tenantId: id,
    userId: admin.id,
    action: 'tenant.resume',
    target: `tenant:${id}`,
    detail: { changes },
  });
  const tenant = await loadTenant(c.env, id);
  return c.json({ tenant });
});

adminRoutes.post('/tenants/:id/extend-trial', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const existing = await loadTenant(c.env, id);
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, extendTrialSchema);
  if (!parsed.ok) return parsed.response;
  const { days } = parsed.data;

  const now = Date.now();
  const currentTrial = existing.trial_ends_at ? parseDbTime(existing.trial_ends_at) : NaN;
  const base = Number.isFinite(currentTrial) ? Math.max(now, currentTrial) : now;
  const trialEndsAt = new Date(base + days * 24 * 60 * 60 * 1000).toISOString();
  const newStatus =
    existing.status === 'suspended' && !existing.period_ends_at ? 'trial' : existing.status;

  await c.env.DB.prepare('UPDATE tenants SET trial_ends_at = ?, status = ? WHERE id = ?')
    .bind(trialEndsAt, newStatus, id)
    .run();
  const changes: Record<string, { from: unknown; to: unknown }> = {
    trial_ends_at: { from: existing.trial_ends_at, to: trialEndsAt },
  };
  if (newStatus !== existing.status) {
    changes.status = { from: existing.status, to: newStatus };
  }
  await writeAudit(c.env, {
    tenantId: id,
    userId: admin.id,
    action: 'tenant.extend_trial',
    target: `tenant:${id}`,
    detail: { days, changes },
  });
  const tenant = await loadTenant(c.env, id);
  return c.json({ tenant });
});

adminRoutes.post('/tenants/:id/impersonate', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const tenant = await loadTenant(c.env, id);
  if (!tenant) return c.json({ error: 'not_found' }, 404);

  const owner = await c.env.DB.prepare(
    "SELECT * FROM users WHERE tenant_id = ? AND role = 'owner' AND active = 1 ORDER BY created_at ASC, id ASC LIMIT 1",
  )
    .bind(id)
    .first<User>();
  if (!owner) return c.json({ error: 'owner_not_found' }, 404);

  const token = await createSession(c.env, {
    userId: owner.id,
    tenantId: tenant.id,
    role: owner.role,
    impersonatedBy: admin.id,
  });
  const secure = isSecureRequest(c.req.url, c.req.header('X-Forwarded-Proto'));
  c.header('Set-Cookie', buildSessionCookie(token, secure));
  c.header(
    'Set-Cookie',
    buildStaffMarkerCookie(c.req.url, secure, c.env.ALBUM_BASE_DOMAIN),
    { append: true },
  );

  await writeAudit(c.env, {
    tenantId: id,
    userId: admin.id,
    action: 'tenant.impersonate',
    target: `user:${owner.id}`,
    detail: { owner_id: owner.id, owner_email: owner.email },
  });

  const body: ImpersonateResponse = { ok: true, redirect: '/app/' };
  return c.json(body);
});

adminRoutes.post('/tenants/:id/provision-route', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const tenant = await loadTenant(c.env, id);
  if (!tenant) return c.json({ error: 'not_found' }, 404);

  const result = await provisionTenantRoute(c.env, tenant);
  await writeAudit(c.env, {
    tenantId: id,
    userId: admin.id,
    action: 'tenant.provision_route',
    target: `tenant:${id}`,
    detail: { route_status: result.route_status, route_error: result.route_error },
  });

  const body: ProvisionRouteResponse = {
    route_status: result.route_status,
    ...(result.route_error ? { route_error: result.route_error } : {}),
  };
  return c.json(body);
});

adminRoutes.post('/tenants/:id/domain', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const existing = await loadTenant(c.env, id);
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, domainSchema);
  if (!parsed.ok) return parsed.response;
  const domain = parsed.data.custom_domain;
  if (!isValidCustomDomain(c.env, domain)) {
    return invalid(c, [{ path: 'custom_domain', message: 'invalid_domain' }]);
  }
  if (await isDomainTaken(c.env, domain, id)) return c.json({ error: 'domain_taken' }, 409);

  const result = await bindTenantDomain(c.env, existing, domain, {
    userId: admin.id,
    guidance: ADMIN_DOMAIN_GUIDANCE,
  });
  if (result.ok) {
    const tenant = await loadTenant(c.env, id);
    const body: AdminDomainBindResponse = {
      ok: true,
      tenant: tenant ?? undefined,
      custom_domain: result.custom_domain,
      custom_hostname_id: result.custom_hostname_id ?? null,
      custom_hostname_status: result.custom_hostname_status,
      ...(result.verification !== undefined ? { verification: result.verification } : {}),
    };
    return c.json(body);
  }
  const body: AdminDomainBindResponse = {
    ok: false,
    manual_required: true,
    error: result.error,
    guidance: result.guidance,
  };
  return c.json(body);
});

adminRoutes.get('/tenants/:id/domain/status', async (c) => {
  const id = c.req.param('id');
  const tenant = await loadTenant(c.env, id);
  if (!tenant) return c.json({ error: 'not_found' }, 404);

  const body: AdminDomainStatusResponse = await refreshTenantDomainStatus(c.env, tenant);
  return c.json(body);
});

adminRoutes.delete('/tenants/:id/domain', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const existing = await loadTenant(c.env, id);
  if (!existing) return c.json({ error: 'not_found' }, 404);

  await removeTenantDomain(c.env, existing, admin.id);
  const tenant = await loadTenant(c.env, id);
  const body: AdminDomainRemoveResponse = { ok: true, tenant: tenant! };
  return c.json(body);
});

adminRoutes.get('/invoices', async (c) => {
  const status = (c.req.query('status') ?? '').trim();
  const tenantId = (c.req.query('tenant_id') ?? '').trim();
  const page = parsePage(c.req.query('page'));
  const where: string[] = [];
  const params: unknown[] = [];
  if (status && (INVOICE_STATUSES as readonly string[]).includes(status)) {
    where.push('i.status = ?');
    params.push(status);
  }
  if (tenantId) {
    where.push('i.tenant_id = ?');
    params.push(tenantId);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM invoices i ${whereSql}`)
    .bind(...params)
    .first<{ cnt: number }>();
  const total = Number(totalRow?.cnt ?? 0);
  const offset = (page - 1) * ADMIN_PAGE_SIZE;
  const rows = await c.env.DB.prepare(
    `SELECT i.id, i.tenant_id, t.name AS tenant_name, t.slug AS tenant_slug, i.plan_id, i.cycle,
       i.amount, i.period_start, i.period_end, i.status, i.method, i.paid_at, i.created_at
     FROM invoices i
     LEFT JOIN tenants t ON t.id = i.tenant_id
     ${whereSql}
     ORDER BY i.created_at DESC, i.id DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(...params, ADMIN_PAGE_SIZE, offset)
    .all<AdminInvoiceListItem>();
  const unpaidRow = await c.env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM invoices WHERE status = 'unpaid'",
  ).first<{ cnt: number }>();
  const body: AdminInvoiceListResponse = {
    items: rows.results ?? [],
    total,
    page,
    page_size: ADMIN_PAGE_SIZE,
    unpaid_count: Number(unpaidRow?.cnt ?? 0),
  };
  return c.json(body);
});

adminRoutes.get('/invoices/unpaid-count', async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM invoices WHERE status = 'unpaid'",
  ).first<{ cnt: number }>();
  const body: AdminUnpaidCountResponse = { unpaid_count: Number(row?.cnt ?? 0) };
  return c.json(body);
});

adminRoutes.post('/invoices/:id/mark-paid', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const invoice = await c.env.DB.prepare('SELECT * FROM invoices WHERE id = ?')
    .bind(id)
    .first<Invoice>();
  if (!invoice) return c.json({ error: 'not_found' }, 404);
  if (invoice.status !== 'unpaid') return c.json({ error: 'invalid_state' }, 409);

  let rawBody: unknown = {};
  const text = await c.req.text();
  if (text.trim()) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return c.json({ error: 'invalid_request' }, 400);
    }
  }
  const parsed = invoiceMarkPaidSchema.safeParse(rawBody);
  if (!parsed.success) {
    return invalid(
      c,
      parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  const method = parsed.data.method ?? 'bank_transfer';

  const tenant = await loadTenant(c.env, invoice.tenant_id);
  if (!tenant) return c.json({ error: 'not_found' }, 404);

  const now = Date.now();
  const currentEnd = tenant.period_ends_at ? parseDbTime(tenant.period_ends_at) : NaN;
  const base = Number.isFinite(currentEnd) && currentEnd > now ? currentEnd : now;
  const startDate = new Date(base);
  const cycle = invoice.cycle === 'year' ? 'year' : 'month';
  const endDate = cycle === 'year' ? addYearsClamped(startDate, 1) : addMonthsClamped(startDate, 1);
  const periodStart = startDate.toISOString();
  const periodEnd = endDate.toISOString();
  const paidAt = new Date(now).toISOString();

  // 发票置为已支付与租户续期同一事务提交，避免并发重复 mark-paid 导致重复顺延
  const results = await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE invoices SET status = 'paid', paid_at = ?, method = ?, period_start = ?, period_end = ? WHERE id = ? AND status = 'unpaid'",
    ).bind(paidAt, method, periodStart, periodEnd, id),
    c.env.DB.prepare(
      `UPDATE tenants SET period_ends_at = ?, status = 'active'
       WHERE id = ?
         AND EXISTS (
           SELECT 1 FROM invoices
           WHERE id = ? AND status = 'paid' AND paid_at = ? AND method = ? AND period_end = ?
         )`,
    ).bind(periodEnd, tenant.id, id, paidAt, method, periodEnd),
  ]);
  if ((results[0]?.meta?.changes ?? 0) === 0) return c.json({ error: 'invalid_state' }, 409);

  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: admin.id,
    action: 'invoice.mark_paid',
    target: `invoice:${id}`,
    detail: { invoice_id: id, method, period_start: periodStart, period_end: periodEnd },
  });

  const newInvoice = await c.env.DB.prepare('SELECT * FROM invoices WHERE id = ?')
    .bind(id)
    .first<Invoice>();
  const newTenant = await loadTenant(c.env, tenant.id);
  const body: AdminInvoiceMarkPaidResponse = { invoice: newInvoice!, tenant: newTenant! };
  return c.json(body);
});

adminRoutes.post('/invoices/:id/void', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const invoice = await c.env.DB.prepare('SELECT * FROM invoices WHERE id = ?')
    .bind(id)
    .first<Invoice>();
  if (!invoice) return c.json({ error: 'not_found' }, 404);
  if (invoice.status !== 'unpaid') return c.json({ error: 'invalid_state' }, 409);

  const updated = await c.env.DB.prepare(
    "UPDATE invoices SET status = 'void' WHERE id = ? AND status = 'unpaid'",
  )
    .bind(id)
    .run();
  if ((updated.meta?.changes ?? 0) === 0) return c.json({ error: 'invalid_state' }, 409);

  await writeAudit(c.env, {
    tenantId: invoice.tenant_id,
    userId: admin.id,
    action: 'invoice.void',
    target: `invoice:${id}`,
    detail: { invoice_id: id },
  });
  const newInvoice = await c.env.DB.prepare('SELECT * FROM invoices WHERE id = ?')
    .bind(id)
    .first<Invoice>();
  const body: AdminInvoiceVoidResponse = { invoice: newInvoice! };
  return c.json(body);
});

adminRoutes.get('/plans', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM plans ORDER BY price_month ASC, id ASC').all<Plan>();
  const body: AdminPlanListResponse = { items: rows.results ?? [] };
  return c.json(body);
});

adminRoutes.patch('/plans/:id', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM plans WHERE id = ?').bind(id).first<Plan>();
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, adminPlanUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  const changes: Record<string, { from: unknown; to: unknown }> = {};
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    const prev = (existing as unknown as Record<string, unknown>)[key];
    if (prev !== value) {
      changes[key] = { from: prev, to: value };
      sets.push(`${key} = ?`);
      params.push(value);
    }
  }
  if (sets.length > 0) {
    await c.env.DB.prepare(`UPDATE plans SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...params, id)
      .run();
  }
  await writeAudit(c.env, {
    tenantId: null,
    userId: admin.id,
    action: 'plan.update',
    target: `plan:${id}`,
    detail: { changes },
  });
  const plan = await c.env.DB.prepare('SELECT * FROM plans WHERE id = ?').bind(id).first<Plan>();
  return c.json({ plan });
});

adminRoutes.get('/leads', async (c) => {
  const status = (c.req.query('status') ?? '').trim();
  const page = parsePage(c.req.query('page'));
  const where: string[] = [];
  const params: unknown[] = [];
  if (status && (LEAD_STATUSES as readonly string[]).includes(status)) {
    where.push('status = ?');
    params.push(status);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM leads ${whereSql}`)
    .bind(...params)
    .first<{ cnt: number }>();
  const total = Number(totalRow?.cnt ?? 0);
  const offset = (page - 1) * ADMIN_PAGE_SIZE;
  const rows = await c.env.DB.prepare(
    `SELECT * FROM leads ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, ADMIN_PAGE_SIZE, offset)
    .all<Lead>();
  const newRow = await c.env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM leads WHERE status = 'new'",
  ).first<{ cnt: number }>();
  const body: AdminLeadListResponse = {
    items: rows.results ?? [],
    total,
    page,
    page_size: ADMIN_PAGE_SIZE,
    new_count: Number(newRow?.cnt ?? 0),
  };
  return c.json(body);
});

adminRoutes.get('/leads/new-count', async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM leads WHERE status = 'new'",
  ).first<{ cnt: number }>();
  const body: AdminNewLeadsCountResponse = { new_count: Number(row?.cnt ?? 0) };
  return c.json(body);
});

adminRoutes.patch('/leads/:id', async (c) => {
  const admin = c.get('user');
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM leads WHERE id = ?').bind(id).first<Lead>();
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, leadUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const { status } = parsed.data;

  await c.env.DB.prepare('UPDATE leads SET status = ? WHERE id = ?').bind(status, id).run();
  await writeAudit(c.env, {
    tenantId: null,
    userId: admin.id,
    action: 'lead.update',
    target: `lead:${id}`,
    detail: { changes: { status: { from: existing.status, to: status } } },
  });
  const lead = await c.env.DB.prepare('SELECT * FROM leads WHERE id = ?').bind(id).first<Lead>();
  return c.json({ lead });
});

adminRoutes.get('/telegram', async (c) => {
  const configured = telegramConfigured(c.env);
  let webhook: TelegramWebhookInfo | null = null;
  if (configured) {
    const info = await callTelegramApi(c.env, 'getWebhookInfo', {});
    if (info.ok) {
      const r = (info.result && typeof info.result === 'object' ? info.result : {}) as {
        url?: string;
        pending_update_count?: number;
        last_error_message?: string;
      };
      webhook = {
        url: typeof r.url === 'string' ? r.url : '',
        pending_update_count: Number(r.pending_update_count ?? 0),
        ...(r.last_error_message ? { last_error_message: r.last_error_message } : {}),
      };
    } else {
      webhook = {
        url: '',
        pending_update_count: 0,
        last_error_message: info.description || 'getWebhookInfo_failed',
      };
    }
  }
  const pageSize = 20;
  const rawPage = Number(c.req.query('page') ?? '1');
  let chats: TelegramBinding[] = [];
  let total = 0;
  let page = 1;
  let totalPages = 1;
  try {
    const rows = await listPlatformBindings(c.env);
    total = rows.length;
    totalPages = Math.max(1, Math.ceil(total / pageSize));
    page = Math.min(Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1), totalPages);
    const start = (page - 1) * pageSize;
    chats = rows.slice(start, start + pageSize).map((row) => ({
      chat_id: row.chat_id,
      username: row.username,
      first_name: row.first_name,
      status: row.status,
      fail_count: Number(row.fail_count ?? 0),
      last_error: row.last_error,
      created_at: row.created_at,
      last_ok_at: row.last_ok_at,
      unbound_at: row.unbound_at,
    }));
  } catch (err) {
    console.error('[telegram] load chats failed:', err instanceof Error ? err.message : String(err));
  }
  let subscribeCode = '';
  try {
    subscribeCode = await ensureTelegramSubscribeCode(c.env);
  } catch (err) {
    console.error('[telegram] subscribe code load failed:', err instanceof Error ? err.message : String(err));
  }
  const body: AdminTelegramResponse = {
    configured,
    webhook,
    chats,
    page,
    page_size: pageSize,
    total,
    total_pages: totalPages,
    subscribe_code: subscribeCode,
  };
  return c.json(body);
});

adminRoutes.post('/telegram/setup', async (c) => {
  const admin = c.get('user');
  if (!telegramConfigured(c.env)) return c.json({ error: 'telegram_not_configured' }, 400);
  const url = `${appBaseUrl(c.env)}/api/telegram/webhook`;
  const secret = (c.env.TELEGRAM_WEBHOOK_SECRET ?? '').trim();
  const payload: Record<string, unknown> = { url, allowed_updates: ['message'] };
  if (secret) payload.secret_token = secret;
  const res = await callTelegramApi(c.env, 'setWebhook', payload);
  const description = res.description || (res.ok ? 'Webhook was set' : 'setWebhook failed');
  await writeAudit(c.env, {
    tenantId: null,
    userId: admin.id,
    action: 'telegram.setup',
    target: 'telegram:webhook',
    detail: { url, ok: res.ok, description },
  });
  const body: TelegramSetupResponse = { ok: res.ok, url, description };
  return c.json(body);
});

adminRoutes.post('/telegram/test', async (c) => {
  const admin = c.get('user');
  const sent = await notifyTelegram(c.env, '🔔 相册通知机器人测试消息');
  await writeAudit(c.env, {
    tenantId: null,
    userId: admin.id,
    action: 'telegram.test',
    target: 'telegram:test',
    detail: { sent },
  });
  const body: TelegramTestResponse = { sent };
  return c.json(body);
});

adminRoutes.post('/telegram/channel/test', async (c) => {
  const admin = c.get('user');
  const settings = await loadTgallSettings(c.env);
  const channelId = settings.channelId;
  if (!channelId) return c.json({ error: 'channel_not_configured' }, 400);
  const res = await callTelegramApi(c.env, 'sendMessage', {
    chat_id: channelId,
    text: '🔔 樱花相册频道测试消息：频道已连通，后续会在这里推送各店今日在岗。',
  });
  const description = res.description || (res.ok ? 'Message sent' : 'sendMessage failed');
  await writeAudit(c.env, {
    tenantId: null,
    userId: admin.id,
    action: 'telegram.channel_test',
    target: 'telegram:channel',
    detail: { channel_id: channelId, ok: res.ok, description },
  });
  const body: TelegramActionResponse = { ok: res.ok, description };
  return c.json(body);
});

adminRoutes.post('/telegram/menu', async (c) => {
  const admin = c.get('user');
  const res = await callTelegramApi(c.env, 'setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: '今日在岗',
      web_app: { url: 'https://photo.welotg.com/tgall' },
    },
  });
  const description = res.description || (res.ok ? 'Menu button set' : 'setChatMenuButton failed');
  await writeAudit(c.env, {
    tenantId: null,
    userId: admin.id,
    action: 'telegram.menu',
    target: 'telegram:menu',
    detail: { ok: res.ok, description },
  });
  const body: TelegramActionResponse = { ok: res.ok, description };
  return c.json(body);
});

adminRoutes.delete('/telegram/chats/:chatId', async (c) => {
  const admin = c.get('user');
  const chatId = c.req.param('chatId');
  const existing = await c.env.DB.prepare(
    "SELECT chat_id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?",
  )
    .bind(chatId)
    .first<{ chat_id: string }>();
  if (!existing) return c.json({ error: 'not_found' }, 404);
  await deleteBinding(c.env, '', chatId);
  await writeAudit(c.env, {
    tenantId: null,
    userId: admin.id,
    action: 'telegram.chat_delete',
    target: `telegram_chat:${chatId}`,
    detail: { chat_id: chatId },
  });
  return c.json({ ok: true });
});

adminRoutes.get('/audit', async (c) => {
  const tenantId = (c.req.query('tenant_id') ?? '').trim();
  const action = (c.req.query('action') ?? '').trim();
  const page = parsePage(c.req.query('page'));
  const where: string[] = [];
  const params: unknown[] = [];
  if (tenantId) {
    where.push('a.tenant_id = ?');
    params.push(tenantId);
  }
  if (action) {
    where.push('a.action = ?');
    params.push(action);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM audit_logs a ${whereSql}`)
    .bind(...params)
    .first<{ cnt: number }>();
  const total = Number(totalRow?.cnt ?? 0);
  const offset = (page - 1) * ADMIN_AUDIT_PAGE_SIZE;
  const rows = await c.env.DB.prepare(
    `${AUDIT_SELECT} ${whereSql} ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, ADMIN_AUDIT_PAGE_SIZE, offset)
    .all<AdminAuditItem>();
  const body: AdminAuditListResponse = {
    items: rows.results ?? [],
    total,
    page,
    page_size: ADMIN_AUDIT_PAGE_SIZE,
  };
  return c.json(body);
});

const BASIC_AUTH_USERNAME_RE = /^[A-Za-z0-9._-]{3,32}$/;
const TG_CHANNEL_ID_RE = /^(?:@[A-Za-z0-9_]{5,32}|-?\d{5,20})$/;

adminRoutes.get('/system-config', async (c) => {
  const settings = await loadBasicAuthSettings(c.env);
  const tgall = await loadTgallSettings(c.env);
  const hostname = new URL(c.req.url).hostname.toLowerCase();
  const body: AdminSystemConfigResponse = {
    basic_auth: toBasicAuthStatus(settings, c.env, hostname),
    tgall: { enabled: tgall.enabled, has_password: Boolean(tgall.hasPassword) },
    telegram_channel: { channel_id: tgall.channelId },
  };
  return c.json(body);
});

adminRoutes.patch('/system-config', async (c) => {
  const admin = c.get('user');
  const parsed = await parseJson(c, adminSystemConfigUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  const issues: Array<{ path: string; message: string }> = [];
  const usernameInput = input.username !== undefined ? input.username.trim() : '';
  const passwordInput = input.password ?? '';
  if (usernameInput && !BASIC_AUTH_USERNAME_RE.test(usernameInput)) {
    issues.push({ path: 'username', message: 'invalid_username' });
  }
  if (passwordInput && (passwordInput.length < 3 || passwordInput.length > 64)) {
    issues.push({ path: 'password', message: 'invalid_password' });
  }
  const tgallPasswordInput = input.tgall_password !== undefined ? input.tgall_password.trim() : '';
  if (input.tgall_password !== undefined && !/^\d{4}$/.test(tgallPasswordInput)) {
    issues.push({ path: 'tgall_password', message: 'invalid_tgall_password' });
  }
  const tgChannelInput = input.tg_channel_id !== undefined ? input.tg_channel_id.trim() : '';
  if (input.tg_channel_id !== undefined && tgChannelInput && !TG_CHANNEL_ID_RE.test(tgChannelInput)) {
    issues.push({ path: 'tg_channel_id', message: 'invalid_tg_channel_id' });
  }
  if (issues.length > 0) return invalid(c, issues);

  const existing = await loadBasicAuthSettings(c.env);
  const nextUsername = usernameInput || existing.username;
  const nextPasswordHash = passwordInput ? await hashPassword(passwordInput) : existing.passwordHash;
  const nextEnabled = input.enabled !== undefined ? input.enabled : existing.enabled;

  if (nextEnabled) {
    if (!nextPasswordHash) return c.json({ error: 'password_required' }, 400);
    if (!nextUsername) return c.json({ error: 'username_required' }, 400);
  }

  const changed: string[] = [];
  if (input.enabled !== undefined && input.enabled !== existing.enabled) changed.push('enabled');
  if (usernameInput && usernameInput !== existing.username) changed.push('username');
  if (passwordInput) changed.push('password');

  if (changed.includes('enabled')) {
    await savePlatformSetting(c.env, BASIC_AUTH_ENABLED_KEY, nextEnabled ? '1' : '0');
  }
  if (changed.includes('username')) {
    await savePlatformSetting(c.env, BASIC_AUTH_USERNAME_KEY, nextUsername);
  }
  if (changed.includes('password')) {
    await savePlatformSetting(c.env, BASIC_AUTH_PASSWORD_HASH_KEY, nextPasswordHash);
  }

  const tgallExisting = await loadTgallSettings(c.env);
  const tgallChanged: string[] = [];
  if (input.tgall_enabled !== undefined && input.tgall_enabled !== tgallExisting.enabled) {
    await savePlatformSetting(c.env, TGALL_ENABLED_KEY, input.tgall_enabled ? '1' : '0');
    tgallChanged.push('tgall_enabled');
  }
  if (input.tgall_password !== undefined && tgallPasswordInput !== tgallExisting.password) {
    await savePlatformSetting(c.env, TGALL_PASSWORD_KEY, tgallPasswordInput);
    tgallChanged.push('tgall_password');
  }
  if (input.tg_channel_id !== undefined && tgChannelInput !== tgallExisting.channelId) {
    await savePlatformSetting(c.env, TG_CHANNEL_ID_KEY, tgChannelInput);
    tgallChanged.push('tg_channel_id');
  }

  const basicProvided =
    input.enabled !== undefined || input.username !== undefined || input.password !== undefined;
  const tgallProvided =
    input.tgall_enabled !== undefined ||
    input.tgall_password !== undefined ||
    input.tg_channel_id !== undefined;
  if (basicProvided || !tgallProvided) {
    await writeAudit(c.env, {
      tenantId: null,
      userId: admin.id,
      action: 'system_config.update',
      target: 'system_config:basic_auth',
      detail: { changed },
    });
  }
  if (tgallProvided) {
    await writeAudit(c.env, {
      tenantId: null,
      userId: admin.id,
      action: 'system_config.update',
      target: 'system_config:tgall',
      detail: { changed: tgallChanged },
    });
  }

  const hostname = new URL(c.req.url).hostname.toLowerCase();
  const tgallNext = await loadTgallSettings(c.env);
  const body: AdminSystemConfigResponse = {
    basic_auth: toBasicAuthStatus(
      { username: nextUsername, passwordHash: nextPasswordHash, enabled: nextEnabled },
      c.env,
      hostname,
    ),
    tgall: { enabled: tgallNext.enabled, has_password: Boolean(tgallNext.hasPassword) },
    telegram_channel: { channel_id: tgallNext.channelId },
  };
  return c.json(body);
});
