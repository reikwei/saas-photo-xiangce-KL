import {
  TELEGRAM_BIND_TTL_SECONDS,
  TELEGRAM_BOT_USERNAME_CACHE_TTL_SECONDS,
  TELEGRAM_UNBIND_FAILURES,
  ulid,
} from '@kl-album/shared';
import type { Env } from '../env';
import { appBaseUrl } from './cf';

const DEFAULT_API_BASE = 'https://api.telegram.org';
const BOT_USERNAME_CACHE_KEY = 'tg:bot_username';
const BIND_TOKEN_PREFIX = 'tg:bind:';
export const WEBHOOK_SECRET_MARKER_KEY = 'tg:webhook_secret_registered';

export interface TelegramSendResult {
  ok: boolean;
  error_code?: number;
  description?: string;
}

export interface TelegramApiResult extends TelegramSendResult {
  result?: unknown;
}

export interface TelegramBindingRow {
  id: string;
  tenant_id: string;
  chat_id: string;
  username: string | null;
  first_name: string | null;
  status: string;
  fail_count: number;
  last_error: string | null;
  created_at: string;
  last_ok_at: string | null;
  unbound_at: string | null;
}

export function telegramToken(env: Env): string {
  return (env.TELEGRAM_TZ_BOT_KEY ?? '').trim();
}

export function telegramConfigured(env: Env): boolean {
  return telegramToken(env).length > 0;
}

export function telegramApiBase(env: Env): string {
  return (env.TELEGRAM_API_BASE || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
}

export function timingSafeEqual(a: string, b: string): boolean {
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

export async function registerTelegramWebhook(env: Env, secret: string): Promise<TelegramApiResult> {
  return callTelegramApi(env, 'setWebhook', {
    url: `${appBaseUrl(env)}/api/telegram/webhook`,
    allowed_updates: ['message'],
    secret_token: secret,
  });
}

export async function callTelegramApi(
  env: Env,
  method: string,
  payload: Record<string, unknown>,
): Promise<TelegramApiResult> {
  const token = telegramToken(env);
  if (!token) return { ok: false, description: 'not_configured' };
  try {
    const res = await fetch(`${telegramApiBase(env)}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    const obj = (data && typeof data === 'object' ? data : {}) as {
      ok?: boolean;
      result?: unknown;
      description?: string;
      error_code?: number;
    };
    if (res.ok && obj.ok !== false) {
      return { ok: true, result: obj.result, description: obj.description };
    }
    return {
      ok: false,
      result: obj.result,
      description: obj.description || `HTTP ${res.status}`,
      ...(typeof obj.error_code === 'number' ? { error_code: obj.error_code } : {}),
    };
  } catch (err) {
    return { ok: false, description: err instanceof Error ? err.message : String(err) };
  }
}

export async function sendTelegramMessage(
  env: Env,
  chatId: string | number,
  text: string,
  options?: { parse_mode?: 'HTML'; reply_markup?: Record<string, unknown> },
): Promise<TelegramSendResult> {
  if (!telegramConfigured(env)) return { ok: false, description: 'not_configured' };
  try {
    const res = await callTelegramApi(env, 'sendMessage', {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      ...(options?.parse_mode ? { parse_mode: options.parse_mode } : {}),
      ...(options?.reply_markup ? { reply_markup: options.reply_markup } : {}),
    });
    if (!res.ok) {
      console.error('[telegram] sendMessage failed:', res.description);
      return {
        ok: false,
        ...(res.error_code !== undefined ? { error_code: res.error_code } : {}),
        description: res.description,
      };
    }
    return { ok: true };
  } catch (err) {
    const description = err instanceof Error ? err.message : String(err);
    console.error('[telegram] sendMessage error:', description);
    return { ok: false, description };
  }
}

async function recordBindingResult(
  env: Env,
  binding: TelegramBindingRow,
  result: TelegramSendResult,
): Promise<void> {
  try {
    if (result.ok) {
      await env.DB.prepare(
        'UPDATE telegram_bindings SET fail_count = 0, last_error = NULL, last_ok_at = ? WHERE id = ?',
      )
        .bind(new Date().toISOString(), binding.id)
        .run();
      return;
    }
    const failCount = Number(binding.fail_count ?? 0) + 1;
    const lastError = (result.description || `error_${result.error_code ?? 'unknown'}`).slice(0, 500);
    if (failCount >= TELEGRAM_UNBIND_FAILURES) {
      await env.DB.prepare(
        "UPDATE telegram_bindings SET fail_count = ?, last_error = ?, status = 'unbound', unbound_at = ? WHERE id = ?",
      )
        .bind(failCount, lastError, new Date().toISOString(), binding.id)
        .run();
    } else {
      await env.DB.prepare(
        'UPDATE telegram_bindings SET fail_count = ?, last_error = ? WHERE id = ?',
      )
        .bind(failCount, lastError, binding.id)
        .run();
    }
  } catch (err) {
    console.error('[telegram] update binding failed:', err instanceof Error ? err.message : String(err));
  }
}

async function sendToBindings(
  env: Env,
  bindings: TelegramBindingRow[],
  text: string,
): Promise<number> {
  if (!telegramConfigured(env)) return 0;
  let sent = 0;
  for (const binding of bindings) {
    try {
      const result = await sendTelegramMessage(env, binding.chat_id, text);
      await recordBindingResult(env, binding, result);
      if (result.ok) sent++;
    } catch (err) {
      console.error('[telegram] notify failed:', err instanceof Error ? err.message : String(err));
    }
  }
  return sent;
}

async function loadActiveBindings(env: Env, tenantId: string): Promise<TelegramBindingRow[]> {
  try {
    const rows = await env.DB.prepare(
      "SELECT * FROM telegram_bindings WHERE tenant_id = ? AND status = 'active' ORDER BY created_at ASC, id ASC",
    )
      .bind(tenantId)
      .all<TelegramBindingRow>();
    return rows.results ?? [];
  } catch (err) {
    console.error('[telegram] load bindings failed:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

export async function notifyTelegram(env: Env, text: string): Promise<number> {
  if (!telegramConfigured(env)) return 0;
  const bindings = await loadActiveBindings(env, '');
  return sendToBindings(env, bindings, text);
}

export async function notifyTenant(env: Env, tenantId: string, text: string): Promise<number> {
  if (!telegramConfigured(env)) return 0;
  if (!tenantId) return 0;
  const bindings = await loadActiveBindings(env, tenantId);
  return sendToBindings(env, bindings, text);
}

export async function getBotUsername(env: Env): Promise<string | null> {
  if (!telegramConfigured(env)) return null;
  try {
    const cached = await env.KV.get(BOT_USERNAME_CACHE_KEY);
    if (cached) return cached;
  } catch {
    // ignore KV read errors
  }
  const res = await callTelegramApi(env, 'getMe', {});
  if (!res.ok) return null;
  const result = (res.result && typeof res.result === 'object' ? res.result : {}) as {
    username?: unknown;
  };
  const username = typeof result.username === 'string' && result.username.trim() ? result.username.trim() : null;
  if (!username) return null;
  try {
    await env.KV.put(BOT_USERNAME_CACHE_KEY, username, {
      expirationTtl: TELEGRAM_BOT_USERNAME_CACHE_TTL_SECONDS,
    });
  } catch {
    // ignore KV write errors
  }
  return username;
}

export function generateBindToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return hex;
}

export async function createBindToken(
  env: Env,
  tenantId: string,
  userId: string,
): Promise<{ token: string; expires_in: number }> {
  const token = generateBindToken();
  await env.KV.put(
    `${BIND_TOKEN_PREFIX}${token}`,
    JSON.stringify({ tenantId, userId }),
    { expirationTtl: TELEGRAM_BIND_TTL_SECONDS },
  );
  return { token, expires_in: TELEGRAM_BIND_TTL_SECONDS };
}

export async function readBindToken(
  env: Env,
  token: string,
): Promise<{ tenantId: string; userId: string } | null> {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  try {
    const raw = await env.KV.get(`${BIND_TOKEN_PREFIX}${token}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { tenantId?: unknown; userId?: unknown };
    if (typeof parsed?.tenantId !== 'string' || !parsed.tenantId) return null;
    return {
      tenantId: parsed.tenantId,
      userId: typeof parsed.userId === 'string' ? parsed.userId : '',
    };
  } catch {
    return null;
  }
}

export async function upsertBinding(
  env: Env,
  input: {
    tenantId: string;
    chatId: string;
    username?: string | null;
    firstName?: string | null;
  },
): Promise<void> {
  const id = `tb_${ulid()}`;
  await env.DB.prepare(
    `INSERT INTO telegram_bindings (id, tenant_id, chat_id, username, first_name, status, fail_count, last_error, created_at)
     VALUES (?, ?, ?, ?, ?, 'active', 0, NULL, datetime('now'))
     ON CONFLICT(tenant_id, chat_id) DO UPDATE SET
       username = COALESCE(excluded.username, telegram_bindings.username),
       first_name = COALESCE(excluded.first_name, telegram_bindings.first_name),
       status = 'active',
       fail_count = 0,
       last_error = NULL,
       unbound_at = NULL`,
  )
    .bind(id, input.tenantId, input.chatId, input.username ?? null, input.firstName ?? null)
    .run();
}

export async function deleteBindToken(env: Env, token: string): Promise<void> {
  try {
    await env.KV.delete(`${BIND_TOKEN_PREFIX}${token}`);
  } catch {
    // ignore KV failures after a successful bind
  }
}

export async function unsubscribePlatformBinding(env: Env, chatId: string): Promise<number> {
  const res = await env.DB.prepare(
    "UPDATE telegram_bindings SET status = 'unbound', unbound_at = ?, fail_count = 0, last_error = NULL WHERE tenant_id = '' AND chat_id = ? AND status = 'active'",
  )
    .bind(new Date().toISOString(), chatId)
    .run();
  return res.meta?.changes ?? 0;
}

export async function deleteTenantBindingsForChat(env: Env, chatId: string): Promise<number> {
  const res = await env.DB.prepare(
    "DELETE FROM telegram_bindings WHERE chat_id = ? AND tenant_id != ''",
  )
    .bind(chatId)
    .run();
  return res.meta?.changes ?? 0;
}

export async function deleteBinding(env: Env, tenantId: string, chatId: string): Promise<number> {
  const res = await env.DB.prepare(
    'DELETE FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?',
  )
    .bind(tenantId, chatId)
    .run();
  return res.meta?.changes ?? 0;
}

export async function listTenantBindings(env: Env, tenantId: string): Promise<TelegramBindingRow[]> {
  const rows = await env.DB.prepare(
    'SELECT * FROM telegram_bindings WHERE tenant_id = ? ORDER BY created_at ASC, id ASC',
  )
    .bind(tenantId)
    .all<TelegramBindingRow>();
  return rows.results ?? [];
}

export async function listPlatformBindings(env: Env): Promise<TelegramBindingRow[]> {
  const rows = await env.DB.prepare(
    "SELECT * FROM telegram_bindings WHERE tenant_id = '' ORDER BY created_at ASC, chat_id ASC",
  ).all<TelegramBindingRow>();
  return rows.results ?? [];
}
