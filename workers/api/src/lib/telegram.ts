import type { Env } from '../env';

const DEFAULT_API_BASE = 'https://api.telegram.org';

export interface TelegramApiResult {
  ok: boolean;
  result?: unknown;
  description?: string;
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
    };
    if (res.ok && obj.ok !== false) {
      return { ok: true, result: obj.result, description: obj.description };
    }
    return {
      ok: false,
      result: obj.result,
      description: obj.description || `HTTP ${res.status}`,
    };
  } catch (err) {
    return { ok: false, description: err instanceof Error ? err.message : String(err) };
  }
}

export async function sendTelegramMessage(
  env: Env,
  chatId: string | number,
  text: string,
): Promise<boolean> {
  if (!telegramConfigured(env)) return false;
  try {
    const res = await callTelegramApi(env, 'sendMessage', {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    });
    if (!res.ok) {
      console.error('[telegram] sendMessage failed:', res.description);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[telegram] sendMessage error:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

export async function notifyTelegram(env: Env, text: string): Promise<number> {
  if (!telegramConfigured(env)) return 0;
  let chats: Array<{ chat_id: string }> = [];
  try {
    const rows = await env.DB.prepare('SELECT chat_id FROM telegram_chats').all<{ chat_id: string }>();
    chats = rows.results ?? [];
  } catch (err) {
    console.error('[telegram] load chats failed:', err instanceof Error ? err.message : String(err));
    return 0;
  }
  let sent = 0;
  for (const chat of chats) {
    try {
      const ok = await sendTelegramMessage(env, chat.chat_id, text);
      if (ok) sent++;
    } catch (err) {
      console.error('[telegram] notify failed:', err instanceof Error ? err.message : String(err));
    }
  }
  return sent;
}
