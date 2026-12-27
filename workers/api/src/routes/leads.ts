import { Hono } from 'hono';
import {
  LEADS_RATE_LIMIT,
  LEADS_RATE_WINDOW_SECONDS,
  leadCreateSchema,
  ulid,
  type LeadCreateResponse,
} from '@kl-album/shared';
import type { AppEnv } from '../env';
import { runInBackground } from '../lib/http';
import { notifyTelegram } from '../lib/telegram';
import { parseJson } from '../lib/validate';
import { clientIp, consumeRateLimit } from '../middleware/rateLimit';

export const leadsRoutes = new Hono<AppEnv>();

leadsRoutes.post('/', async (c) => {
  const rl = await consumeRateLimit(
    c.env.KV,
    `rl:leads:${clientIp(c)}`,
    LEADS_RATE_LIMIT,
    LEADS_RATE_WINDOW_SECONDS,
  );
  if (!rl.allowed) return c.json({ error: 'rate_limited' }, 429);

  const parsed = await parseJson(c, leadCreateSchema);
  if (!parsed.ok) return parsed.response;
  const input = parsed.data;

  const id = `ld_${ulid()}`;
  await c.env.DB.prepare(
    'INSERT INTO leads (id, shop_name, contact, phone, email, message, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(
      id,
      input.shop_name,
      input.contact,
      input.phone ?? null,
      input.email ?? null,
      input.message ?? null,
      'new',
    )
    .run();

  const notice = `📩 新线索：${input.shop_name}｜${input.contact}｜${input.phone || '-'}｜${input.message || '-'}`;
  runInBackground(c, notifyTelegram(c.env, notice));

  const body: LeadCreateResponse = { ok: true };
  return c.json(body, 201);
});
