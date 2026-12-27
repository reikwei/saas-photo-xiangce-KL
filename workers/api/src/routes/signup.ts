import { Hono } from 'hono';
import type { AppEnv } from '../env';

// M2 占位：注册开通 API
export const signupRoutes = new Hono<AppEnv>();

signupRoutes.all('*', (c) => c.json({ error: 'not_implemented' }, 501));
