import type { Plan, SessionUser, Tenant } from '@kl-album/shared';

export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
  ASSETS: Fetcher;
  ENVIRONMENT?: string;
  MEDIA_BASE_URL?: string;
}

export interface AppVariables {
  user: SessionUser;
  tenant: Tenant | null;
  plan: Plan | null;
  sessionToken: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
