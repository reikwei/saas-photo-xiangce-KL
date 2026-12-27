import type { Env } from '../env';

export function mediaUrl(env: Pick<Env, 'MEDIA_BASE_URL'>, r2Key: string): string {
  const base = (env.MEDIA_BASE_URL ?? '').trim().replace(/\/+$/, '');
  return base ? `${base}/${r2Key}` : `/media/${r2Key}`;
}
