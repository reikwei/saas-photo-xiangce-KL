import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  PAGE_SIZE,
  STATUS_CACHE_SECONDS,
  effectiveEndTime,
  effectiveStatus,
  isTenantSuspended,
  reportSchema,
  trackSchema,
  ulid,
  visitSchema,
  type Media,
  type MediaItem,
  type PublicShopResponse,
  type PublicStaffItem,
  type PublicStaffListResponse,
  type PublicStatusItem,
  type PublicStatusResponse,
  type PublicTgallResponse,
  type PublicTgallShop,
  type ShopSettings,
  type Staff,
  type Tenant,
  type Zone,
} from '@kl-album/shared';
import type { AppEnv } from '../env';
import { findTenantBySlug } from '../lib/tenant';
import { runInBackground } from '../lib/http';
import { albumUrl } from '../lib/cf';
import { mediaUrl } from '../lib/media';
import { loadPlan } from '../lib/plans';
import { loadTgallSettings } from '../lib/systemConfig';
import { notifyTelegram, notifyTenant } from '../lib/telegram';
import { getSession, getSessionToken, parseCookies } from '../lib/session';
import { parseJson } from '../lib/validate';
import { recordVisit } from '../lib/visits';
import { clientIp, consumeRateLimit } from '../middleware/rateLimit';

export const publicRoutes = new Hono<AppEnv>();

const PUBLIC_READ_RATE_LIMIT = 1200;
const PUBLIC_READ_RATE_WINDOW_SECONDS = 60;

async function limitPublicRead(c: Context<AppEnv>): Promise<Response | null> {
  const rl = await consumeRateLimit(
    c.env.KV,
    `rl:pub-read:${clientIp(c)}`,
    PUBLIC_READ_RATE_LIMIT,
    PUBLIC_READ_RATE_WINDOW_SECONDS,
  );
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);
  return null;
}

async function loadPublicTenant(
  c: Context<AppEnv>,
): Promise<{ tenant: Tenant } | { error: Response }> {
  const slug = c.req.param('slug') ?? '';
  const tenant = await findTenantBySlug(c.env, slug);
  if (!tenant) return { error: c.json({ error: 'not_found' }, 404) };
  if (isTenantSuspended(tenant)) return { error: c.json({ error: 'suspended' }, 403) };
  return { tenant };
}

// ---------------------------------------------------------------- 相册访问密码门
const GATE_COOKIE_TTL_SECONDS = 12 * 3600;
const GATE_FAIL_LIMIT = 3;
const GATE_LOCK_SECONDS = 600;
const GATE_DEFAULT_PASSWORD = '1234';

function gateCookieName(slug: string): string {
  return `kl_gate_${slug.replace(/[^a-z0-9_-]/gi, '').toLowerCase()}`;
}

function readCookie(c: Context<AppEnv>, name: string): string | null {
  const header = c.req.header('Cookie') ?? '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

async function isGateUnlocked(c: Context<AppEnv>, slug: string): Promise<boolean> {
  const token = readCookie(c, gateCookieName(slug));
  if (!token) return false;
  try {
    const hit = await c.env.KV.get(`gate:${slug}:${token}`);
    return hit === '1';
  } catch {
    return false;
  }
}

async function requireGate(c: Context<AppEnv>, slug: string): Promise<Response | null> {
  if (await isGateUnlocked(c, slug)) return null;
  return c.json({ error: 'locked' }, 401);
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const left = enc.encode(a);
  const right = enc.encode(b);
  let diff = left.length ^ right.length;
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

async function loadGatePassword(c: Context<AppEnv>, tenantId: string): Promise<string> {
  const row = await c.env.DB.prepare('SELECT gate_password FROM shop_settings WHERE tenant_id = ?')
    .bind(tenantId)
    .first<{ gate_password: string | null }>();
  const value = (row?.gate_password ?? '').trim();
  return /^\d{4}$/.test(value) ? value : GATE_DEFAULT_PASSWORD;
}

async function gateLockRemaining(c: Context<AppEnv>, slug: string, ip: string): Promise<number> {
  try {
    const raw = await c.env.KV.get(`gatelock:${slug}:${ip}`);
    if (!raw) return 0;
    const left = Math.ceil((Number(raw) - Date.now()) / 1000);
    if (left > 0) return left;
    await c.env.KV.delete(`gatelock:${slug}:${ip}`);
    return 0;
  } catch {
    return 0;
  }
}

function getDefaultCache(): Cache | null {
  try {
    if (typeof caches !== 'undefined' && caches.default) return caches.default;
  } catch {
    // Cache API unavailable (e.g. some local runtimes)
  }
  return null;
}

publicRoutes.get('/resolve', async (c) => {
  const limited = await limitPublicRead(c);
  if (limited) return limited;
  const raw = (c.req.query('host') ?? '').trim().toLowerCase();
  const host = raw.replace(/:\d+$/, '').replace(/\.+$/, '');
  if (!host) return c.json({ error: 'not_found' }, 404);
  const row = await c.env.DB.prepare(
    'SELECT slug FROM tenants WHERE lower(custom_domain) = ? LIMIT 1',
  )
    .bind(host)
    .first<{ slug: string }>();
  if (!row) return c.json({ error: 'not_found' }, 404);
  return c.json({ slug: row.slug });
});

// ---------------------------------------------------------------- 聚合相册 tgall
const TGALL_COOKIE_NAME = 'kl_tgall';
const TGALL_COOKIE_TTL_SECONDS = 12 * 3600;
const TGALL_FAIL_LIMIT = 3;
const TGALL_LOCK_SECONDS = 600;

async function isTgallUnlocked(c: Context<AppEnv>): Promise<boolean> {
  const token = readCookie(c, TGALL_COOKIE_NAME);
  if (!token) return false;
  try {
    const hit = await c.env.KV.get(`tgall:${token}`);
    return hit === '1';
  } catch {
    return false;
  }
}

async function tgallLockRemaining(c: Context<AppEnv>, ip: string): Promise<number> {
  try {
    const raw = await c.env.KV.get(`tgatellock:${ip}`);
    if (!raw) return 0;
    const left = Math.ceil((Number(raw) - Date.now()) / 1000);
    if (left > 0) return left;
    await c.env.KV.delete(`tgatellock:${ip}`);
    return 0;
  } catch {
    return 0;
  }
}

publicRoutes.get('/tgall/gate', async (c) => {
  const limited = await limitPublicRead(c);
  if (limited) return limited;
  const locked = !(await isTgallUnlocked(c));
  const lockSeconds = locked ? await tgallLockRemaining(c, clientIp(c)) : 0;
  return c.json({ locked, lock_seconds: lockSeconds });
});

publicRoutes.post('/tgall/unlock', async (c) => {
  const ip = clientIp(c);
  const lockKey = `tgatellock:${ip}`;
  const failKey = `tgallfail:${ip}`;

  const remaining = await tgallLockRemaining(c, ip);
  if (remaining > 0) {
    return c.json({ ok: false, locked: true, retry_after: remaining, error: '请稍后再试' }, 403);
  }

  let body: { password?: unknown } | null = null;
  try {
    body = (await c.req.json()) as { password?: unknown };
  } catch {
    body = null;
  }
  const given = typeof body?.password === 'string' ? body.password.trim() : '';
  if (!/^\d{4}$/.test(given)) {
    return c.json({ ok: false, error: '密码错误' }, 403);
  }

  const settings = await loadTgallSettings(c.env);
  if (!timingSafeEqual(settings.password, given)) {
    let fails = 0;
    try {
      fails = Number((await c.env.KV.get(failKey)) ?? '0') || 0;
    } catch {
      fails = 0;
    }
    fails += 1;
    if (fails >= TGALL_FAIL_LIMIT) {
      try {
        await c.env.KV.put(lockKey, String(Date.now() + TGALL_LOCK_SECONDS * 1000), {
          expirationTtl: TGALL_LOCK_SECONDS,
        });
        await c.env.KV.delete(failKey);
      } catch {
        // ignore KV errors
      }
      return c.json(
        { ok: false, locked: true, retry_after: TGALL_LOCK_SECONDS, error: '密码错误次数过多，请稍后再试' },
        403,
      );
    }
    try {
      await c.env.KV.put(failKey, String(fails), { expirationTtl: TGALL_LOCK_SECONDS });
    } catch {
      // ignore KV errors
    }
    return c.json({ ok: false, error: '密码错误' }, 403);
  }

  try {
    await c.env.KV.delete(failKey);
  } catch {
    // ignore KV errors
  }
  const token = crypto.randomUUID().replace(/-/g, '');
  try {
    await c.env.KV.put(`tgall:${token}`, '1', { expirationTtl: TGALL_COOKIE_TTL_SECONDS });
  } catch {
    return c.json({ ok: false, error: 'unlock_failed' }, 500);
  }
  const secure = new URL(c.req.url).protocol === 'https:' ? '; Secure' : '';
  c.header(
    'Set-Cookie',
    `${TGALL_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TGALL_COOKIE_TTL_SECONDS}${secure}`,
  );
  return c.json({ ok: true });
});

publicRoutes.get('/tgall', async (c) => {
  const limited = await limitPublicRead(c);
  if (limited) return limited;
  if (!(await isTgallUnlocked(c))) return c.json({ error: 'locked' }, 401);
  const settings = await loadTgallSettings(c.env);
  if (!settings.enabled) return c.json({ error: 'disabled' }, 403);

  const shopRows = await c.env.DB.prepare(
    `SELECT t.id AS tenant_id, t.slug AS slug, t.name AS tenant_name, t.status AS status,
       t.trial_ends_at AS trial_ends_at, t.period_ends_at AS period_ends_at,
       s.shop_name AS shop_name, s.area AS area
     FROM tenants t
     JOIN shop_settings s ON s.tenant_id = t.id
     WHERE t.status IN ('active', 'trial') AND s.listed = 1`,
  ).all<{
    tenant_id: string;
    slug: string;
    tenant_name: string;
    status: string;
    trial_ends_at: string | null;
    period_ends_at: string | null;
    shop_name: string | null;
    area: string | null;
  }>();
  const rows = (shopRows.results ?? []).filter((row) => !isTenantSuspended(row));
  if (rows.length === 0) {
    const empty: PublicTgallResponse = { shops: [], areas: [] };
    return c.json(empty);
  }

  const tenantIds = rows.map((r) => r.tenant_id);
  const tenantPlaceholders = tenantIds.map(() => '?').join(',');
  const staffRows = await c.env.DB.prepare(
    `SELECT tenant_id, id FROM staff
     WHERE tenant_id IN (${tenantPlaceholders}) AND active = 1 AND status != 'off'
     ORDER BY tenant_id ASC, sort ASC, code ASC`,
  )
    .bind(...tenantIds)
    .all<{ tenant_id: string; id: string }>();
  const staffByTenant = new Map<string, string[]>();
  const staffIds: string[] = [];
  for (const s of staffRows.results ?? []) {
    const list = staffByTenant.get(s.tenant_id) ?? [];
    list.push(s.id);
    staffByTenant.set(s.tenant_id, list);
    staffIds.push(s.id);
  }

  const mediaByStaff = new Map<string, { images: string[]; videos: string[] }>();
  if (staffIds.length > 0) {
    const staffPlaceholders = staffIds.map(() => '?').join(',');
    const mediaRows = await c.env.DB.prepare(
      `SELECT staff_id, r2_key, type FROM media
       WHERE tenant_id IN (${tenantPlaceholders}) AND staff_id IN (${staffPlaceholders})
       ORDER BY sort ASC, created_at ASC`,
    )
      .bind(...tenantIds, ...staffIds)
      .all<{ staff_id: string; r2_key: string; type: string }>();
    for (const m of mediaRows.results ?? []) {
      const entry = mediaByStaff.get(m.staff_id) ?? { images: [], videos: [] };
      const url = mediaUrl(c.env, m.r2_key);
      if (m.type === 'video') entry.videos.push(url);
      else entry.images.push(url);
      mediaByStaff.set(m.staff_id, entry);
    }
  }

  const shops: PublicTgallShop[] = rows.map((row) => {
    const staff = staffByTenant.get(row.tenant_id) ?? [];
    const thumbnails: string[] = [];
    for (const staffId of staff) {
      const cover = mediaByStaff.get(staffId)?.images[0];
      if (!cover) continue;
      thumbnails.push(cover);
      if (thumbnails.length >= 3) break;
    }
    if (thumbnails.length < 3) {
      for (const staffId of staff) {
        for (const video of mediaByStaff.get(staffId)?.videos ?? []) {
          thumbnails.push(video);
          if (thumbnails.length >= 3) break;
        }
        if (thumbnails.length >= 3) break;
      }
    }
    const area = (row.area ?? '').trim();
    return {
      name: (row.shop_name ?? row.tenant_name ?? '').trim(),
      slug: row.slug,
      area: area || null,
      on_duty: staff.length,
      thumbnails,
      album_url: albumUrl(c.env, row.slug),
    };
  });
  shops.sort((a, b) => b.on_duty - a.on_duty || a.name.localeCompare(b.name, 'zh'));
  const areas: string[] = [];
  for (const shop of shops) {
    if (shop.area && !areas.includes(shop.area)) areas.push(shop.area);
  }
  const body: PublicTgallResponse = { shops, areas };
  return c.json(body);
});

publicRoutes.get('/:slug/gate', async (c) => {
  const limited = await limitPublicRead(c);
  if (limited) return limited;
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;
  const shopRow = await c.env.DB.prepare('SELECT shop_name FROM shop_settings WHERE tenant_id = ?')
    .bind(tenant.id)
    .first<{ shop_name: string | null }>();
  const name = (shopRow?.shop_name ?? tenant.name ?? '').trim();
  const locked = !(await isGateUnlocked(c, tenant.slug));
  const lockSeconds = locked ? await gateLockRemaining(c, tenant.slug, clientIp(c)) : 0;
  return c.json({ name, locked, lock_seconds: lockSeconds });
});

publicRoutes.post('/:slug/unlock', async (c) => {
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;
  const slug = tenant.slug;
  const ip = clientIp(c);
  const lockKey = `gatelock:${slug}:${ip}`;
  const failKey = `gatefail:${slug}:${ip}`;

  const remaining = await gateLockRemaining(c, slug, ip);
  if (remaining > 0) {
    return c.json({ ok: false, locked: true, retry_after: remaining, error: '请稍后再试' }, 403);
  }

  let body: { password?: unknown } | null = null;
  try {
    body = (await c.req.json()) as { password?: unknown };
  } catch {
    body = null;
  }
  const given = typeof body?.password === 'string' ? body.password.trim() : '';
  if (!/^\d{4}$/.test(given)) {
    return c.json({ ok: false, error: '密码错误' }, 403);
  }

  const expected = await loadGatePassword(c, tenant.id);
  if (!timingSafeEqual(expected, given)) {
    let fails = 0;
    try {
      fails = Number((await c.env.KV.get(failKey)) ?? '0') || 0;
    } catch {
      fails = 0;
    }
    fails += 1;
    if (fails >= GATE_FAIL_LIMIT) {
      try {
        await c.env.KV.put(lockKey, String(Date.now() + GATE_LOCK_SECONDS * 1000), {
          expirationTtl: GATE_LOCK_SECONDS,
        });
        await c.env.KV.delete(failKey);
      } catch {
        // ignore KV errors
      }
      return c.json(
        { ok: false, locked: true, retry_after: GATE_LOCK_SECONDS, error: '密码错误次数过多，请稍后再试' },
        403,
      );
    }
    try {
      await c.env.KV.put(failKey, String(fails), { expirationTtl: GATE_LOCK_SECONDS });
    } catch {
      // ignore KV errors
    }
    return c.json({ ok: false, error: '密码错误' }, 403);
  }

  try {
    await c.env.KV.delete(failKey);
  } catch {
    // ignore KV errors
  }
  const token = crypto.randomUUID().replace(/-/g, '');
  try {
    await c.env.KV.put(`gate:${slug}:${token}`, '1', { expirationTtl: GATE_COOKIE_TTL_SECONDS });
  } catch {
    return c.json({ ok: false, error: 'unlock_failed' }, 500);
  }
  const secure = new URL(c.req.url).protocol === 'https:' ? '; Secure' : '';
  c.header(
    'Set-Cookie',
    `${gateCookieName(slug)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${GATE_COOKIE_TTL_SECONDS}${secure}`,
  );
  return c.json({ ok: true });
});

publicRoutes.get('/:slug', async (c) => {
  const limited = await limitPublicRead(c);
  if (limited) return limited;
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;
  const locked = await requireGate(c, tenant.slug);
  if (locked) return locked;

  const shopRow = await c.env.DB.prepare('SELECT * FROM shop_settings WHERE tenant_id = ?')
    .bind(tenant.id)
    .first<ShopSettings>();
  const zoneRows = await c.env.DB.prepare(
    `SELECT z.id, z.name, z.sort,
            COALESCE(SUM(CASE WHEN s.active = 1 AND s.status != 'off' THEN 1 ELSE 0 END), 0) AS staff_count
     FROM zones z
     LEFT JOIN staff s ON s.zone_id = z.id AND s.tenant_id = z.tenant_id
     WHERE z.tenant_id = ?
     GROUP BY z.id, z.name, z.sort
     ORDER BY z.sort ASC, z.name ASC`,
  )
    .bind(tenant.id)
    .all<{ id: string; name: string; sort: number; staff_count: number }>();
  const outcallRow = await c.env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM staff WHERE tenant_id = ? AND active = 1 AND status != 'off' AND outcall = 1",
  )
    .bind(tenant.id)
    .first<{ cnt: number }>();
  const plan = await loadPlan(c.env, tenant.plan);

  const body: PublicShopResponse = {
    shop: {
      name: shopRow?.shop_name ?? tenant.name,
      slug: tenant.slug,
      address: shopRow?.address ?? null,
      map_url: shopRow?.map_url ?? null,
      whatsapp: shopRow?.whatsapp ?? null,
      telegram: shopRow?.telegram ?? null,
      wechat: shopRow?.wechat ?? null,
      qq: shopRow?.qq ?? null,
      hours: shopRow?.hours ?? null,
      theme: shopRow?.theme ?? 'dark',
      watermark: shopRow?.watermark ?? 0,
      watermark_text: shopRow?.watermark_text ?? null,
      lang: shopRow?.lang ?? 'zh,en',
      area: shopRow?.area ?? null,
      listed: shopRow?.listed ?? 0,
    },
    zones: (zoneRows.results ?? []).map((z) => ({
      id: z.id,
      name: z.name,
      sort: z.sort,
      staff_count: Number(z.staff_count ?? 0),
    })),
    outcall_count: Number(outcallRow?.cnt ?? 0),
    plan: {
      id: plan.id,
      languages: plan.languages,
      photo_max: plan.photo_max,
      video_max: plan.video_max,
    },
    status: tenant.status,
  };
  return c.json(body);
});

publicRoutes.get('/:slug/staff', async (c) => {
  const limited = await limitPublicRead(c);
  if (limited) return limited;
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;
  const locked = await requireGate(c, tenant.slug);
  if (locked) return locked;

  const zone = (c.req.query('zone') ?? '').trim();
  const outcall = c.req.query('outcall');
  const pageRaw = Number.parseInt(c.req.query('page') ?? '1', 10);
  const page = Math.min(Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1, 1000);

  const where: string[] = ['s.tenant_id = ?', 's.active = 1', "s.status != 'off'"];
  const params: unknown[] = [tenant.id];
  if (zone) {
    where.push('s.zone_id = ?');
    params.push(zone);
  }
  if (outcall === '1' || outcall === 'true') {
    where.push('s.outcall = 1');
  }
  const whereSql = where.join(' AND ');

  const totalRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM staff s WHERE ${whereSql}`)
    .bind(...params)
    .first<{ cnt: number }>();
  const total = Number(totalRow?.cnt ?? 0);

  const offset = (page - 1) * PAGE_SIZE;
  const rows = await c.env.DB.prepare(
    `SELECT s.*, z.name AS zone_name FROM staff s
     LEFT JOIN zones z ON z.id = s.zone_id AND z.tenant_id = s.tenant_id
     WHERE ${whereSql}
     ORDER BY s.sort ASC, s.code ASC
     LIMIT ? OFFSET ?`,
  )
    .bind(...params, PAGE_SIZE, offset)
    .all<Staff & { zone_name: string | null }>();
  const staffRows = rows.results ?? [];

  const mediaByStaff = new Map<string, MediaItem[]>();
  if (staffRows.length > 0) {
    const placeholders = staffRows.map(() => '?').join(',');
    const mediaRows = await c.env.DB.prepare(
      `SELECT id, staff_id, r2_key, type, sort FROM media
       WHERE tenant_id = ? AND staff_id IN (${placeholders})
       ORDER BY sort ASC, created_at ASC`,
    )
      .bind(tenant.id, ...staffRows.map((s) => s.id))
      .all<Pick<Media, 'id' | 'staff_id' | 'r2_key' | 'type' | 'sort'>>();
    for (const m of mediaRows.results ?? []) {
      const list = mediaByStaff.get(m.staff_id) ?? [];
      list.push({ id: m.id, type: m.type, url: mediaUrl(c.env, m.r2_key), sort: m.sort });
      mediaByStaff.set(m.staff_id, list);
    }
  }

  const now = Date.now();
  const items: PublicStaffItem[] = staffRows.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    zone_id: s.zone_id,
    zone_name: s.zone_name,
    bio: s.bio,
    status: effectiveStatus(s, now),
    end_time: effectiveEndTime(s, now),
    outcall: s.outcall,
    sort: s.sort,
    media: mediaByStaff.get(s.id) ?? [],
  }));

  const body: PublicStaffListResponse = {
    items,
    page,
    page_size: PAGE_SIZE,
    total,
    has_more: offset + items.length < total,
  };
  return c.json(body);
});

publicRoutes.get('/:slug/status', async (c) => {
  const limited = await limitPublicRead(c);
  if (limited) return limited;
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;
  const locked = await requireGate(c, tenant.slug);
  if (locked) return locked;

  const cache = getDefaultCache();
  const cacheKey = new Request(
    new URL(`/api/public/${encodeURIComponent(tenant.slug)}/status`, c.req.url).toString(),
    { method: 'GET' },
  );
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const headers = new Headers(hit.headers);
        headers.set('Cache-Control', `private, max-age=${STATUS_CACHE_SECONDS}`);
        return new Response(hit.body, { status: hit.status, headers });
      }
    } catch {
      // ignore cache read errors
    }
  }

  const rows = await c.env.DB.prepare(
    "SELECT id, status, end_time FROM staff WHERE tenant_id = ? AND active = 1 AND status != 'off' ORDER BY sort ASC, code ASC",
  )
    .bind(tenant.id)
    .all<Pick<Staff, 'id' | 'status' | 'end_time'>>();
  const now = Date.now();
  const items: PublicStatusItem[] = (rows.results ?? []).map((s) => ({
    id: s.id,
    status: effectiveStatus(s, now),
    end_time: effectiveEndTime(s, now),
  }));
  const body: PublicStatusResponse = { items, ts: now };
  const payload = JSON.stringify(body);
  if (cache) {
    try {
      await cache.put(
        cacheKey,
        new Response(payload, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=UTF-8',
            'Cache-Control': `public, max-age=${STATUS_CACHE_SECONDS}`,
          },
        }),
      );
    } catch {
      // ignore cache write errors
    }
  }
  return new Response(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': `private, max-age=${STATUS_CACHE_SECONDS}`,
    },
  });
});

publicRoutes.post('/:slug/report', async (c) => {
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;

  const rl = await consumeRateLimit(c.env.KV, `rl:report:${clientIp(c)}`, 10, 60);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const parsed = await parseJson(c, reportSchema);
  if (!parsed.ok) return parsed.response;
  const { reason, detail, contact, staff_id } = parsed.data;

  const id = `ld_${ulid()}`;
  const target = staff_id ? `技师 ${staff_id}` : '相册';
  const message = `投诉对象：${target}\n原因：${reason}\n详细情况：${detail}`;
  await c.env.DB.prepare(
    'INSERT INTO leads (id, shop_name, contact, message) VALUES (?, ?, ?, ?)',
  )
    .bind(id, tenant.name, contact, message)
    .run();

  const reportNotice = [
    '🚩 新投诉',
    `店铺：${tenant.name}（${tenant.slug}）`,
    `对象：${target}`,
    `原因：${reason}`,
    `详细情况：${detail}`,
    `联系方式：${contact}`,
  ].join('\n');
  // 投诉仅通知平台绑定 chat（平台方裁决用），不发给商家
  runInBackground(c, notifyTelegram(c.env, reportNotice));
  return c.json({ ok: true });
});

publicRoutes.post('/:slug/track', async (c) => {
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;

  const rl = await consumeRateLimit(c.env.KV, `rl:track:${clientIp(c)}`, 120, 60);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const parsed = await parseJson(c, trackSchema);
  if (!parsed.ok) return parsed.response;
  const { event, chan } = parsed.data;

  const day = new Date().toISOString().slice(0, 10);
  const key = `track:${tenant.slug}:${day}:${event}:${chan || '-'}`;
  try {
    const prev = Number((await c.env.KV.get(key)) ?? '0') || 0;
    await c.env.KV.put(key, String(prev + 1), { expirationTtl: 7 * 24 * 60 * 60 });
  } catch {
    // tracking must never fail the request
  }
  return c.json({ ok: true });
});

async function hasMerchantSession(c: Context<AppEnv>): Promise<boolean> {
  const cookies = parseCookies(c.req.header('Cookie'));
  if (cookies.kl_staff === '1') return true;
  const token = getSessionToken(c);
  if (!token) return false;
  try {
    return (await getSession(c.env, token)) !== null;
  } catch {
    return false;
  }
}

publicRoutes.post('/:slug/visit', async (c) => {
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;

  if (await hasMerchantSession(c)) return c.json({ ok: true, skipped: true });

  const ip = clientIp(c);
  const rl = await consumeRateLimit(c.env.KV, `rl:visit:${ip}`, 120, 60);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const parsed = await parseJson(c, visitSchema);
  if (!parsed.ok) return parsed.response;
  const { event, staff_id, chan, sid } = parsed.data;

  let staffId: string | null = null;
  if (event === 'detail_view') {
    if (!staff_id) {
      return c.json(
        { error: 'invalid_request', issues: [{ path: 'staff_id', message: 'required' }] },
        400,
      );
    }
    const staff = await c.env.DB.prepare(
      'SELECT id FROM staff WHERE id = ? AND tenant_id = ? AND active = 1',
    )
      .bind(staff_id, tenant.id)
      .first<{ id: string }>();
    if (!staff) {
      return c.json(
        { error: 'invalid_request', issues: [{ path: 'staff_id', message: 'not_found' }] },
        400,
      );
    }
    staffId = staff.id;
  }

  try {
    await recordVisit(c.env, {
      tenantId: tenant.id,
      event,
      staffId,
      ip,
      chan: chan ?? null,
      sid: sid ?? null,
    });
  } catch (err) {
    console.error('[visits] record failed:', err instanceof Error ? err.message : String(err));
  }
  return c.json({ ok: true });
});
