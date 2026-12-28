import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { isProductionEnv } from '../lib/env';
import { runInBackground } from '../lib/http';
import { loadTelegramSubscribeCode } from '../lib/systemConfig';
import {
  WEBHOOK_SECRET_MARKER_KEY,
  deleteBindToken,
  deleteBinding,
  deleteTenantBindingsForChat,
  readBindToken,
  registerTelegramWebhook,
  sendTelegramMessage,
  timingSafeEqual,
  unsubscribePlatformBinding,
  upsertBinding,
} from '../lib/telegram';

export const telegramRoutes = new Hono<AppEnv>();

const START_REPLY = '✅ 相册通知机器人正常运转';
const TGALL_MENU_URL = 'https://photo.welotg.com/tgall';
const START_MENU_MARKUP = {
  inline_keyboard: [[{ text: '今日在岗', web_app: { url: TGALL_MENU_URL } }]],
};

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function startReply(chatId: string): string {
  return [
    START_REPLY,
    '',
    `👉🏻 你的 chat id 是：<code>${escapeHtml(chatId)}</code>（点击可复制）`,
    '',
    '‼️ 到商家后台「设置 → Telegram 通知」手动填写 chat id 即可绑定。',
  ].join('\n');
}
const HELP_TEXT =
  '发送 /start 获取 chat id 并在商家后台绑定；/subscribe <口令> 订阅平台通知（口令见总控后台）；/status 查看平台概况';
const SUBSCRIBED_REPLY = '✅ 已订阅平台通知：新店铺注册、新线索会推送到这里。发送 /unsubscribe 可取消订阅。';
const UNSUBSCRIBED_REPLY = '已取消平台通知订阅。';
const NO_SUBSCRIPTION_REPLY = '当前没有订阅平台通知。';
const SUBSCRIBE_UNAUTHORIZED_REPLY =
  '订阅口令错误或未授权。请在总控后台「Telegram 通知」页查看订阅口令，发送 /subscribe <口令>。';
const STATUS_UNAUTHORIZED_REPLY = '未授权：仅平台通知订阅 chat 可查看平台概况。';
const BIND_EXPIRED_REPLY = '绑定链接已过期，请回到商家后台重新获取。';
const UNBOUND_REPLY = '已解除相册通知绑定。';
const NO_BINDING_REPLY = '当前没有绑定。';

telegramRoutes.post('/webhook', async (c) => {
  const secret = (c.env.TELEGRAM_WEBHOOK_SECRET ?? '').trim();
  const hostname = new URL(c.req.url).hostname.toLowerCase();
  if (!secret) {
    if (isProductionEnv(c.env, hostname)) {
      return c.json({ ok: false, error: 'webhook_secret_required' }, 500);
    }
  } else {
    const provided = c.req.header('X-Telegram-Bot-Api-Secret-Token') ?? '';
    if (!timingSafeEqual(provided, secret)) {
      let registered = false;
      try {
        registered = (await c.env.KV.get(WEBHOOK_SECRET_MARKER_KEY)) !== null;
      } catch {
        registered = false;
      }
      if (registered) return c.json({ ok: true });
      const res = await registerTelegramWebhook(c.env, secret);
      if (!res.ok) {
        console.error('[telegram] webhook secret bootstrap failed:', res.description);
        return c.json({ ok: false, error: 'webhook_register_failed' }, 500);
      }
      try {
        await c.env.KV.put(WEBHOOK_SECRET_MARKER_KEY, '1');
      } catch (err) {
        console.error('[telegram] webhook marker write failed:', err instanceof Error ? err.message : String(err));
      }
      return c.json({ ok: true });
    }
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
      chat?: { id?: unknown; type?: unknown; username?: unknown; first_name?: unknown };
      from?: { username?: unknown; first_name?: unknown };
    };
  };
  const message = obj.message;
  const chat = message?.chat;
  const text = typeof message?.text === 'string' ? message.text : '';
  if (!chat || chat.id === undefined || chat.id === null || !text) return c.json({ ok: true });

  const chatIdRaw = chat.id;
  const chatId =
    typeof chatIdRaw === 'number'
      ? String(chatIdRaw)
      : typeof chatIdRaw === 'string' && /^-?\d+$/.test(chatIdRaw)
        ? chatIdRaw
        : '';
  if (!chatId) return c.json({ ok: true });
  const chatType = typeof chat.type === 'string' ? chat.type : '';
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

  const parts = text.trim().split(/\s+/);
  const firstToken = parts[0] ?? '';
  const command = firstToken.split('@')[0].toLowerCase();
  const arg = parts[1] ?? '';

  if (command === '/start') {
    if (arg) {
      const tokenData = await readBindToken(c.env, arg);
      let tenantName: string | null = null;
      if (tokenData) {
        const tenant = await c.env.DB.prepare('SELECT id, name FROM tenants WHERE id = ?')
          .bind(tokenData.tenantId)
          .first<{ id: string; name: string }>();
        if (tenant) tenantName = tenant.name;
      }
      if (!tokenData || !tenantName) {
        runInBackground(c, sendTelegramMessage(c.env, chatId, BIND_EXPIRED_REPLY));
        return c.json({ ok: true });
      }
      try {
        await upsertBinding(c.env, {
          tenantId: tokenData.tenantId,
          chatId,
          username,
          firstName,
        });
        await deleteBindToken(c.env, arg);
      } catch (err) {
        console.error('[telegram] bind upsert failed:', err instanceof Error ? err.message : String(err));
      }
      const reply = `✅ 已绑定「${tenantName}」相册通知：到期提醒会推送到这里。发送 /unbind 可解除绑定。`;
      runInBackground(c, sendTelegramMessage(c.env, chatId, reply));
      return c.json({ ok: true });
    }

    // 普通 /start 只回复 chat id 与手动绑定说明，不自动订阅平台通知：
    // 商家也会发 /start 获取 chat id，若自动订阅会把平台线索通知推给商家。
    runInBackground(
      c,
      sendTelegramMessage(c.env, chatId, startReply(chatId), {
        parse_mode: 'HTML',
        ...(chatType === 'private' ? { reply_markup: START_MENU_MARKUP } : {}),
      }),
    );
    return c.json({ ok: true });
  }

  if (command === '/subscribe') {
    const existing = await c.env.DB.prepare(
      "SELECT id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?",
    )
      .bind(chatId)
      .first<{ id: string }>();
    const code = await loadTelegramSubscribeCode(c.env);
    const provided = arg.trim();
    const authorized =
      Boolean(existing) || (code !== null && provided.length > 0 && timingSafeEqual(provided, code));
    if (!authorized) {
      runInBackground(c, sendTelegramMessage(c.env, chatId, SUBSCRIBE_UNAUTHORIZED_REPLY));
      return c.json({ ok: true });
    }
    try {
      await upsertBinding(c.env, { tenantId: '', chatId, username, firstName });
    } catch (err) {
      console.error('[telegram] platform upsert failed:', err instanceof Error ? err.message : String(err));
    }
    runInBackground(c, sendTelegramMessage(c.env, chatId, SUBSCRIBED_REPLY));
    return c.json({ ok: true });
  }

  if (command === '/unsubscribe') {
    runInBackground(
      c,
      (async () => {
        let removed = 0;
        try {
          removed = await unsubscribePlatformBinding(c.env, chatId);
        } catch (err) {
          console.error('[telegram] unsubscribe failed:', err instanceof Error ? err.message : String(err));
        }
        await sendTelegramMessage(c.env, chatId, removed > 0 ? UNSUBSCRIBED_REPLY : NO_SUBSCRIPTION_REPLY);
      })(),
    );
    return c.json({ ok: true });
  }

  if (command === '/unbind') {
    runInBackground(
      c,
      (async () => {
        let removed = 0;
        try {
          removed = await deleteTenantBindingsForChat(c.env, chatId);
        } catch (err) {
          console.error('[telegram] unbind failed:', err instanceof Error ? err.message : String(err));
        }
        await sendTelegramMessage(c.env, chatId, removed > 0 ? UNBOUND_REPLY : NO_BINDING_REPLY);
      })(),
    );
    return c.json({ ok: true });
  }

  if (command === '/status') {
    const allowed = await c.env.DB.prepare(
      "SELECT id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ? AND status = 'active'",
    )
      .bind(chatId)
      .first<{ id: string }>();
    if (!allowed) {
      runInBackground(c, sendTelegramMessage(c.env, chatId, STATUS_UNAUTHORIZED_REPLY));
      return c.json({ ok: true });
    }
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
