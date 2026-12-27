import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { runInBackground } from '../lib/http';
import { sendTelegramMessage } from '../lib/telegram';

export const telegramRoutes = new Hono<AppEnv>();

const START_REPLY = '✅ 相册通知机器人正常运转';
const HELP_TEXT = '发送 /start 开启相册通知；/status 查看平台概况';

telegramRoutes.post('/webhook', async (c) => {
  const secret = (c.env.TELEGRAM_WEBHOOK_SECRET ?? '').trim();
  if (secret) {
    const provided = c.req.header('X-Telegram-Bot-Api-Secret-Token') ?? '';
    if (provided !== secret) return c.json({ ok: true });
  }

  let update: unknown = null;
  try {
    update = await c.req.json();
  } catch {
    return c.json({ ok: true });
  }

  const obj = (update && typeof update === 'object' ? update : {}) as {
    message?: {
      text?: unknown;
      chat?: { id?: unknown; username?: unknown; first_name?: unknown };
      from?: { username?: unknown; first_name?: unknown };
    };
  };
  const message = obj.message;
  const chat = message?.chat;
  const text = typeof message?.text === 'string' ? message.text : '';
  if (!chat || chat.id === undefined || chat.id === null || !text) return c.json({ ok: true });

  const chatId = String(chat.id);
  const username =
    typeof chat.username === 'string'
      ? chat.username
      : typeof message?.from?.username === 'string'
        ? message.from.username
        : null;
  const firstName =
    typeof chat.first_name === 'string'
      ? chat.first_name
      : typeof message?.from?.first_name === 'string'
        ? message.from.first_name
        : null;

  const firstToken = text.trim().split(/\s+/)[0] ?? '';
  const command = firstToken.split('@')[0].toLowerCase();

  if (command === '/start') {
    try {
      await c.env.DB.prepare(
        `INSERT INTO telegram_chats (chat_id, username, first_name) VALUES (?, ?, ?)
         ON CONFLICT(chat_id) DO UPDATE SET username = excluded.username, first_name = excluded.first_name`,
      )
        .bind(chatId, username, firstName)
        .run();
    } catch (err) {
      console.error('[telegram] upsert chat failed:', err instanceof Error ? err.message : String(err));
    }
    runInBackground(c, sendTelegramMessage(c.env, chatId, START_REPLY));
    return c.json({ ok: true });
  }

  if (command === '/status') {
    runInBackground(
      c,
      (async () => {
        let reply = '📊 平台概况\n暂时无法读取数据';
        try {
          const tenants = await c.env.DB.prepare('SELECT status FROM tenants').all<{ status: string }>();
          const rows = tenants.results ?? [];
          const total = rows.length;
          const active = rows.filter((t) => t.status === 'active').length;
          const trial = rows.filter((t) => t.status === 'trial').length;
          const leadsRow = await c.env.DB.prepare(
            "SELECT COUNT(*) AS cnt FROM leads WHERE status = 'new'",
          ).first<{ cnt: number }>();
          reply = `📊 平台概况\n租户总数：${total}\n活跃：${active}\n试用中：${trial}\n新线索：${Number(leadsRow?.cnt ?? 0)}`;
        } catch (err) {
          console.error('[telegram] status query failed:', err instanceof Error ? err.message : String(err));
        }
        await sendTelegramMessage(c.env, chatId, reply);
      })(),
    );
    return c.json({ ok: true });
  }

  runInBackground(c, sendTelegramMessage(c.env, chatId, HELP_TEXT));
  return c.json({ ok: true });
});
