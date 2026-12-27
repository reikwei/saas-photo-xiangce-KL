import type { Env } from '../env';

export function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '::1'
  );
}

export function isProductionEnv(env: Env, hostname: string): boolean {
  const envName = env.ENVIRONMENT ?? (isLocalHostname(hostname) ? 'development' : 'production');
  return envName === 'production';
}
