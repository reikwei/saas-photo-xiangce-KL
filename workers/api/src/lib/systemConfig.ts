import type { Env } from '../env';
import { isProductionEnv } from './env';

export const BASIC_AUTH_USERNAME_KEY = 'basic_auth_username';
export const BASIC_AUTH_PASSWORD_HASH_KEY = 'basic_auth_password_hash';
export const BASIC_AUTH_ENABLED_KEY = 'basic_auth_enabled';
export const TGALL_PASSWORD_KEY = 'tgall_password';
export const TGALL_ENABLED_KEY = 'tgall_enabled';
export const TG_CHANNEL_ID_KEY = 'tg_channel_id';
export const TELEGRAM_SUBSCRIBE_CODE_KEY = 'telegram_subscribe_code';
export const TGALL_DEFAULT_PASSWORD = '1234';

export interface TgallSettings {
  enabled: boolean;
  password: string;
  channelId: string;
  /** 数据库中是否已保存有效的 4 位密码（否则使用默认密码 1234） */
  hasPassword?: boolean;
  loadError?: boolean;
}

export interface BasicAuthSettings {
  username: string;
  passwordHash: string;
  enabled: boolean;
  loadError?: boolean;
}

export interface BasicAuthStatus {
  enabled: boolean;
  username: string;
  has_password: boolean;
  enforced: boolean;
}

export async function loadBasicAuthSettings(env: Env): Promise<BasicAuthSettings> {
  try {
    const rows = await env.DB.prepare(
      "SELECT key, value FROM platform_settings WHERE key IN (?, ?, ?)",
    )
      .bind(BASIC_AUTH_USERNAME_KEY, BASIC_AUTH_PASSWORD_HASH_KEY, BASIC_AUTH_ENABLED_KEY)
      .all<{ key: string; value: string }>();
    const map = new Map<string, string>();
    for (const row of rows.results ?? []) map.set(row.key, row.value);
    return {
      username: (map.get(BASIC_AUTH_USERNAME_KEY) ?? '').trim(),
      passwordHash: (map.get(BASIC_AUTH_PASSWORD_HASH_KEY) ?? '').trim(),
      enabled: map.get(BASIC_AUTH_ENABLED_KEY) === '1',
    };
  } catch {
    return { username: '', passwordHash: '', enabled: false, loadError: true };
  }
}

export function isBasicAuthEnforced(settings: BasicAuthSettings, env: Env, hostname: string): boolean {
  const production = isProductionEnv(env, hostname);
  if (settings.loadError) return production;
  // 生产环境即使未配置账号密码（或读取失败）也强制拦截，避免 fail-open
  if (!settings.username || !settings.passwordHash) return production;
  return settings.enabled || production;
}

export function toBasicAuthStatus(
  settings: BasicAuthSettings,
  env: Env,
  hostname: string,
): BasicAuthStatus {
  return {
    enabled: settings.enabled,
    username: settings.username,
    has_password: Boolean(settings.passwordHash),
    enforced: isBasicAuthEnforced(settings, env, hostname),
  };
}

export async function loadTgallSettings(env: Env): Promise<TgallSettings> {
  try {
    const rows = await env.DB.prepare(
      'SELECT key, value FROM platform_settings WHERE key IN (?, ?, ?)',
    )
      .bind(TGALL_PASSWORD_KEY, TGALL_ENABLED_KEY, TG_CHANNEL_ID_KEY)
      .all<{ key: string; value: string }>();
    const map = new Map<string, string>();
    for (const row of rows.results ?? []) map.set(row.key, row.value);
    const rawPassword = (map.get(TGALL_PASSWORD_KEY) ?? '').trim();
    const validPassword = /^\d{4}$/.test(rawPassword);
    return {
      enabled: map.get(TGALL_ENABLED_KEY) !== '0',
      password: validPassword ? rawPassword : TGALL_DEFAULT_PASSWORD,
      channelId: (map.get(TG_CHANNEL_ID_KEY) ?? '').trim(),
      hasPassword: validPassword,
    };
  } catch {
    // 读取失败时 fail-closed：标记 loadError，由调用方拒绝解锁等敏感操作
    return { enabled: true, password: '', channelId: '', hasPassword: false, loadError: true };
  }
}

export async function loadTelegramSubscribeCode(env: Env): Promise<string | null> {
  try {
    const row = await env.DB.prepare('SELECT value FROM platform_settings WHERE key = ?')
      .bind(TELEGRAM_SUBSCRIBE_CODE_KEY)
      .first<{ value: string }>();
    const value = (row?.value ?? '').trim();
    return value || null;
  } catch {
    return null;
  }
}

export async function ensureTelegramSubscribeCode(env: Env): Promise<string> {
  const existing = await loadTelegramSubscribeCode(env);
  if (existing) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  let code = '';
  for (let i = 0; i < bytes.length; i++) code += bytes[i].toString(16).padStart(2, '0');
  await savePlatformSetting(env, TELEGRAM_SUBSCRIBE_CODE_KEY, code);
  return code;
}

export async function savePlatformSetting(env: Env, key: string, value: string): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
  )
    .bind(key, value)
    .run();
}
