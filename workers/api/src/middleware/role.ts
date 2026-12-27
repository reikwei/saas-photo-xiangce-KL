import type { MiddlewareHandler } from 'hono';
import type { Role } from '@kl-album/shared';
import type { AppEnv } from '../env';

export function requireRole(...roles: Role[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get('user');
    if (!user || !roles.includes(user.role)) return c.json({ error: 'forbidden' }, 403);
    await next();
  };
}
