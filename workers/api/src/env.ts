import type { Plan, SessionUser, Tenant } from '@kl-album/shared';

export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
  BACKUP_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  ENVIRONMENT?: string;
  MEDIA_BASE_URL?: string;
  CF_API_TOKEN?: string;
  CF_ZONE_ID?: string;
  CF_ACCOUNT_ID?: string;
  CF_WORKER_NAME?: string;
  CF_API_BASE?: string;
  APP_BASE_URL?: string;
  ALBUM_BASE_DOMAIN?: string;
  MAIL_FROM?: string;
  RESEND_API_KEY?: string;
  TELEGRAM_TZ_BOT_KEY?: string;
  TELEGRAM_API_BASE?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  BACKUP_ENCRYPTION_KEY?: string;
}

export interface AppVariables {
  user: SessionUser;
  tenant: Tenant | null;
  plan: Plan | null;
  sessionToken: string;
  impersonatedBy: string | null;
  impersonatedByName: string | null;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
