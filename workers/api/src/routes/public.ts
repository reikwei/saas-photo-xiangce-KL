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
  type Media,
  type MediaItem,
  type PublicShopResponse,
  type PublicStaffItem,
  type PublicStaffListResponse,
  type PublicStatusItem,
  type PublicStatusResponse,
  type ShopSettings,
  type Staff,
  type Tenant,
  type Zone,
} from '@kl-album/shared';
import type { AppEnv } from '../env';
import { findTenantBySlug } from '../lib/tenant';
import { runInBackground } from '../lib/http';
import { mediaUrl } from '../lib/media';
import { loadPlan } from '../lib/plans';
import { notifyTelegram, notifyTenant } from '../lib/telegram';
import { parseJson } from '../lib/validate';
import { clientIp, consumeRateLimit } from '../middleware/rateLimit';

export const publicRoutes = new Hono<AppEnv>();

async function loadPublicTenant(
  c: Context<AppEnv>,
): Promise<{ tenant: Tenant } | { error: Response }> {
  const slug = c.req.param('slug') ?? '';
  const tenant = await findTenantBySlug(c.env, slug);
  if (!tenant) return { error: c.json({ error: 'not_found' }, 404) };
  if (isTenantSuspended(tenant)) return { error: c.json({ error: 'suspended' }, 403) };
  return { tenant };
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

publicRoutes.get('/:slug', async (c) => {
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;

  const shopRow = await c.env.DB.prepare('SELECT * FROM shop_settings WHERE tenant_id = ?')
    .bind(tenant.id)
    .first<ShopSettings>();
  const zones = await c.env.DB.prepare(
    'SELECT id, name, sort FROM zones WHERE tenant_id = ? ORDER BY sort ASC, name ASC',
  )
    .bind(tenant.id)
    .all<Pick<Zone, 'id' | 'name' | 'sort'>>();
  const plan = await loadPlan(c.env, tenant.plan);

  const body: PublicShopResponse = {
    shop: {
      name: shopRow?.shop_name ?? tenant.name,
      slug: tenant.slug,
      address: shopRow?.address ?? null,
      map_url: shopRow?.map_url ?? null,
      whatsapp: shopRow?.whatsapp ?? null,
      telegram: shopRow?.telegram ?? null,
      hours: shopRow?.hours ?? null,
      theme: shopRow?.theme ?? 'dark',
      watermark: shopRow?.watermark ?? 0,
      watermark_text: shopRow?.watermark_text ?? null,
      lang: shopRow?.lang ?? 'zh,en',
    },
    zones: zones.results ?? [],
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
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;

  const zone = (c.req.query('zone') ?? '').trim();
  const outcall = c.req.query('outcall');
  const pageRaw = Number.parseInt(c.req.query('page') ?? '1', 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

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
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;

  const cache = getDefaultCache();
  const cacheKey = new Request(
    new URL(`/api/public/${encodeURIComponent(tenant.slug)}/status`, c.req.url).toString(),
    { method: 'GET' },
  );
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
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
  const response = new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': `public, max-age=${STATUS_CACHE_SECONDS}`,
    },
  });
  if (cache) {
    try {
      await cache.put(cacheKey, response.clone());
    } catch {
      // ignore cache write errors
    }
  }
  return response;
});

publicRoutes.post('/:slug/report', async (c) => {
  const resolved = await loadPublicTenant(c);
  if ('error' in resolved) return resolved.error;
  const tenant = resolved.tenant;

  const rl = await consumeRateLimit(c.env.KV, `rl:report:${clientIp(c)}`, 10, 60);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const parsed = await parseJson(c, reportSchema);
  if (!parsed.ok) return parsed.response;
  const { reason, detail, staff_id } = parsed.data;

  const id = `ld_${ulid()}`;
  const contact = `report:${staff_id || 'album'}`;
  const message = detail ? `${reason}\n${detail}` : reason;
  await c.env.DB.prepare(
    'INSERT INTO leads (id, shop_name, contact, message) VALUES (?, ?, ?, ?)',
  )
    .bind(id, tenant.name, contact, message)
    .run();

  const reportNotice = [
    '🚩 新举报',
    `店铺：${tenant.name}（${tenant.slug}）`,
    `原因：${reason}`,
    `详情：${detail || '无'}`,
  ].join('\n');
  runInBackground(
    c,
    Promise.all([
      notifyTelegram(c.env, reportNotice),
      notifyTenant(c.env, tenant.id, reportNotice),
    ]),
  );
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
