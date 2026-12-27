import { Hono } from 'hono';
import type { AppEnv } from '../env';

// M2 占位：总控后台 API（platform 角色）
export const adminRoutes = new Hono<AppEnv>();

adminRoutes.all('*', (c) => c.json({ error: 'not_implemented' }, 501));
