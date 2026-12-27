import type { Tenant } from '@kl-album/shared';
import type { Env } from '../env';

export async function findTenantBySlug(env: Env, slug: string): Promise<Tenant | null> {
  return env.DB.prepare('SELECT * FROM tenants WHERE slug = ?').bind(slug).first<Tenant>();
}

export async function findTenantById(env: Env, id: string): Promise<Tenant | null> {
  return env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(id).first<Tenant>();
}
