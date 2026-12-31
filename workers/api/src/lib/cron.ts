import {
  BACKUP_RETENTION_DAYS,
  GRACE_DAYS,
  REMINDER_DAYS,
  parseDbTime,
  type Tenant,
} from '@kl-album/shared';
import type { Env } from '../env';
import { writeAudit } from './audit';
import { encryptBackupPayload } from './backup';
import { mytDate } from './time';
import {
  WEBHOOK_SECRET_MARKER_KEY,
  notifyTelegram,
  notifyTenant,
  registerTelegramWebhook,
  telegramConfigured,
} from './telegram';
import { aggregateVisits, type VisitCronSummary } from './visits';

export const HOURLY_CRON = '0 * * * *';
export const DAILY_CRON = '0 18 * * *';

const DAY_MS = 24 * 60 * 60 * 1000;
const BACKUP_BATCH_SIZE = 500;
const BACKUP_PREFIX = 'backups/';
const BACKUP_KEY_RE = /^backups\/kl-album-(\d{4}-\d{2}-\d{2})\.json$/;

const BACKUP_TABLES: Array<{ name: string; columns?: string[] }> = [
  { name: 'tenants' },
  {
    name: 'users',
    columns: ['id', 'tenant_id', 'email', 'name', 'role', 'staff_id', 'active', 'created_at'],
  },
  { name: 'zones' },
  { name: 'staff' },
  { name: 'media' },
  { name: 'shop_settings' },
  { name: 'channels' },
  { name: 'plans' },
  { name: 'invoices' },
  { name: 'leads' },
  { name: 'audit_logs' },
  { name: 'telegram_chats' },
  { name: 'telegram_bindings' },
];

export interface CronSummary {
  ran_at: string;
  date: string;
  reminders: Array<{
    tenant_id: string;
    slug: string;
    days: number;
    date: string;
    sent_platform: number;
    sent_tenant: number;
  }>;
  suspended: Array<{
    tenant_id: string;
    slug: string;
    date: string;
    sent_platform: number;
    sent_tenant: number;
  }>;
  backup: {
    key: string;
    size: number;
    counts: Record<string, number>;
    deleted: string[];
  } | null;
  errors: string[];
}

export { mytDate };

export function mytDaysBetween(fromMs: number, toMs: number): number {
  const from = Date.parse(`${mytDate(fromMs)}T00:00:00Z`);
  const to = Date.parse(`${mytDate(toMs)}T00:00:00Z`);
  return Math.round((to - from) / DAY_MS);
}

function tenantExpiry(tenant: Tenant): number {
  const raw =
    tenant.status === 'trial' ? (tenant.trial_ends_at ?? tenant.period_ends_at) : tenant.period_ends_at;
  return parseDbTime(raw ?? null);
}

async function runRemindersAndSuspend(
  env: Env,
  now: number,
  summary: CronSummary,
): Promise<void> {
  const rows = await env.DB.prepare(
    "SELECT * FROM tenants WHERE status IN ('trial', 'active') ORDER BY created_at ASC, id ASC",
  ).all<Tenant>();
  const tenants = rows.results ?? [];

  for (const tenant of tenants) {
    const expiry = tenantExpiry(tenant);
    if (!Number.isFinite(expiry)) continue;
    const date = mytDate(expiry);
    const daysLeft = mytDaysBetween(now, expiry);

    if ((REMINDER_DAYS as readonly number[]).includes(daysLeft)) {
      const kvKey = `remind:${tenant.id}:${date}:${daysLeft}`;
      let alreadySent = false;
      try {
        alreadySent = (await env.KV.get(kvKey)) !== null;
      } catch {
        alreadySent = false;
      }
      if (!alreadySent) {
        const platformText = `⏰ 到期提醒：${tenant.name}（${tenant.slug}）将于 ${date} 到期（剩余 ${daysLeft} 天，当前套餐 ${tenant.plan}）`;
        const tenantText = `⏰ 到期提醒：您的相册「${tenant.name}」将于 ${date} 到期（剩余 ${daysLeft} 天），请及时续费以免影响展示。`;
        const sentPlatform = await notifyTelegram(env, platformText);
        const sentTenant = await notifyTenant(env, tenant.id, tenantText);
        try {
          await env.KV.put(kvKey, '1', { expirationTtl: 30 * DAY_MS / 1000 });
        } catch (err) {
          summary.errors.push(`reminder kv put ${tenant.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
        await writeAudit(env, {
          tenantId: tenant.id,
          userId: null,
          action: 'reminder.sent',
          target: `tenant:${tenant.id}`,
          detail: {
            days: daysLeft,
            date,
            plan: tenant.plan,
            sent_platform: sentPlatform,
            sent_tenant: sentTenant,
          },
        });
        summary.reminders.push({
          tenant_id: tenant.id,
          slug: tenant.slug,
          days: daysLeft,
          date,
          sent_platform: sentPlatform,
          sent_tenant: sentTenant,
        });
      }
    }

    if (expiry + GRACE_DAYS * DAY_MS < now) {
      const res = await env.DB.prepare(
        "UPDATE tenants SET status = 'suspended' WHERE id = ? AND status IN ('trial', 'active')",
      )
        .bind(tenant.id)
        .run();
      if ((res.meta?.changes ?? 0) > 0) {
        const platformText = `⛔ 已自动停用：${tenant.name}（${tenant.slug}），到期日 ${date}，宽限期已过`;
        const tenantText = `⛔ 相册已暂停：您的相册「${tenant.name}」已于 ${date} 到期且宽限期已过，已自动暂停展示。续费后请联系平台恢复。`;
        const sentPlatform = await notifyTelegram(env, platformText);
        const sentTenant = await notifyTenant(env, tenant.id, tenantText);
        await writeAudit(env, {
          tenantId: tenant.id,
          userId: null,
          action: 'tenant.auto_suspend',
          target: `tenant:${tenant.id}`,
          detail: {
            date,
            previous_status: tenant.status,
            sent_platform: sentPlatform,
            sent_tenant: sentTenant,
          },
        });
        summary.suspended.push({
          tenant_id: tenant.id,
          slug: tenant.slug,
          date,
          sent_platform: sentPlatform,
          sent_tenant: sentTenant,
        });
      }
    }
  }
}

async function fetchTableRows(
  env: Env,
  table: { name: string; columns?: string[] },
): Promise<unknown[]> {
  const select = table.columns ? table.columns.join(', ') : '*';
  const rows: unknown[] = [];
  let offset = 0;
  for (;;) {
    const res = await env.DB.prepare(
      `SELECT ${select} FROM ${table.name} LIMIT ? OFFSET ?`,
    )
      .bind(BACKUP_BATCH_SIZE, offset)
      .all<Record<string, unknown>>();
    const batch = res.results ?? [];
    rows.push(...batch);
    if (batch.length < BACKUP_BATCH_SIZE) break;
    offset += BACKUP_BATCH_SIZE;
  }
  return rows;
}

async function runBackup(
  env: Env,
  now: number,
  summary: CronSummary,
): Promise<void> {
  const date = mytDate(now);
  const key = `${BACKUP_PREFIX}kl-album-${date}.json`;
  const tables: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};
  for (const table of BACKUP_TABLES) {
    try {
      const rows = await fetchTableRows(env, table);
      tables[table.name] = rows;
      counts[table.name] = rows.length;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      summary.errors.push(`backup table ${table.name}: ${message}`);
      tables[table.name] = [];
      counts[table.name] = 0;
    }
  }
  const payload = {
    generated_at: new Date(now).toISOString(),
    date,
    tables,
    counts,
  };
  const plaintext = JSON.stringify(payload);
  const encryptionKey = (env.BACKUP_ENCRYPTION_KEY ?? '').trim();
  const body = encryptionKey ? await encryptBackupPayload(encryptionKey, plaintext) : plaintext;
  const size = new TextEncoder().encode(body).byteLength;
  await env.BACKUP_BUCKET.put(key, body, {
    httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
  });

  const keys: string[] = [];
  let cursor: string | undefined;
  for (;;) {
    const listed = await env.BACKUP_BUCKET.list({ prefix: BACKUP_PREFIX, ...(cursor ? { cursor } : {}) });
    for (const obj of listed.objects) keys.push(obj.key);
    if (!listed.truncated) break;
    cursor = listed.cursor;
    if (!cursor) break;
  }
  const dated = keys
    .map((k) => ({ key: k, date: BACKUP_KEY_RE.exec(k)?.[1] ?? null }))
    .filter((entry): entry is { key: string; date: string } => entry.date !== null)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.key < b.key ? 1 : -1));
  const keep = new Set(dated.slice(0, BACKUP_RETENTION_DAYS).map((entry) => entry.key));
  const deleted = dated.filter((entry) => !keep.has(entry.key)).map((entry) => entry.key);
  for (const oldKey of deleted) {
    await env.BACKUP_BUCKET.delete(oldKey);
  }

  await writeAudit(env, {
    tenantId: null,
    userId: null,
    action: 'system.backup',
    target: `backup:${key}`,
    detail: { key, size, counts, deleted },
  });
  summary.backup = { key, size, counts, deleted };
}

async function ensureTelegramWebhook(env: Env, summary: CronSummary): Promise<void> {
  const secret = (env.TELEGRAM_WEBHOOK_SECRET ?? '').trim();
  if (!secret || !telegramConfigured(env)) return;
  try {
    const res = await registerTelegramWebhook(env, secret);
    if (!res.ok) {
      summary.errors.push(`telegram webhook: ${res.description || 'setWebhook failed'}`);
      return;
    }
    await env.KV.put(WEBHOOK_SECRET_MARKER_KEY, '1');
  } catch (err) {
    summary.errors.push(`telegram webhook: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export interface HourlySummary {
  ran_at: string;
  visits: VisitCronSummary;
  errors: string[];
}

export async function runHourly(env: Env, now: number = Date.now()): Promise<HourlySummary> {
  const summary: HourlySummary = {
    ran_at: new Date(now).toISOString(),
    visits: { days: [], aggregated: 0, deleted: 0 },
    errors: [],
  };
  try {
    summary.visits = await aggregateVisits(env, now);
  } catch (err) {
    summary.errors.push(`visits: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    // 清理已过期的限流/计数行（rate_limits.expires_at 为毫秒时间戳）
    await env.DB.prepare('DELETE FROM rate_limits WHERE expires_at <= ?').bind(now).run();
  } catch (err) {
    summary.errors.push(`rate_limits prune: ${err instanceof Error ? err.message : String(err)}`);
  }
  return summary;
}

export async function runScheduled(env: Env, now: number = Date.now()): Promise<CronSummary> {
  const summary: CronSummary = {
    ran_at: new Date(now).toISOString(),
    date: mytDate(now),
    reminders: [],
    suspended: [],
    backup: null,
    errors: [],
  };
  await ensureTelegramWebhook(env, summary);
  try {
    await runRemindersAndSuspend(env, now, summary);
  } catch (err) {
    summary.errors.push(`reminders: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    await runBackup(env, now, summary);
  } catch (err) {
    summary.errors.push(`backup: ${err instanceof Error ? err.message : String(err)}`);
  }
  return summary;
}
