import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  IMAGE_MIME_EXT,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  TELEGRAM_BIND_TTL_SECONDS,
  VIDEO_MIME_EXT,
  appTelegramBindSchema,
  domainSchema,
  effectiveEndTime,
  effectiveStatus,
  parseDbTime,
  renewSchema,
  shopUpdateSchema,
  staffCreateSchema,
  staffStatusSchema,
  staffUpdateSchema,
  teamCreateSchema,
  teamUpdateSchema,
  ulid,
  zoneCreateSchema,
  zoneUpdateSchema,
  type AppBillingResponse,
  type AppDomainBindResponse,
  type AppDomainRemoveResponse,
  type AppDomainResponse,
  type AppStaffItem,
  type AppStaffListResponse,
  type AppTeamUser,
  type AppTelegramBindLinkResponse,
  type AppTelegramBindResponse,
  type AppTelegramResponse,
  type AppTelegramTestResponse,
  type AppVisitsResponse,
  type AppZoneItem,
  type AppZoneListResponse,
  type Invoice,
  type Media,
  type MediaItem,
  type Plan,
  type Quota,
  type Staff,
  type TelegramBinding,
  type User,
  type Zone,
} from '@kl-album/shared';
import type { AppEnv } from '../env';
import { writeAudit } from '../lib/audit';
import {
  APP_DOMAIN_GUIDANCE,
  bindTenantDomain,
  cnameTarget,
  isDomainTaken,
  isValidCustomDomain,
  refreshTenantDomainStatus,
  removeTenantDomain,
} from '../lib/domain';
import { runInBackground } from '../lib/http';
import { mediaUrl } from '../lib/media';
import { hashPassword } from '../lib/password';
import { bumpSessionVersion, updateSessionVersion } from '../lib/session';
import { loadShop } from '../lib/shop';
import {
  createBindToken,
  deleteBinding,
  getBotUsername,
  listTenantBindings,
  notifyTelegram,
  notifyTenant,
  sendTelegramMessage,
  telegramConfigured,
  upsertBinding,
} from '../lib/telegram';
import { addMonthsClamped, addYearsClamped } from '../lib/time';
import { parseJson } from '../lib/validate';
import { loadVisitsSummary } from '../lib/visits';
import { authMiddleware } from '../middleware/auth';
import { consumeRateLimit } from '../middleware/rateLimit';
import { requireRole } from '../middleware/role';
import { tenantMiddleware, tenantWriteGuard } from '../middleware/tenant';

export const appRoutes = new Hono<AppEnv>();

appRoutes.use('*', authMiddleware, requireRole('owner', 'frontdesk'), tenantMiddleware, tenantWriteGuard);

function matchesMediaMagic(mime: string, bytes: Uint8Array): boolean {
  const startsWith = (signature: number[], offset = 0) =>
    bytes.length >= offset + signature.length &&
    signature.every((value, index) => bytes[offset + index] === value);
  switch (mime) {
    case 'image/jpeg':
      return startsWith([0xff, 0xd8, 0xff]);
    case 'image/png':
      return startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/webp':
      return startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8);
    case 'video/mp4':
    case 'video/quicktime':
      return startsWith([0x66, 0x74, 0x79, 0x70], 4);
    case 'video/webm':
      return startsWith([0x1a, 0x45, 0xdf, 0xa3]);
    default:
      return false;
  }
}

async function deleteKvPrefix(kv: KVNamespace, prefix: string): Promise<void> {
  let cursor: string | undefined;
  for (;;) {
    const listed = await kv.list({ prefix, ...(cursor ? { cursor } : {}) });
    for (const key of listed.keys) await kv.delete(key.name);
    if (listed.list_complete) break;
    cursor = listed.cursor;
    if (!cursor) break;
  }
}

async function loadStaffItem(
  c: Context<AppEnv>,
  tenantId: string,
  staffId: string,
): Promise<AppStaffItem | null> {
  const row = await c.env.DB.prepare(
    `SELECT s.*, z.name AS zone_name FROM staff s
     LEFT JOIN zones z ON z.id = s.zone_id AND z.tenant_id = s.tenant_id
     WHERE s.id = ? AND s.tenant_id = ?`,
  )
    .bind(staffId, tenantId)
    .first<Staff & { zone_name: string | null }>();
  if (!row) return null;
  const mediaRows = await c.env.DB.prepare(
    'SELECT id, type, r2_key, sort FROM media WHERE tenant_id = ? AND staff_id = ? ORDER BY sort ASC, created_at ASC',
  )
    .bind(tenantId, staffId)
    .all<Pick<Media, 'id' | 'type' | 'r2_key' | 'sort'>>();
  const now = Date.now();
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    zone_id: row.zone_id,
    zone_name: row.zone_name,
    bio: row.bio,
    status: effectiveStatus(row, now),
    end_time: effectiveEndTime(row, now),
    outcall: row.outcall,
    sort: row.sort,
    active: row.active,
    created_at: row.created_at,
    media: (mediaRows.results ?? []).map((m) => ({
      id: m.id,
      type: m.type,
      url: mediaUrl(c.env, m.r2_key),
      sort: m.sort,
    })),
  };
}

async function loadQuota(c: Context<AppEnv>, tenantId: string, plan: Plan): Promise<Quota> {
  const staffRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM staff WHERE tenant_id = ? AND active = 1',
  )
    .bind(tenantId)
    .first<{ cnt: number }>();
  const zoneRow = await c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM zones WHERE tenant_id = ?')
    .bind(tenantId)
    .first<{ cnt: number }>();
  return {
    staff_max: plan.staff_max,
    staff_count: Number(staffRow?.cnt ?? 0),
    photo_max: plan.photo_max,
    video_max: plan.video_max,
    zone_max: plan.zone_max,
    zone_count: Number(zoneRow?.cnt ?? 0),
  };
}

appRoutes.get('/staff', async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const rows = await c.env.DB.prepare(
    `SELECT s.*, z.name AS zone_name FROM staff s
     LEFT JOIN zones z ON z.id = s.zone_id AND z.tenant_id = s.tenant_id
     WHERE s.tenant_id = ?
     ORDER BY s.sort ASC, s.code ASC`,
  )
    .bind(tenant.id)
    .all<Staff & { zone_name: string | null }>();
  const staffRows = rows.results ?? [];

  const mediaRows = await c.env.DB.prepare(
    'SELECT id, staff_id, r2_key, type, sort FROM media WHERE tenant_id = ? ORDER BY sort ASC, created_at ASC',
  )
    .bind(tenant.id)
    .all<Pick<Media, 'id' | 'staff_id' | 'r2_key' | 'type' | 'sort'>>();
  const mediaByStaff = new Map<string, MediaItem[]>();
  for (const m of mediaRows.results ?? []) {
    const list = mediaByStaff.get(m.staff_id) ?? [];
    list.push({ id: m.id, type: m.type, url: mediaUrl(c.env, m.r2_key), sort: m.sort });
    mediaByStaff.set(m.staff_id, list);
  }

  const now = Date.now();
  const items: AppStaffItem[] = staffRows.map((s) => ({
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
    active: s.active,
    created_at: s.created_at,
    media: mediaByStaff.get(s.id) ?? [],
  }));
  const quota = await loadQuota(c, tenant.id, plan);
  const body: AppStaffListResponse = { items, total: items.length, quota };
  return c.json(body);
});

appRoutes.post('/staff', async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const parsed = await parseJson(c, staffCreateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  const dup = await c.env.DB.prepare('SELECT id FROM staff WHERE tenant_id = ? AND code = ?')
    .bind(tenant.id, input.code)
    .first<{ id: string }>();
  if (dup) return c.json({ error: 'code_exists' }, 409);

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM staff WHERE tenant_id = ? AND active = 1',
  )
    .bind(tenant.id)
    .first<{ cnt: number }>();
  if (Number(countRow?.cnt ?? 0) >= plan.staff_max) {
    return c.json({ error: 'quota_exceeded', resource: 'staff' }, 403);
  }

  if (input.zone_id) {
    const zone = await c.env.DB.prepare('SELECT id FROM zones WHERE id = ? AND tenant_id = ?')
      .bind(input.zone_id, tenant.id)
      .first<{ id: string }>();
    if (!zone) return c.json({ error: 'invalid_zone' }, 400);
  }

  let sort = input.sort;
  if (sort === undefined) {
    const maxRow = await c.env.DB.prepare(
      'SELECT COALESCE(MAX(sort), -1) AS mx FROM staff WHERE tenant_id = ?',
    )
      .bind(tenant.id)
      .first<{ mx: number }>();
    sort = Number(maxRow?.mx ?? -1) + 1;
  }

  const id = `st_${ulid()}`;
  const activeFlag = input.active ?? 1;
  // 配额校验并入 INSERT（原子），避免并发创建突破 staff_max
  let inserted = 0;
  try {
    const res = await c.env.DB.prepare(
      `INSERT INTO staff (id, tenant_id, code, name, zone_id, bio, status, end_time, outcall, sort, active)
       SELECT ?, ?, ?, ?, ?, ?, 'free', NULL, ?, ?, ?
       WHERE ? = 1 OR (SELECT COUNT(*) FROM staff WHERE tenant_id = ? AND active = 1) < ?`,
    )
      .bind(
        id,
        tenant.id,
        input.code,
        input.name ?? null,
        input.zone_id ?? null,
        input.bio ?? null,
        input.outcall ?? 0,
        sort,
        activeFlag,
        activeFlag === 1 ? 0 : 1,
        tenant.id,
        plan.staff_max,
      )
      .run();
    inserted = res.meta?.changes ?? 0;
  } catch (err) {
    if (err instanceof Error && /UNIQUE constraint failed: staff\./i.test(err.message)) {
      return c.json({ error: 'code_exists' }, 409);
    }
    throw err;
  }
  if (inserted === 0) return c.json({ error: 'quota_exceeded', resource: 'staff' }, 403);

  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'staff.create',
    target: `staff:${id}`,
    detail: { code: input.code, name: input.name ?? null, zone_id: input.zone_id ?? null, active: activeFlag },
  });

  const staff = await loadStaffItem(c, tenant.id, id);
  return c.json({ staff }, 201);
});

appRoutes.post('/staff/reset-free', async (c) => {
  const tenant = c.get('tenant')!;
  const res = await c.env.DB.prepare(
    "UPDATE staff SET status = 'free', end_time = NULL WHERE tenant_id = ? AND active = 1 AND status IN ('busy', 'wait')",
  )
    .bind(tenant.id)
    .run();
  const updated = res.meta?.changes ?? 0;
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'staff.reset_free',
    target: `tenant:${tenant.id}`,
    detail: { updated },
  });
  return c.json({ ok: true, updated });
});

appRoutes.patch('/staff/:id', async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .first<Staff>();
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, staffUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  if (input.code !== undefined && input.code !== existing.code) {
    const dup = await c.env.DB.prepare(
      'SELECT id FROM staff WHERE tenant_id = ? AND code = ? AND id != ?',
    )
      .bind(tenant.id, input.code, id)
      .first<{ id: string }>();
    if (dup) return c.json({ error: 'code_exists' }, 409);
  }

  if (input.zone_id) {
    const zone = await c.env.DB.prepare('SELECT id FROM zones WHERE id = ? AND tenant_id = ?')
      .bind(input.zone_id, tenant.id)
      .first<{ id: string }>();
    if (!zone) return c.json({ error: 'invalid_zone' }, 400);
  }

  if (input.active === 1 && existing.active === 0) {
    const countRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM staff WHERE tenant_id = ? AND active = 1',
    )
      .bind(tenant.id)
      .first<{ cnt: number }>();
    if (Number(countRow?.cnt ?? 0) >= plan.staff_max) {
      return c.json({ error: 'quota_exceeded', resource: 'staff' }, 403);
    }
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const columns = ['code', 'name', 'zone_id', 'bio', 'outcall', 'sort', 'active'] as const;
  for (const col of columns) {
    if (input[col] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(input[col]);
    }
  }
  if (sets.length > 0) {
    // 重新启用时把配额检查并入 UPDATE，防止并发恢复突破 staff_max
    let guardSql = '';
    const guardParams: unknown[] = [];
    if (input.active === 1 && existing.active === 0) {
      guardSql = ' AND (SELECT COUNT(*) FROM staff WHERE tenant_id = ? AND active = 1) < ?';
      guardParams.push(tenant.id, plan.staff_max);
    }
    const res = await c.env.DB.prepare(
      `UPDATE staff SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ?${guardSql}`,
    )
      .bind(...params, id, tenant.id, ...guardParams)
      .run();
    if ((res.meta?.changes ?? 0) === 0 && guardSql) {
      return c.json({ error: 'quota_exceeded', resource: 'staff' }, 403);
    }
    const prev = existing as unknown as Record<string, unknown>;
    const changed = columns.filter(
      (col) => input[col] !== undefined && input[col] !== (prev[col] ?? null),
    );
    await writeAudit(c.env, {
      tenantId: tenant.id,
      userId: c.get('user')?.id ?? null,
      action: 'staff.update',
      target: `staff:${id}`,
      detail: { changed },
    });
  }

  const staff = await loadStaffItem(c, tenant.id, id);
  return c.json({ staff });
});

appRoutes.delete('/staff/:id', async (c) => {
  const tenant = c.get('tenant')!;
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(
    'UPDATE staff SET active = 0 WHERE id = ? AND tenant_id = ?',
  )
    .bind(id, tenant.id)
    .run();
  if (!res.meta || res.meta.changes === 0) return c.json({ error: 'not_found' }, 404);
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'staff.delete',
    target: `staff:${id}`,
    detail: { active: { from: 1, to: 0 } },
  });
  return c.json({ ok: true });
});

appRoutes.post('/staff/:id/status', async (c) => {
  const tenant = c.get('tenant')!;
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .first<Staff>();
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, staffStatusSchema);
  if (!parsed.ok) return parsed.response;
  const { status, minutes, add_minutes } = parsed.data;
  const now = Date.now();
  let newEndTime: string | null = null;

  if (status === 'busy') {
    let endMs: number;
    if (add_minutes !== undefined) {
      const currentEnd =
        existing.status === 'busy' && existing.end_time ? parseDbTime(existing.end_time) : NaN;
      const base = Number.isFinite(currentEnd) && currentEnd > now ? currentEnd : now;
      endMs = base + add_minutes * 60_000;
    } else if (minutes !== undefined) {
      endMs = now + minutes * 60_000;
    } else {
      return c.json({ error: 'invalid_request', message: 'minutes or add_minutes is required' }, 400);
    }
    newEndTime = new Date(endMs).toISOString();
    await c.env.DB.prepare(
      "UPDATE staff SET status = 'busy', end_time = ? WHERE id = ? AND tenant_id = ?",
    )
      .bind(newEndTime, id, tenant.id)
      .run();
  } else {
    await c.env.DB.prepare('UPDATE staff SET status = ?, end_time = NULL WHERE id = ? AND tenant_id = ?')
      .bind(status, id, tenant.id)
      .run();
  }

  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'staff.status',
    target: `staff:${id}`,
    detail: {
      from: existing.status,
      to: status,
      ...(newEndTime ? { end_time: newEndTime } : {}),
    },
  });

  const staff = await loadStaffItem(c, tenant.id, id);
  return c.json({ staff });
});

appRoutes.post('/staff/:id/media', async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const id = c.req.param('id');
  const staff = await c.env.DB.prepare('SELECT id FROM staff WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .first<{ id: string }>();
  if (!staff) return c.json({ error: 'not_found' }, 404);

  const uploadRl = await consumeRateLimit(c.env, `rl:upload:${tenant.id}`, 120, 3600);
  if (!uploadRl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const contentLength = Number(c.req.header('Content-Length') ?? '');
  if (Number.isFinite(contentLength) && contentLength > MAX_VIDEO_BYTES + 1024 * 1024) {
    return c.json({ error: 'file_too_large' }, 413);
  }

  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: 'invalid_request' }, 400);
  }
  const file = form.get('file');
  if (!file || typeof file === 'string') return c.json({ error: 'invalid_request' }, 400);
  const typeField = form.get('type');

  const mime = (file.type || '').toLowerCase();
  const imageExt = IMAGE_MIME_EXT[mime];
  const videoExt = VIDEO_MIME_EXT[mime];
  if (!imageExt && !videoExt) return c.json({ error: 'unsupported_type' }, 415);
  const mediaType: 'image' | 'video' = imageExt ? 'image' : 'video';
  if (typeof typeField === 'string' && typeField && typeField !== mediaType) {
    return c.json({ error: 'unsupported_type' }, 415);
  }

  const maxBytes = mediaType === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size > maxBytes) return c.json({ error: 'file_too_large' }, 413);
  if (file.size === 0) return c.json({ error: 'invalid_request' }, 400);

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM media WHERE tenant_id = ? AND staff_id = ? AND type = ?',
  )
    .bind(tenant.id, id, mediaType)
    .first<{ cnt: number }>();
  const count = Number(countRow?.cnt ?? 0);
  if (mediaType === 'image' && count >= plan.photo_max) {
    return c.json({ error: 'quota_exceeded', resource: 'photo' }, 403);
  }
  if (mediaType === 'video' && count >= plan.video_max) {
    return c.json({ error: 'quota_exceeded', resource: 'video' }, 403);
  }

  const ext = imageExt ?? videoExt;
  const r2Key = `t/${tenant.id}/s/${id}/${ulid()}.${ext}`;
  const bytes = await file.arrayBuffer();
  if (!matchesMediaMagic(mime, new Uint8Array(bytes))) {
    return c.json({ error: 'unsupported_type' }, 415);
  }
  await c.env.R2.put(r2Key, bytes, {
    httpMetadata: {
      contentType: mime,
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  const mediaId = `md_${ulid()}`;
  const sortRow = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(sort), -1) AS mx FROM media WHERE tenant_id = ? AND staff_id = ?',
  )
    .bind(tenant.id, id)
    .first<{ mx: number }>();
  const sort = Number(sortRow?.mx ?? -1) + 1;
  const mediaLimit = mediaType === 'image' ? plan.photo_max : plan.video_max;
  const cleanupR2 = async () => {
    try {
      await c.env.R2.delete(r2Key);
    } catch {
      // ignore cleanup failure
    }
  };
  let inserted = 0;
  try {
    // 配额校验并入 INSERT（原子），避免并发上传突破 photo_max / video_max
    const res = await c.env.DB.prepare(
      `INSERT INTO media (id, tenant_id, staff_id, r2_key, type, sort)
       SELECT ?, ?, ?, ?, ?, ?
       WHERE (SELECT COUNT(*) FROM media WHERE tenant_id = ? AND staff_id = ? AND type = ?) < ?`,
    )
      .bind(mediaId, tenant.id, id, r2Key, mediaType, sort, tenant.id, id, mediaType, mediaLimit)
      .run();
    inserted = res.meta?.changes ?? 0;
  } catch (err) {
    await cleanupR2();
    throw err;
  }
  if (inserted === 0) {
    await cleanupR2();
    return c.json({ error: 'quota_exceeded', resource: mediaType === 'image' ? 'photo' : 'video' }, 403);
  }

  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'media.upload',
    target: `media:${mediaId}`,
    detail: { staff_id: id, type: mediaType, size: bytes.byteLength },
  });

  return c.json({ media: { id: mediaId, type: mediaType, url: mediaUrl(c.env, r2Key), sort } }, 201);
});

appRoutes.post('/media/:id/cover', async (c) => {
  const tenant = c.get('tenant')!;
  const id = c.req.param('id');
  const media = await c.env.DB.prepare('SELECT * FROM media WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .first<Media>();
  if (!media) return c.json({ error: 'not_found' }, 404);
  if (media.type !== 'image') return c.json({ error: 'invalid_request' }, 400);
  const minRow = await c.env.DB.prepare(
    'SELECT COALESCE(MIN(sort), 0) AS mn FROM media WHERE tenant_id = ? AND staff_id = ?',
  )
    .bind(tenant.id, media.staff_id)
    .first<{ mn: number }>();
  const nextSort = Number(minRow?.mn ?? 0) - 1;
  await c.env.DB.prepare('UPDATE media SET sort = ? WHERE id = ? AND tenant_id = ?')
    .bind(nextSort, id, tenant.id)
    .run();
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'media.cover',
    target: `media:${id}`,
    detail: { staff_id: media.staff_id, sort: nextSort },
  });
  const staff = await loadStaffItem(c, tenant.id, media.staff_id);
  return c.json({ staff });
});

appRoutes.delete('/media/:id', async (c) => {
  const tenant = c.get('tenant')!;
  const id = c.req.param('id');
  const media = await c.env.DB.prepare('SELECT * FROM media WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .first<Media>();
  if (!media) return c.json({ error: 'not_found' }, 404);
  await c.env.R2.delete(media.r2_key);
  await c.env.DB.prepare('DELETE FROM media WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .run();
  const clearedCover = await c.env.DB.prepare(
    'UPDATE shop_settings SET cover_media_id = NULL WHERE tenant_id = ? AND cover_media_id = ?',
  )
    .bind(tenant.id, id)
    .run();
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'media.delete',
    target: `media:${id}`,
    detail: {
      staff_id: media.staff_id,
      type: media.type,
      cleared_cover: (clearedCover.meta?.changes ?? 0) > 0,
    },
  });
  return c.json({ ok: true });
});

appRoutes.get('/shop', async (c) => {
  const tenant = c.get('tenant')!;
  const shop = await loadShop(c.env, tenant);
  return c.json({ shop, tenant });
});

appRoutes.patch('/shop', async (c) => {
  const tenant = c.get('tenant')!;
  const parsed = await parseJson(c, shopUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const input = { ...parsed.data };
  if (input.telegram !== undefined) {
    const raw = (input.telegram ?? '').trim().replace(/^@/, '');
    input.telegram = raw.length > 0 ? raw : null;
  }
  if (input.wechat !== undefined) {
    const raw = (input.wechat ?? '').trim();
    input.wechat = raw.length > 0 ? raw : null;
  }
  if (input.qq !== undefined) {
    const raw = (input.qq ?? '').trim();
    input.qq = raw.length > 0 ? raw : null;
  }
  if (input.watermark_text !== undefined) {
    const raw = (input.watermark_text ?? '').trim();
    input.watermark_text = raw.length > 0 ? raw : null;
  }
  if (input.area !== undefined) {
    const raw = (input.area ?? '').trim();
    input.area = raw.length > 0 ? raw : null;
  }
  if (input.cover_media_id !== undefined) {
    const raw = (input.cover_media_id ?? '').trim();
    input.cover_media_id = raw.length > 0 ? raw : null;
  }
  if (input.cover_media_id) {
    const cover = await c.env.DB.prepare('SELECT id, type FROM media WHERE id = ? AND tenant_id = ?')
      .bind(input.cover_media_id, tenant.id)
      .first<{ id: string; type: string }>();
    if (!cover || cover.type !== 'image') {
      return c.json(
        {
          error: 'invalid_request',
          issues: [{ path: 'cover_media_id', message: 'invalid_cover_media' }],
        },
        400,
      );
    }
  }
  const existing = await loadShop(c.env, tenant);

  const sets: string[] = [];
  const params: unknown[] = [];
  const columns = [
    'shop_name',
    'address',
    'map_url',
    'whatsapp',
    'telegram',
    'wechat',
    'qq',
    'hours',
    'theme',
    'watermark',
    'watermark_text',
    'gate_password',
    'lang',
    'area',
    'listed',
    'cover_media_id',
  ] as const;
  for (const col of columns) {
    if (input[col] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(input[col]);
    }
  }

  if (sets.length > 0) {
    const updatedAt = new Date().toISOString();
    const exists = await c.env.DB.prepare(
      'SELECT tenant_id FROM shop_settings WHERE tenant_id = ?',
    )
      .bind(tenant.id)
      .first<{ tenant_id: string }>();
    if (exists) {
      await c.env.DB.prepare(
        `UPDATE shop_settings SET ${sets.join(', ')}, updated_at = ? WHERE tenant_id = ?`,
      )
        .bind(...params, updatedAt, tenant.id)
        .run();
    } else {
      await c.env.DB.prepare(
        `INSERT INTO shop_settings (tenant_id, shop_name, address, map_url, whatsapp, telegram, wechat, qq, hours, theme, watermark, watermark_text, gate_password, lang, area, listed, cover_media_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          tenant.id,
          input.shop_name ?? existing.shop_name,
          input.address ?? null,
          input.map_url ?? null,
          input.whatsapp ?? null,
          input.telegram ?? null,
          input.wechat ?? null,
          input.qq ?? null,
          input.hours ?? null,
          input.theme ?? 'dark',
          input.watermark ?? 0,
          input.watermark_text ?? null,
          input.gate_password ?? '1234',
          input.lang ?? 'zh,en',
          input.area ?? null,
          input.listed ?? 0,
          input.cover_media_id ?? null,
          updatedAt,
        )
        .run();
    }
  }

  if (
    input.gate_password !== undefined &&
    input.gate_password !== (existing.gate_password ?? '1234')
  ) {
    try {
      await deleteKvPrefix(c.env.KV, `gate:${tenant.slug}:`);
    } catch (err) {
      console.error('[app] clear gate tokens failed:', err instanceof Error ? err.message : String(err));
    }
  }

  if (sets.length > 0) {
    const prev = existing as unknown as Record<string, unknown>;
    // 审计只记录字段名，不记录 gate_password 等敏感值
    const changed = columns.filter(
      (col) => input[col] !== undefined && input[col] !== (prev[col] ?? null),
    );
    await writeAudit(c.env, {
      tenantId: tenant.id,
      userId: c.get('user')?.id ?? null,
      action: 'shop.update',
      target: `shop:${tenant.id}`,
      detail: { changed },
    });
  }

  const shop = await loadShop(c.env, tenant);
  return c.json({ shop });
});

appRoutes.get('/domain', async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const cname = cnameTarget(c.env);
  if (plan.custom_domain !== 1) {
    const body: AppDomainResponse = {
      allowed: false,
      custom_domain: tenant.custom_domain,
      custom_hostname_status: tenant.custom_hostname_status,
      cname_target: cname,
    };
    return c.json(body);
  }
  const status = await refreshTenantDomainStatus(c.env, tenant);
  const body: AppDomainResponse = {
    allowed: true,
    custom_domain: status.custom_domain,
    custom_hostname_status: status.custom_hostname_status,
    ...(status.ssl_status !== undefined ? { ssl_status: status.ssl_status } : {}),
    ...(status.verification !== undefined ? { verification: status.verification } : {}),
    cname_target: cname,
    ...(status.custom_hostname_status === 'manual_required'
      ? { guidance: APP_DOMAIN_GUIDANCE }
      : {}),
  };
  return c.json(body);
});

appRoutes.post('/domain', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const user = c.get('user');
  if (plan.custom_domain !== 1) return c.json({ error: 'plan_not_allowed' }, 403);

  const parsed = await parseJson(c, domainSchema);
  if (!parsed.ok) return parsed.response;
  const domain = parsed.data.custom_domain;
  if (!isValidCustomDomain(c.env, domain)) {
    return c.json(
      { error: 'invalid_request', issues: [{ path: 'custom_domain', message: 'invalid_domain' }] },
      400,
    );
  }
  if (await isDomainTaken(c.env, domain, tenant.id)) {
    return c.json({ error: 'domain_taken' }, 409);
  }

  const rl = await consumeRateLimit(c.env, `rl:domain:${tenant.id}`, 10, 3600);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const result = await bindTenantDomain(c.env, tenant, domain, {
    userId: user.id,
    guidance: APP_DOMAIN_GUIDANCE,
  });
  const cname = cnameTarget(c.env);
  const body: AppDomainBindResponse = result.ok
    ? {
        ok: true,
        custom_domain: result.custom_domain,
        custom_hostname_id: result.custom_hostname_id ?? null,
        custom_hostname_status: result.custom_hostname_status,
        ...(result.verification !== undefined ? { verification: result.verification } : {}),
        cname_target: cname,
      }
    : {
        ok: false,
        manual_required: true,
        error: result.error,
        guidance: result.guidance,
        custom_domain: result.custom_domain,
        custom_hostname_id: null,
        custom_hostname_status: result.custom_hostname_status,
        cname_target: cname,
      };
  return c.json(body);
});

appRoutes.delete('/domain', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const user = c.get('user');
  if (plan.custom_domain !== 1) return c.json({ error: 'plan_not_allowed' }, 403);

  const rl = await consumeRateLimit(c.env, `rl:domain-delete:${tenant.id}`, 10, 3600);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  await removeTenantDomain(c.env, tenant, user.id);
  const body: AppDomainRemoveResponse = {
    ok: true,
    custom_domain: null,
    custom_hostname_status: null,
  };
  return c.json(body);
});

appRoutes.get('/zones', async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const rows = await c.env.DB.prepare(
    `SELECT z.id, z.name, z.sort,
       (SELECT COUNT(*) FROM staff s WHERE s.tenant_id = z.tenant_id AND s.zone_id = z.id AND s.active = 1) AS staff_count
     FROM zones z WHERE z.tenant_id = ? ORDER BY z.sort ASC, z.name ASC`,
  )
    .bind(tenant.id)
    .all<{ id: string; name: string; sort: number; staff_count: number }>();
  const items: AppZoneItem[] = (rows.results ?? []).map((z) => ({
    id: z.id,
    name: z.name,
    sort: z.sort,
    staff_count: Number(z.staff_count),
  }));
  const body: AppZoneListResponse = {
    items,
    quota: { zone_max: plan.zone_max, zone_count: items.length },
  };
  return c.json(body);
});

appRoutes.post('/zones', async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const parsed = await parseJson(c, zoneCreateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  const countRow = await c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM zones WHERE tenant_id = ?')
    .bind(tenant.id)
    .first<{ cnt: number }>();
  if (Number(countRow?.cnt ?? 0) >= plan.zone_max) {
    return c.json({ error: 'quota_exceeded', resource: 'zone' }, 403);
  }

  let sort = input.sort;
  if (sort === undefined) {
    const maxRow = await c.env.DB.prepare(
      'SELECT COALESCE(MAX(sort), -1) AS mx FROM zones WHERE tenant_id = ?',
    )
      .bind(tenant.id)
      .first<{ mx: number }>();
    sort = Number(maxRow?.mx ?? -1) + 1;
  }

  const id = `zn_${ulid()}`;
  // 配额校验并入 INSERT（原子），避免并发创建突破 zone_max
  const res = await c.env.DB.prepare(
    `INSERT INTO zones (id, tenant_id, name, sort)
     SELECT ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM zones WHERE tenant_id = ?) < ?`,
  )
    .bind(id, tenant.id, input.name, sort, tenant.id, plan.zone_max)
    .run();
  if ((res.meta?.changes ?? 0) === 0) {
    return c.json({ error: 'quota_exceeded', resource: 'zone' }, 403);
  }
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'zone.create',
    target: `zone:${id}`,
    detail: { name: input.name, sort },
  });
  return c.json({ zone: { id, name: input.name, sort, staff_count: 0 } }, 201);
});

appRoutes.patch('/zones/:id', async (c) => {
  const tenant = c.get('tenant')!;
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM zones WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .first<Zone>();
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, zoneUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;
  const name = input.name ?? existing.name;
  const sort = input.sort ?? existing.sort;

  await c.env.DB.prepare('UPDATE zones SET name = ?, sort = ? WHERE id = ? AND tenant_id = ?')
    .bind(name, sort, id, tenant.id)
    .run();
  const zoneChanges: Record<string, { from: unknown; to: unknown }> = {};
  if (name !== existing.name) zoneChanges.name = { from: existing.name, to: name };
  if (sort !== existing.sort) zoneChanges.sort = { from: existing.sort, to: sort };
  if (Object.keys(zoneChanges).length > 0) {
    await writeAudit(c.env, {
      tenantId: tenant.id,
      userId: c.get('user')?.id ?? null,
      action: 'zone.update',
      target: `zone:${id}`,
      detail: { changes: zoneChanges },
    });
  }
  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM staff WHERE tenant_id = ? AND zone_id = ? AND active = 1',
  )
    .bind(tenant.id, id)
    .first<{ cnt: number }>();
  return c.json({ zone: { id, name, sort, staff_count: Number(countRow?.cnt ?? 0) } });
});

appRoutes.delete('/zones/:id', async (c) => {
  const tenant = c.get('tenant')!;
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT id, name FROM zones WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .first<{ id: string; name: string }>();
  if (!existing) return c.json({ error: 'not_found' }, 404);
  await c.env.DB.prepare('UPDATE staff SET zone_id = NULL WHERE tenant_id = ? AND zone_id = ?')
    .bind(tenant.id, id)
    .run();
  await c.env.DB.prepare('DELETE FROM zones WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .run();
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'zone.delete',
    target: `zone:${id}`,
    detail: { name: existing.name },
  });
  return c.json({ ok: true });
});

appRoutes.get('/team', async (c) => {
  const tenant = c.get('tenant')!;
  const rows = await c.env.DB.prepare(
    'SELECT id, email, name, role, active, staff_id, created_at FROM users WHERE tenant_id = ? ORDER BY created_at ASC, email ASC',
  )
    .bind(tenant.id)
    .all<AppTeamUser>();
  return c.json({ items: rows.results ?? [] });
});

appRoutes.post('/team', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const parsed = await parseJson(c, teamCreateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  const dup = await c.env.DB.prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
    .bind(input.email)
    .first<{ id: string }>();
  if (dup) return c.json({ error: 'email_exists' }, 409);

  if (input.staff_id) {
    const staff = await c.env.DB.prepare('SELECT id FROM staff WHERE id = ? AND tenant_id = ?')
      .bind(input.staff_id, tenant.id)
      .first<{ id: string }>();
    if (!staff) return c.json({ error: 'invalid_staff' }, 400);
  }

  const id = `us_${ulid()}`;
  const passwordHash = await hashPassword(input.password);
  try {
    await c.env.DB.prepare(
      'INSERT INTO users (id, tenant_id, email, password_hash, name, role, staff_id, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
    )
      .bind(
        id,
        tenant.id,
        input.email,
        passwordHash,
        input.name,
        input.role,
        input.staff_id ?? null,
      )
      .run();
  } catch (err) {
    if (err instanceof Error && /UNIQUE constraint failed: users\.email/i.test(err.message)) {
      return c.json({ error: 'email_exists' }, 409);
    }
    throw err;
  }
  const user = await c.env.DB.prepare(
    'SELECT id, email, name, role, active, staff_id, created_at FROM users WHERE id = ?',
  )
    .bind(id)
    .first<AppTeamUser>();
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'team.create',
    target: `user:${id}`,
    detail: { email: input.email, role: input.role, staff_id: input.staff_id ?? null },
  });
  return c.json({ user }, 201);
});

appRoutes.patch('/team/:id', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM users WHERE id = ? AND tenant_id = ?')
    .bind(id, tenant.id)
    .first<User>();
  if (!existing) return c.json({ error: 'not_found' }, 404);

  const parsed = await parseJson(c, teamUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  if (input.staff_id) {
    const staff = await c.env.DB.prepare('SELECT id FROM staff WHERE id = ? AND tenant_id = ?')
      .bind(input.staff_id, tenant.id)
      .first<{ id: string }>();
    if (!staff) return c.json({ error: 'invalid_staff' }, 400);
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const passwordChanged = input.password !== undefined;
  if (input.name !== undefined) {
    sets.push('name = ?');
    params.push(input.name);
  }
  if (passwordChanged) {
    sets.push('password_hash = ?');
    params.push(await hashPassword(input.password!));
  }
  if (input.active !== undefined) {
    sets.push('active = ?');
    params.push(input.active);
  }
  if (input.role !== undefined) {
    sets.push('role = ?');
    params.push(input.role);
  }
  if (input.staff_id !== undefined) {
    sets.push('staff_id = ?');
    params.push(input.staff_id);
  }
  if (sets.length > 0) {
    await c.env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ?`)
      .bind(...params, id, tenant.id)
      .run();
  }

  // 审计只记录变更字段名，不记录密码明文或哈希
  const changed: string[] = [];
  if (input.name !== undefined && input.name !== existing.name) changed.push('name');
  if (passwordChanged) changed.push('password');
  if (input.active !== undefined && input.active !== existing.active) changed.push('active');
  if (input.role !== undefined && input.role !== existing.role) changed.push('role');
  if (input.staff_id !== undefined && input.staff_id !== existing.staff_id) changed.push('staff_id');
  if (changed.length > 0) {
    await writeAudit(c.env, {
      tenantId: tenant.id,
      userId: c.get('user')?.id ?? null,
      action: 'team.update',
      target: `user:${id}`,
      detail: { changed },
    });
  }

  if (passwordChanged) {
    try {
      const version = await bumpSessionVersion(c.env, id);
      if (id === c.get('user').id) {
        await updateSessionVersion(c.env, c.get('sessionToken'), version);
      }
    } catch (err) {
      console.error('[app] session version bump failed:', err instanceof Error ? err.message : String(err));
    }
  }

  const user = await c.env.DB.prepare(
    'SELECT id, email, name, role, active, staff_id, created_at FROM users WHERE id = ?',
  )
    .bind(id)
    .first<AppTeamUser>();
  return c.json({ user });
});

appRoutes.get('/visits', async (c) => {
  const tenant = c.get('tenant')!;
  const body: AppVisitsResponse = await loadVisitsSummary(c.env, tenant.id);
  return c.json(body);
});

appRoutes.get('/billing', async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const invoices = await c.env.DB.prepare(
    'SELECT * FROM invoices WHERE tenant_id = ? ORDER BY created_at DESC, id DESC',
  )
    .bind(tenant.id)
    .all<Invoice>();
  const plans = await c.env.DB.prepare('SELECT * FROM plans ORDER BY price_month ASC').all<Plan>();
  const body: AppBillingResponse = {
    plan,
    tenant: {
      plan: tenant.plan,
      status: tenant.status,
      trial_ends_at: tenant.trial_ends_at,
      period_ends_at: tenant.period_ends_at,
    },
    invoices: invoices.results ?? [],
    plans: plans.results ?? [],
  };
  return c.json(body);
});

const INVOICE_CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function invoiceCode(): string {
  let out = '';
  while (out.length < 10) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    for (let i = 0; i < bytes.length && out.length < 10; i++) {
      if (bytes[i] < 252) out += INVOICE_CODE_CHARS[bytes[i] % INVOICE_CODE_CHARS.length];
    }
  }
  return `photo_${out}`;
}

appRoutes.post('/billing/renew', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const plan = c.get('plan')!;
  const rl = await consumeRateLimit(c.env, `rl:renew:${tenant.id}`, 10, 3600);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);
  const parsed = await parseJson(c, renewSchema);
  if (!parsed.ok) return parsed.response;
  const { cycle } = parsed.data;

  const now = Date.now();
  const currentEnd = tenant.period_ends_at ? parseDbTime(tenant.period_ends_at) : NaN;
  const base = Number.isFinite(currentEnd) && currentEnd > now ? currentEnd : now;
  const startDate = new Date(base);
  const endDate = cycle === 'month' ? addMonthsClamped(startDate, 1) : addYearsClamped(startDate, 1);
  const amount = cycle === 'month' ? plan.price_month : plan.price_year;

  let id = invoiceCode();
  for (let attempt = 0; ; attempt++) {
    try {
      await c.env.DB.prepare(
        'INSERT INTO invoices (id, tenant_id, plan_id, cycle, amount, period_start, period_end, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(
          id,
          tenant.id,
          plan.id,
          cycle,
          amount,
          startDate.toISOString(),
          endDate.toISOString(),
          'unpaid',
        )
        .run();
      break;
    } catch (err) {
      if (attempt < 4 && err instanceof Error && /UNIQUE constraint failed: invoices\.id/i.test(err.message)) {
        id = invoiceCode();
        continue;
      }
      throw err;
    }
  }
  const invoice = await c.env.DB.prepare('SELECT * FROM invoices WHERE id = ?')
    .bind(id)
    .first<Invoice>();
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'invoice.create',
    target: `invoice:${id}`,
    detail: {
      cycle,
      amount,
      period_start: startDate.toISOString(),
      period_end: endDate.toISOString(),
    },
  });
  const cycleLabel = cycle === 'month' ? '月付' : '年付';
  const orderNotice = `🧾 新订单：${tenant.name}（${tenant.slug}）续费${cycleLabel} ${amount} USDT，账单编号 ${id}，请到总控确认收款`;
  // 新订单仅通知平台绑定（tenant_id=''），不推给商家
  runInBackground(c, notifyTelegram(c.env, orderNotice));
  return c.json({ invoice }, 201);
});

function toTelegramBinding(row: {
  chat_id: string;
  username: string | null;
  first_name: string | null;
  status: string;
  fail_count: number;
  last_error: string | null;
  created_at: string;
  last_ok_at: string | null;
  unbound_at: string | null;
}): TelegramBinding {
  return {
    chat_id: row.chat_id,
    username: row.username,
    first_name: row.first_name,
    status: row.status,
    fail_count: Number(row.fail_count ?? 0),
    last_error: row.last_error,
    created_at: row.created_at,
    last_ok_at: row.last_ok_at,
    unbound_at: row.unbound_at,
  };
}

appRoutes.get('/telegram', async (c) => {
  const tenant = c.get('tenant')!;
  const configured = telegramConfigured(c.env);
  const botUsername = await getBotUsername(c.env);
  const rows = await listTenantBindings(c.env, tenant.id);
  const body: AppTelegramResponse = {
    configured,
    bot_username: botUsername,
    bindings: rows.map(toTelegramBinding),
  };
  return c.json(body);
});

appRoutes.post('/telegram/bind-link', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const user = c.get('user');
  const rl = await consumeRateLimit(c.env, `rl:tgbindlink:${tenant.id}`, 20, 3600);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);
  const botUsername = await getBotUsername(c.env);
  if (!botUsername) return c.json({ error: 'telegram_unavailable' }, 503);
  const { token, expires_in } = await createBindToken(c.env, tenant.id, user.id);
  const body: AppTelegramBindLinkResponse = {
    url: `https://t.me/${botUsername}?start=${token}`,
    expires_in,
  };
  return c.json(body);
});

appRoutes.post('/telegram/bind', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const rl = await consumeRateLimit(c.env, `rl:tgbind:${tenant.id}`, 10, 3600);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);
  const parsed = await parseJson(c, appTelegramBindSchema);
  if (!parsed.ok) return parsed.response;
  const chatId = parsed.data.chat_id;

  const shop = await loadShop(c.env, tenant);
  const shopName = shop.shop_name || tenant.name;
  const result = await sendTelegramMessage(
    c.env,
    chatId,
    `✅ 已绑定「${shopName}」相册通知`,
  );
  if (!result.ok) {
    return c.json(
      { error: 'telegram_send_failed', description: result.description || 'send_failed' },
      400,
    );
  }
  await upsertBinding(c.env, { tenantId: tenant.id, chatId });
  const row = await c.env.DB.prepare(
    'SELECT chat_id, username, first_name, status, fail_count, last_error, created_at, last_ok_at, unbound_at FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?',
  )
    .bind(tenant.id, chatId)
    .first<TelegramBinding>();
  const body: AppTelegramBindResponse = { ok: true, binding: row! };
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'telegram.bind',
    target: `telegram:${chatId}`,
    detail: { chat_id: chatId },
  });
  return c.json(body);
});

appRoutes.delete('/telegram/bindings/:chatId', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const chatId = c.req.param('chatId');
  await deleteBinding(c.env, tenant.id, chatId);
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'telegram.unbind',
    target: `telegram:${chatId}`,
    detail: { chat_id: chatId },
  });
  return c.json({ ok: true });
});

appRoutes.post('/telegram/test', requireRole('owner'), async (c) => {
  const tenant = c.get('tenant')!;
  const rl = await consumeRateLimit(c.env, `rl:tgtest:${tenant.id}`, 20, 3600);
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);
  const sent = await notifyTenant(c.env, tenant.id, '🔔 相册通知机器人测试消息');
  await writeAudit(c.env, {
    tenantId: tenant.id,
    userId: c.get('user')?.id ?? null,
    action: 'telegram.test_message',
    target: `tenant:${tenant.id}`,
    detail: { sent },
  });
  const body: AppTelegramTestResponse = { sent };
  return c.json(body);
});
