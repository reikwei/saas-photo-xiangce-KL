import {
  VISIT_RETENTION_DAYS,
  VISIT_SUMMARY_CACHE_TTL_SECONDS,
  VISIT_TOP_STAFF_LIMIT,
  VISIT_TREND_DAYS,
  ulid,
  type AppVisitsDay,
  type AppVisitsResponse,
  type AppVisitsTopStaff,
  type VisitEvent,
} from '@kl-album/shared';
import type { Env } from '../env';

const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SUMMARY_CACHE_ORIGIN = 'https://kl-album.internal';

export function mytDate(ms: number): string {
  return new Date(ms + MYT_OFFSET_MS).toISOString().slice(0, 10);
}

export function mytHourBucket(ms: number): string {
  const iso = new Date(ms + MYT_OFFSET_MS).toISOString();
  return `${iso.slice(0, 10)}-${iso.slice(11, 13)}`;
}

function addDays(date: string, days: number): string {
  const base = Date.parse(`${date}T00:00:00Z`);
  return new Date(base + days * DAY_MS).toISOString().slice(0, 10);
}

export async function hashIp(ip: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function recordVisit(
  env: Env,
  input: {
    tenantId: string;
    event: VisitEvent;
    staffId: string | null;
    ip: string;
    chan?: string | null;
    sid?: string | null;
    now?: number;
  },
): Promise<boolean> {
  const now = input.now ?? Date.now();
  const ipHash = await hashIp(input.ip);
  const hourBucket = mytHourBucket(now);
  const res = await env.DB.prepare(
    `INSERT OR IGNORE INTO visits (id, tenant_id, event_type, staff_id, ip_hash, chan, sid, hour_bucket)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      `v_${ulid()}`,
      input.tenantId,
      input.event,
      input.staffId,
      ipHash,
      input.chan ?? null,
      input.sid ?? null,
      hourBucket,
    )
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export interface VisitCronSummary {
  days: string[];
  aggregated: number;
  deleted: number;
}

export async function aggregateVisits(
  env: Env,
  now: number = Date.now(),
): Promise<VisitCronSummary> {
  const dayRows = await env.DB.prepare(
    'SELECT DISTINCT substr(hour_bucket, 1, 10) AS date FROM visits ORDER BY date ASC',
  ).all<{ date: string }>();
  const days = (dayRows.results ?? [])
    .map((row) => row.date)
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));

  let aggregated = 0;
  for (const day of days) {
    const res = await env.DB.prepare(
      `INSERT OR REPLACE INTO visit_daily (tenant_id, date, home_pv, detail_pv, uv)
       SELECT tenant_id, substr(hour_bucket, 1, 10) AS date,
         SUM(CASE WHEN event_type = 'home_view' THEN 1 ELSE 0 END) AS home_pv,
         SUM(CASE WHEN event_type = 'detail_view' THEN 1 ELSE 0 END) AS detail_pv,
         COUNT(DISTINCT ip_hash) AS uv
       FROM visits
       WHERE substr(hour_bucket, 1, 10) = ?
       GROUP BY tenant_id`,
    )
      .bind(day)
      .run();
    aggregated += res.meta?.changes ?? 0;
  }

  const cutoff = mytDate(now - (VISIT_RETENTION_DAYS - 1) * DAY_MS);
  const deleted = await env.DB.prepare(
    'DELETE FROM visits WHERE substr(hour_bucket, 1, 10) < ?',
  )
    .bind(cutoff)
    .run();

  return { days, aggregated, deleted: deleted.meta?.changes ?? 0 };
}

interface CachedVisitsSummary {
  as_of: string;
  total: { home_view: number; detail_view: number };
  trend: AppVisitsDay[];
  top_staff: Array<{ staff_id: string; views: number }>;
}

function getDefaultCache(): Cache | null {
  try {
    if (typeof caches !== 'undefined' && caches.default) return caches.default;
  } catch {
    // Cache API unavailable (e.g. some local runtimes)
  }
  return null;
}

function emptyDay(date: string): AppVisitsDay {
  return { date, home_view: 0, detail_view: 0, uv: 0 };
}

async function loadHistoricalSummary(
  env: Env,
  tenantId: string,
  today: string,
  start15: string,
): Promise<CachedVisitsSummary> {
  const cache = getDefaultCache();
  const cacheKey = new Request(
    `${SUMMARY_CACHE_ORIGIN}/visits-summary/${encodeURIComponent(tenantId)}/${today}`,
    { method: 'GET' },
  );
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const cached = (await hit.json()) as CachedVisitsSummary;
        if (
          cached &&
          cached.as_of === today &&
          cached.total &&
          Array.isArray(cached.trend) &&
          Array.isArray(cached.top_staff)
        ) {
          return cached;
        }
      }
    } catch {
      // ignore cache read errors
    }
  }

  const [totalRow, trendRows, staffRows] = await Promise.all([
    env.DB.prepare(
      `SELECT COALESCE(SUM(home_pv), 0) AS home_view, COALESCE(SUM(detail_pv), 0) AS detail_view
       FROM visit_daily WHERE tenant_id = ? AND date < ?`,
    )
      .bind(tenantId, today)
      .first<{ home_view: number; detail_view: number }>(),
    env.DB.prepare(
      `SELECT date, home_pv, detail_pv, uv FROM visit_daily
       WHERE tenant_id = ? AND date >= ? AND date < ? ORDER BY date ASC`,
    )
      .bind(tenantId, start15, today)
      .all<{ date: string; home_pv: number; detail_pv: number; uv: number }>(),
    env.DB.prepare(
      `SELECT staff_id, COUNT(*) AS cnt FROM visits
       WHERE tenant_id = ? AND event_type = 'detail_view' AND staff_id IS NOT NULL
         AND hour_bucket >= ? AND hour_bucket < ?
       GROUP BY staff_id`,
    )
      .bind(tenantId, start15, today)
      .all<{ staff_id: string; cnt: number }>(),
  ]);

  const trendMap = new Map<string, AppVisitsDay>();
  for (let i = VISIT_TREND_DAYS - 1; i >= 1; i--) {
    const date = addDays(today, -i);
    trendMap.set(date, emptyDay(date));
  }
  for (const row of trendRows.results ?? []) {
    const entry = trendMap.get(row.date);
    if (!entry) continue;
    entry.home_view = Number(row.home_pv ?? 0);
    entry.detail_view = Number(row.detail_pv ?? 0);
    entry.uv = Number(row.uv ?? 0);
  }

  const summary: CachedVisitsSummary = {
    as_of: today,
    total: {
      home_view: Number(totalRow?.home_view ?? 0),
      detail_view: Number(totalRow?.detail_view ?? 0),
    },
    trend: Array.from(trendMap.values()),
    top_staff: (staffRows.results ?? []).map((row) => ({
      staff_id: row.staff_id,
      views: Number(row.cnt ?? 0),
    })),
  };

  if (cache) {
    try {
      await cache.put(
        cacheKey,
        new Response(JSON.stringify(summary), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=UTF-8',
            'Cache-Control': `public, max-age=${VISIT_SUMMARY_CACHE_TTL_SECONDS}`,
          },
        }),
      );
    } catch {
      // ignore cache write errors
    }
  }
  return summary;
}

export async function loadVisitsSummary(
  env: Env,
  tenantId: string,
  now: number = Date.now(),
): Promise<AppVisitsResponse> {
  const today = mytDate(now);
  const tomorrow = addDays(today, 1);
  const start15 = addDays(today, -(VISIT_TREND_DAYS - 1));
  const historical = await loadHistoricalSummary(env, tenantId, today, start15);

  const [todayRow, todayStaffRows] = await Promise.all([
    env.DB.prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN event_type = 'home_view' THEN 1 ELSE 0 END), 0) AS home_view,
         COALESCE(SUM(CASE WHEN event_type = 'detail_view' THEN 1 ELSE 0 END), 0) AS detail_view,
         COUNT(DISTINCT ip_hash) AS uv
       FROM visits
       WHERE tenant_id = ? AND hour_bucket >= ? AND hour_bucket < ?`,
    )
      .bind(tenantId, today, tomorrow)
      .first<{ home_view: number; detail_view: number; uv: number }>(),
    env.DB.prepare(
      `SELECT staff_id, COUNT(*) AS cnt FROM visits
       WHERE tenant_id = ? AND event_type = 'detail_view' AND staff_id IS NOT NULL
         AND hour_bucket >= ? AND hour_bucket < ?
       GROUP BY staff_id`,
    )
      .bind(tenantId, today, tomorrow)
      .all<{ staff_id: string; cnt: number }>(),
  ]);

  const todayDay: AppVisitsDay = {
    date: today,
    home_view: Number(todayRow?.home_view ?? 0),
    detail_view: Number(todayRow?.detail_view ?? 0),
    uv: Number(todayRow?.uv ?? 0),
  };

  const total = {
    home_view: historical.total.home_view + todayDay.home_view,
    detail_view: historical.total.detail_view + todayDay.detail_view,
    all: 0,
  };
  total.all = total.home_view + total.detail_view;

  const trend = [...historical.trend, todayDay];

  const staffMap = new Map<string, number>();
  for (const row of historical.top_staff) staffMap.set(row.staff_id, row.views);
  for (const row of todayStaffRows.results ?? []) {
    staffMap.set(row.staff_id, (staffMap.get(row.staff_id) ?? 0) + Number(row.cnt ?? 0));
  }
  const ranked = Array.from(staffMap.entries())
    .filter(([, views]) => views > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, VISIT_TOP_STAFF_LIMIT);

  const topStaff: AppVisitsTopStaff[] = [];
  if (ranked.length > 0) {
    const staffRows = await env.DB.prepare(
      'SELECT id, code, name FROM staff WHERE tenant_id = ?',
    )
      .bind(tenantId)
      .all<{ id: string; code: string; name: string | null }>();
    const staffById = new Map((staffRows.results ?? []).map((s) => [s.id, s]));
    for (const [staffId, views] of ranked) {
      const staff = staffById.get(staffId);
      topStaff.push({
        staff_id: staffId,
        code: staff?.code ?? '',
        name: staff?.name ?? null,
        views,
      });
    }
  }

  return {
    today: todayDay,
    total,
    trend,
    top_staff: topStaff,
    updated_at: new Date(now).toISOString(),
  };
}
