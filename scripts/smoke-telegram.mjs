#!/usr/bin/env node
// Telegram 通知机器人 smoke 测试（独立端口 18895 + 18896，独立 state 目录 .wrangler/state-tg）。
//
// 需要两个本地 wrangler dev 实例（共享 .wrangler/state-tg）：
//   1) 18895：npm run dev:api:telegram（带 TELEGRAM_TZ_BOT_KEY=test-token、TELEGRAM_WEBHOOK_SECRET=smoke-secret、TELEGRAM_API_BASE=http://127.0.0.1:18798）
//   2) 18896：npm run dev:api:telegram-notoken（无 token，验证 no-op）
// 首次需：npm run db:migrate:tg && npm run db:seed:tg
// 脚本会在 127.0.0.1:18798 启动本地 mock Telegram API，结束时自动关闭并清理测试数据。

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.SMOKE_TG_BASE_URL || 'http://127.0.0.1:18895';
const BASE_NO_TOKEN = process.env.SMOKE_TG_NO_TOKEN_BASE_URL || 'http://127.0.0.1:18896';
const MOCK_PORT = Number(process.env.SMOKE_TG_MOCK_PORT || 18798);
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;
const STATE_DIR = process.env.SMOKE_TG_STATE_DIR || '.wrangler/state-tg';
const TOKEN = 'test-token';
const WEBHOOK_SECRET = 'smoke-secret';
const SUBSCRIBE_CODE = 'smoke-subscribe-code';
const RUN = Date.now().toString(36).toLowerCase().slice(-6);

const slug = `tg${RUN}`;
const email = `tg-${RUN}@smoke.kl`;
const PASSWORD = 'Smoke@12345';
const CHAT1 = '123456';
const CHAT2 = '789012';
const CHAT_NO_TOKEN = '555555';
const CHAT_BOOT = '444444';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let passed = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function eq(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `expected ${e}, got ${a}`);
}

function section(title) {
  console.log(`\n== ${title}`);
}

async function req(method, path, options = {}) {
  const base = options.base || BASE;
  const headers = { ...(options.headers || {}) };
  if (options.cookie) headers.Cookie = options.cookie;
  let body;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const res = await fetch(base + path, { method, headers, body, redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

function getCookie(res) {
  const list =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
  for (const sc of list) {
    const m = /kl_session=([^;]*)/.exec(sc);
    if (m) return `kl_session=${m[1]}`;
  }
  return null;
}

async function login(emailAddr, password, base = BASE) {
  const res = await req('POST', '/api/auth/login', { body: { email: emailAddr, password }, base });
  return { ...res, cookie: getCookie(res) };
}

async function getCaptcha(base = BASE) {
  const res = await req('GET', '/api/signup/captcha', { base });
  if (res.status !== 200 || !res.json?.id || !res.json?.code) {
    throw new Error(`captcha failed: ${res.status} ${res.text.slice(0, 200)}`);
  }
  return { id: res.json.id, code: res.json.code };
}

async function waitFor(fn, timeoutMs = 4000, intervalMs = 50) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = await fn();
    if (value) return value;
    await sleep(intervalMs);
  }
  return null;
}

function findStateDb(subdir) {
  const dir = join(root, STATE_DIR, 'v3', subdir);
  let files;
  try {
    files = readdirSync(dir)
      .filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite')
      .map((f) => ({ f, mtime: statSync(join(dir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return null;
  }
  for (const { f } of files) {
    try {
      const db = new DatabaseSync(join(dir, f));
      const table = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tenants'")
        .get();
      if (!table) {
        db.close();
        continue;
      }
      const tenant = db.prepare("SELECT id FROM tenants WHERE id = 'tn_demo'").get();
      if (!tenant) {
        db.close();
        continue;
      }
      const tg = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'telegram_bindings'")
        .get();
      if (!tg) {
        db.close();
        continue;
      }
      return db;
    } catch {
      // try next
    }
  }
  return null;
}

function clearKvRateLimits() {
  try {
    db.prepare("DELETE FROM rate_limits WHERE key LIKE 'rl:%' OR key LIKE 'cap:%'").run();
  } catch {
    // rate_limits 表可能尚未迁移
  }
  const dir = join(root, STATE_DIR, 'v3/kv/miniflare-KVNamespaceObject');
  let files = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  } catch {
    return;
  }
  for (const f of files) {
    try {
      const kv = new DatabaseSync(join(dir, f));
      kv.prepare(
        "DELETE FROM _mf_entries WHERE key LIKE 'rl:%' OR key LIKE 'cap:%' OR key = 'tg:webhook_secret_registered'",
      ).run();
      kv.close();
    } catch {
      // ignore
    }
  }
}

function kvGet(key) {
  const dir = join(root, STATE_DIR, 'v3', 'kv', 'miniflare-KVNamespaceObject');
  let files = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  } catch {
    return null;
  }
  for (const f of files) {
    try {
      const kv = new DatabaseSync(join(dir, f));
      const row = kv.prepare('SELECT blob_id FROM _mf_entries WHERE key = ?').get(key);
      kv.close();
      if (row) {
        const kvRoot = join(root, STATE_DIR, 'v3', 'kv');
        let dirs = [];
        try {
          dirs = readdirSync(kvRoot, { withFileTypes: true })
            .filter((d) => d.isDirectory() && d.name !== 'miniflare-KVNamespaceObject')
            .map((d) => d.name);
        } catch {
          dirs = [];
        }
        for (const d of dirs) {
          const blobPath = join(kvRoot, d, 'blobs', row.blob_id);
          if (existsSync(blobPath)) return readFileSync(blobPath, 'utf8');
        }
        return '';
      }
    } catch {
      // ignore
    }
  }
  return null;
}

const db = findStateDb('d1/miniflare-D1DatabaseObject');
if (!db) {
  console.error(
    `找不到 ${STATE_DIR} 的本地 D1 数据库（需要已应用 0001–0003 并 seed）。请先运行 npm run db:migrate:tg && npm run db:seed:tg`,
  );
  process.exit(1);
}

function dbGet(sql, ...params) {
  return db.prepare(sql).get(...params);
}

function dbAll(sql, ...params) {
  return db.prepare(sql).all(...params);
}

function dbRun(sql, ...params) {
  db.prepare(sql).run(...params);
}

// ---------------------------------------------------------------- mock Telegram API
const mock = { requests: [], webhookUrl: '', messageSeq: 0 };

function startMock() {
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const url = new URL(request.url, MOCK_BASE);
      const send = (status, obj) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(obj));
      };
      if (request.method === 'GET' && url.pathname === '/_mock/requests') {
        return send(200, { requests: mock.requests });
      }
      if (request.method === 'POST' && url.pathname === '/_mock/reset') {
        mock.requests = [];
        mock.webhookUrl = '';
        return send(200, { ok: true });
      }
      const match = /^\/bot([^/]+)\/([A-Za-z]+)$/.exec(url.pathname);
      if (request.method === 'POST' && match) {
        const token = match[1];
        const method = match[2];
        let parsed = {};
        try {
          parsed = JSON.parse(body || '{}');
        } catch {
          parsed = {};
        }
        const authOk = token === TOKEN;
        mock.requests.push({ method, token, authOk, body: parsed });
        if (!authOk) return send(401, { ok: false, description: 'Unauthorized' });
        if (method === 'sendMessage') {
          mock.messageSeq++;
          return send(200, {
            ok: true,
            result: { message_id: mock.messageSeq, chat: { id: parsed.chat_id }, text: parsed.text },
          });
        }
        if (method === 'setWebhook') {
          mock.webhookUrl = typeof parsed.url === 'string' ? parsed.url : '';
          return send(200, { ok: true, result: true, description: 'Webhook was set' });
        }
        if (method === 'getWebhookInfo') {
          return send(200, {
            ok: true,
            result: { url: mock.webhookUrl, pending_update_count: 0 },
          });
        }
        return send(200, { ok: true, result: true });
      }
      send(404, { ok: false, description: 'not found' });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(MOCK_PORT, '127.0.0.1', () => resolve(server));
  });
}

let mockServer = null;

function cleanupData() {
  try {
    dbRun('DELETE FROM telegram_bindings');
    dbRun('DELETE FROM telegram_chats');
    const tenants = dbAll("SELECT id FROM tenants WHERE slug LIKE 'tg%' AND id != 'tn_demo'");
    for (const t of tenants) {
      for (const table of ['media', 'staff', 'zones', 'shop_settings', 'channels', 'invoices', 'audit_logs', 'users']) {
        dbRun(`DELETE FROM ${table} WHERE tenant_id = ?`, t.id);
      }
      dbRun('DELETE FROM tenants WHERE id = ?', t.id);
    }
    dbRun("DELETE FROM leads WHERE message LIKE '%TG投诉-%' OR message LIKE '%TG相册投诉-%' OR contact LIKE '@tg_%'");
    dbRun("DELETE FROM audit_logs WHERE tenant_id IS NOT NULL AND tenant_id != 'tn_demo'");
    dbRun("DELETE FROM audit_logs WHERE tenant_id IS NULL AND target LIKE 'telegram%'");
    dbRun("DELETE FROM platform_settings WHERE key = 'telegram_subscribe_code'");
    clearKvRateLimits();
  } catch (err) {
    console.error('清理测试数据失败:', err);
  }
}

function messageUpdate(chatId, text, extra = {}) {
  const username = extra.username ?? 'smoke_user';
  const firstName = extra.first_name ?? '烟测';
  return {
    update_id: Math.floor(Math.random() * 1_000_000),
    message: {
      message_id: 1,
      chat: { id: Number(chatId), type: extra.chatType ?? 'private', username, first_name: firstName },
      from: { id: Number(chatId), username, first_name: firstName },
      text,
    },
  };
}

async function webhook(update, options = {}) {
  const headers = {};
  if (options.secret !== null) {
    headers['X-Telegram-Bot-Api-Secret-Token'] = options.secret ?? WEBHOOK_SECRET;
  }
  return req('POST', '/api/telegram/webhook', {
    base: options.base || BASE,
    body: update,
    headers,
  });
}

function sentMessages(predicate) {
  return mock.requests.filter(
    (r) => r.method === 'sendMessage' && r.authOk && predicate(r.body || {}),
  );
}

async function waitForMessages(predicate, count = 1, timeoutMs = 4000) {
  return waitFor(() => {
    const list = sentMessages(predicate);
    return list.length >= count ? list : null;
  }, timeoutMs);
}

async function main() {
  try {
    const ping = await fetch(`${BASE}/api/public/demo/gate`);
    if (!ping.ok) throw new Error(`HTTP ${ping.status}`);
  } catch (err) {
    console.error(`无法连接 ${BASE}，请先启动 npm run dev:api:telegram（${err.message}）`);
    process.exit(1);
  }
  try {
    const ping = await fetch(`${BASE_NO_TOKEN}/api/public/demo/gate`);
    if (!ping.ok) throw new Error(`HTTP ${ping.status}`);
  } catch (err) {
    console.error(
      `无法连接 ${BASE_NO_TOKEN}（无 token 实例），请先启动 npm run dev:api:telegram-notoken（${err.message}）`,
    );
    process.exit(1);
  }

  mockServer = await startMock();
  cleanupData();
  dbRun(
    "INSERT OR REPLACE INTO platform_settings (key, value, updated_at) VALUES ('telegram_subscribe_code', ?, datetime('now'))",
    SUBSCRIBE_CODE,
  );
  await fetch(`${MOCK_BASE}/_mock/reset`, { method: 'POST' });
  console.log(`smoke:telegram run ${RUN} @ ${BASE} / ${BASE_NO_TOKEN} (mock Telegram ${MOCK_BASE})`);

  // ---------------------------------------------------------------- webhook /start
  section('Webhook /start 与 secret 校验');
  {
    // 首次头不匹配且 KV 无标记 → 自举 setWebhook（带 secret_token），本次未认证 update 不处理
    const boot = await webhook(messageUpdate(CHAT_BOOT, '/start'), { secret: 'wrong-secret' });
    eq('自举：错误 secret 仍返回 200 {ok:true}', [boot.status, boot.json], [200, { ok: true }]);
    const bootSet = await waitFor(() => mock.requests.find((r) => r.method === 'setWebhook'), 3000);
    check('自举调用 setWebhook（token 正确）', !!bootSet && bootSet.authOk && bootSet.token === TOKEN, JSON.stringify(mock.requests));
    eq('自举 setWebhook url', bootSet?.body?.url, 'https://p.welotg.com/api/telegram/webhook');
    eq('自举 setWebhook allowed_updates', bootSet?.body?.allowed_updates, ['message']);
    eq('自举 setWebhook secret_token', bootSet?.body?.secret_token, WEBHOOK_SECRET);
    check('自举写入 KV 标记 tg:webhook_secret_registered', !!kvGet('tg:webhook_secret_registered'));
    await sleep(300);
    eq(
      '自举后不处理未认证 update',
      sentMessages((b) => String(b.chat_id) === CHAT_BOOT).length,
      0,
    );
    eq('自举不写绑定', dbGet("SELECT chat_id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT_BOOT), undefined);

    const setWebhookCount = mock.requests.filter((r) => r.method === 'setWebhook').length;
    const wrongSecret = await webhook(messageUpdate(CHAT1, '/start'), { secret: 'wrong-secret' });
    eq('错误 secret 仍返回 200 {ok:true}', [wrongSecret.status, wrongSecret.json], [200, { ok: true }]);
    const missingSecret = await webhook(messageUpdate(CHAT1, '/start'), { secret: null });
    eq('缺少 secret 仍返回 200 {ok:true}', [missingSecret.status, missingSecret.json], [200, { ok: true }]);
    await sleep(300);
    eq('错误/缺少 secret 不发送消息', sentMessages((b) => String(b.chat_id) === CHAT1).length, 0);
    eq('错误/缺少 secret 不写入 chat', dbGet("SELECT chat_id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT1), undefined);
    eq('标记已存在时不重复 setWebhook', mock.requests.filter((r) => r.method === 'setWebhook').length, setWebhookCount);

    const start = await webhook(messageUpdate(CHAT1, '/start', { username: 'smoke_user', first_name: '烟测' }));
    eq('/start 返回 200 {ok:true}', [start.status, start.json], [200, { ok: true }]);
    const msgs = await waitForMessages(
      (b) => String(b.chat_id) === CHAT1 && String(b.text).includes('相册通知机器人正常运转'),
    );
    check('mock 收到 /start 回复', !!msgs, JSON.stringify(mock.requests));
    const startText = String(msgs?.[0]?.body?.text ?? '');
    check('回复含可复制 chat id', startText.includes(`你的 chat id 是：<code>${CHAT1}</code>`), startText);
    check('回复含手动绑定说明', startText.includes('手动填写 chat id'), startText);
    eq('sendMessage 带 disable_web_page_preview:true', msgs?.[0]?.body?.disable_web_page_preview, true);
    eq('/start 回复带「今日在岗」web_app 按钮', msgs?.[0]?.body?.reply_markup, {
      inline_keyboard: [[{ text: '今日在岗', web_app: { url: 'https://photo.welotg.com/tgall' } }]],
    });
    eq('/start 不自动订阅平台通知', dbGet("SELECT chat_id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT1), undefined);

    const groupChat = '333333';
    const groupStart = await webhook(
      messageUpdate(groupChat, '/start', { chatType: 'group', username: 'group_user', first_name: '群' }),
    );
    eq('群聊 /start 返回 200 {ok:true}', [groupStart.status, groupStart.json], [200, { ok: true }]);
    const groupMsgs = await waitForMessages(
      (b) => String(b.chat_id) === groupChat && String(b.text).includes('相册通知机器人正常运转'),
    );
    check('群聊 /start 回复不带 reply_markup', !!groupMsgs && !groupMsgs[0]?.body?.reply_markup, JSON.stringify(groupMsgs?.[0]?.body));

    const unauthSub = await webhook(messageUpdate('333333', '/subscribe', { username: 'stranger', first_name: '陌生人' }));
    eq('无口令 /subscribe 返回 200 {ok:true}', [unauthSub.status, unauthSub.json], [200, { ok: true }]);
    const unauthMsgs = await waitForMessages(
      (b) => String(b.chat_id) === '333333' && String(b.text).includes('订阅口令错误或未授权'),
    );
    check('无口令 /subscribe 被拒绝并回复说明', !!unauthMsgs, JSON.stringify(mock.requests.slice(-3)));
    eq(
      '无口令 /subscribe 不写绑定',
      dbGet("SELECT chat_id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", '333333'),
      undefined,
    );

    const sub1 = await webhook(messageUpdate(CHAT1, `/subscribe ${SUBSCRIBE_CODE}`, { username: 'smoke_user', first_name: '烟测' }));
    eq('/subscribe 返回 200 {ok:true}', [sub1.status, sub1.json], [200, { ok: true }]);
    const subMsgs = await waitForMessages(
      (b) => String(b.chat_id) === CHAT1 && String(b.text).includes('已订阅平台通知'),
    );
    check('mock 收到 /subscribe 回复', !!subMsgs, JSON.stringify(mock.requests));
    const row = dbGet("SELECT * FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT1);
    check(
      '平台绑定入库（tenant_id=\'\'/chat_id/username/first_name/status/fail_count/created_at）',
      row && row.tenant_id === '' && row.username === 'smoke_user' && row.first_name === '烟测' && row.status === 'active' && row.fail_count === 0 && typeof row.created_at === 'string',
      JSON.stringify(row),
    );

    const start2 = await webhook(messageUpdate(CHAT2, `/subscribe@kl_album_bot ${SUBSCRIBE_CODE}`, { username: 'user2', first_name: '二号' }));
    eq('/subscribe@botname 返回 200', [start2.status, start2.json], [200, { ok: true }]);
    const msgs2 = await waitForMessages(
      (b) => String(b.chat_id) === CHAT2 && String(b.text).includes('已订阅平台通知'),
    );
    check('第二个 chat 收到 /subscribe 回复', !!msgs2);
    const row2 = dbGet("SELECT * FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT2);
    check('第二个 chat 入库', row2 && row2.username === 'user2' && row2.first_name === '二号');

    await webhook(messageUpdate(CHAT1, '/subscribe', { username: 'smoke_user_new', first_name: '新名字' }));
    await sleep(300);
    const rowUpdated = dbGet("SELECT * FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT1);
    const count1 = dbGet("SELECT COUNT(*) AS c FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT1).c;
    check(
      '/subscribe 重复发送 upsert 更新资料',
      rowUpdated && rowUpdated.username === 'smoke_user_new' && rowUpdated.first_name === '新名字' && count1 === 1,
      JSON.stringify(rowUpdated),
    );
  }

  // ---------------------------------------------------------------- /status
  section('Webhook /status');
  {
    const unauthStatus = await webhook(messageUpdate('333333', '/status'));
    eq('未订阅 /status 返回 200 {ok:true}', [unauthStatus.status, unauthStatus.json], [200, { ok: true }]);
    const unauthStatusMsgs = await waitForMessages(
      (b) => String(b.chat_id) === '333333' && String(b.text).includes('未授权：仅平台通知订阅 chat'),
    );
    check('未订阅 /status 被拒绝', !!unauthStatusMsgs, JSON.stringify(mock.requests.slice(-3)));

    const res = await webhook(messageUpdate(CHAT1, '/status'));
    eq('/status 返回 200 {ok:true}', [res.status, res.json], [200, { ok: true }]);
    const msgs = await waitForMessages(
      (b) => String(b.chat_id) === CHAT1 && String(b.text).includes('平台概况'),
    );
    check('mock 收到 /status 回复', !!msgs, JSON.stringify(mock.requests.slice(-3)));
    const text = msgs?.[0]?.body?.text ?? '';
    check('平台概况含租户总数', text.includes('租户总数：1'), text);
    check('平台概况含活跃', text.includes('活跃：1'), text);
    check('平台概况含试用中', text.includes('试用中：0'), text);
    check('平台概况含新线索', text.includes('新线索：0'), text);
  }

  // ---------------------------------------------------------------- 其他文本
  section('Webhook 其他文本（帮助）');
  {
    const res = await webhook(messageUpdate(CHAT1, 'hello'));
    eq('其他文本返回 200 {ok:true}', [res.status, res.json], [200, { ok: true }]);
    const msgs = await waitForMessages(
      (b) => String(b.chat_id) === CHAT1 && String(b.text).includes('发送 /start 获取 chat id'),
    );
    check('mock 收到帮助回复', !!msgs);
    eq('帮助文本', msgs?.[0]?.body?.text, '发送 /start 获取 chat id 并在商家后台绑定；/subscribe <口令> 订阅平台通知（口令见总控后台）；/status 查看平台概况');
  }

  // ---------------------------------------------------------------- 注册通知
  section('注册成功 → 新店注册通知');
  let tenantId = null;
  {
    clearKvRateLimits();
    const cap = await getCaptcha();
    const res = await req('POST', '/api/signup', {
      body: {
        shop_name: 'TG烟测店',
        contact_name: 'TG店长',
        whatsapp: '+60 12-345 6789',
        email,
        password: PASSWORD,
        slug,
        captcha_id: cap.id,
        captcha_code: cap.code,
      },
    });
    check('signup 201', res.status === 201, `status ${res.status} ${res.text.slice(0, 200)}`);
    tenantId = res.json?.tenant?.id;
    eq('无 CF token 时 route_status pending', res.json?.route_status, 'pending');
    const msgs = await waitForMessages(
      (b) => String(b.text).includes('🎉 新店注册') && String(b.text).includes('店名：TG烟测店'),
      2,
    );
    check('mock 收到 2 个 chat 的新店注册通知', !!msgs && msgs.length === 2, `count=${msgs?.length}`);
    const text = msgs?.[0]?.body?.text ?? '';
    check('通知含相册地址', text.includes(`相册：https://${slug}.welotg.com`), text);
    check('通知含联系人', text.includes(`联系人：TG店长 60123456789 ${email}`), text);
    check('通知含套餐', text.includes('套餐：pro（14 天试用）'), text);
    const targets = new Set((msgs ?? []).map((m) => String(m.body.chat_id)));
    check('通知发给所有 chat', targets.has(CHAT1) && targets.has(CHAT2), JSON.stringify([...targets]));
  }

  // ---------------------------------------------------------------- 举报通知
  section('公开投诉 → 新投诉通知');
  {
    clearKvRateLimits();
    const reason = `TG投诉-${RUN}`;
    const detail = `详情-${RUN}`;
    const contact = `@tg_${RUN}`;
    const res = await req('POST', '/api/public/demo/report', {
      body: { reason, detail, contact, staff_id: 'st_a01' },
    });
    eq('report 200', [res.status, res.json?.ok], [200, true]);
    const msgs = await waitForMessages(
      (b) => String(b.text).includes('🚩 新投诉') && String(b.text).includes(reason),
      2,
    );
    check('mock 收到 2 个 chat 的投诉通知', !!msgs && msgs.length === 2, `count=${msgs?.length}`);
    const text = msgs?.[0]?.body?.text ?? '';
    check('投诉通知含店铺', text.includes('店铺：康乐养生馆（demo）'), text);
    check('投诉通知含对象', text.includes('对象：技师 st_a01'), text);
    check('投诉通知含原因', text.includes(`原因：${reason}`), text);
    check('投诉通知含详细情况', text.includes(`详细情况：${detail}`), text);
    check('投诉通知含联系方式', text.includes(`联系方式：${contact}`), text);

    const reason2 = `TG相册投诉-${RUN}`;
    const res2 = await req('POST', '/api/public/demo/report', {
      body: { reason: reason2, detail: '相册详情', contact: '60123456789' },
    });
    eq('report 无 staff_id 200', [res2.status, res2.json?.ok], [200, true]);
    const msgs2 = await waitForMessages(
      (b) => String(b.text).includes('🚩 新投诉') && String(b.text).includes(reason2),
      2,
    );
    check('无 staff_id 投诉通知', !!msgs2 && msgs2.length === 2);
    check('无 staff_id 显示 对象：相册', String(msgs2?.[0]?.body?.text).includes('对象：相册'), msgs2?.[0]?.body?.text);
  }

  // ---------------------------------------------------------------- 总控鉴权
  section('总控 Telegram 接口鉴权');
  let adminCookie = null;
  let adminId = null;
  {
    const adminLogin = await login('admin@klalbum.my', 'Admin@12345');
    check('平台管理员登录 200', adminLogin.status === 200);
    adminCookie = adminLogin.cookie;
    adminId = adminLogin.json?.user?.id;
    const noAuth = await req('GET', '/api/admin/telegram');
    eq('未登录 401', [noAuth.status, noAuth.json?.error], [401, 'unauthorized']);
    const ownerLogin = await login('owner@demo.kl', 'Demo@12345');
    const forbidden = await req('GET', '/api/admin/telegram', { cookie: ownerLogin.cookie });
    eq('owner 访问 403', [forbidden.status, forbidden.json?.error], [403, 'forbidden']);
  }

  // ---------------------------------------------------------------- GET /api/admin/telegram
  section('GET /api/admin/telegram');
  {
    const res = await req('GET', '/api/admin/telegram', { cookie: adminCookie });
    check('GET telegram 200', res.status === 200, `status ${res.status} ${res.text.slice(0, 200)}`);
    eq('configured true', res.json?.configured, true);
    eq('webhook 已由自举注册', [res.json?.webhook?.url, res.json?.webhook?.pending_update_count], ['https://p.welotg.com/api/telegram/webhook', 0]);
    check(
      'chats 含两个 chat',
      Array.isArray(res.json?.chats) &&
        res.json.chats.length === 2 &&
        res.json.chats.some((c) => c.chat_id === CHAT1 && c.username === 'smoke_user_new' && c.first_name === '新名字' && typeof c.created_at === 'string') &&
        res.json.chats.some((c) => c.chat_id === CHAT2),
      JSON.stringify(res.json?.chats),
    );
    const infoReq = mock.requests.find((r) => r.method === 'getWebhookInfo');
    check('mock 收到 getWebhookInfo（token 正确）', infoReq && infoReq.authOk && infoReq.token === TOKEN);
  }

  // ---------------------------------------------------------------- setup
  section('POST /api/admin/telegram/setup');
  {
    const res = await req('POST', '/api/admin/telegram/setup', { cookie: adminCookie });
    check('setup 200', res.status === 200, `status ${res.status} ${res.text.slice(0, 200)}`);
    eq('setup 响应', [res.json?.ok, res.json?.url, res.json?.description], [true, 'https://p.welotg.com/api/telegram/webhook', 'Webhook was set']);
    const setReq = mock.requests.find((r) => r.method === 'setWebhook');
    check('mock 收到 setWebhook', !!setReq && setReq.authOk && setReq.token === TOKEN);
    eq('setWebhook url', setReq?.body?.url, 'https://p.welotg.com/api/telegram/webhook');
    eq('setWebhook allowed_updates', setReq?.body?.allowed_updates, ['message']);
    eq('setWebhook secret_token', setReq?.body?.secret_token, WEBHOOK_SECRET);
    const audit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'telegram.setup' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check(
      'audit telegram.setup',
      audit && audit.tenant_id === null && audit.user_id === adminId && audit.detail.includes('p.welotg.com/api/telegram/webhook'),
    );
    const after = await req('GET', '/api/admin/telegram', { cookie: adminCookie });
    eq(
      'setup 后 webhook 信息',
      [after.json?.webhook?.url, after.json?.webhook?.pending_update_count],
      ['https://p.welotg.com/api/telegram/webhook', 0],
    );
  }

  // ---------------------------------------------------------------- test
  section('POST /api/admin/telegram/test');
  {
    const before = sentMessages((b) => b.text === '🔔 相册通知机器人测试消息').length;
    const res = await req('POST', '/api/admin/telegram/test', { cookie: adminCookie });
    eq('test 200 {sent:2}', [res.status, res.json], [200, { sent: 2 }]);
    const msgs = await waitForMessages(
      (b) => b.text === '🔔 相册通知机器人测试消息',
      before + 2,
    );
    check('mock 收到 2 条测试消息', !!msgs && msgs.length === before + 2);
    const audit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'telegram.test' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check('audit telegram.test', audit && audit.tenant_id === null && audit.user_id === adminId && audit.detail.includes('"sent":2'));
  }

  // ---------------------------------------------------------------- delete chat
  section('DELETE /api/admin/telegram/chats/:chatId');
  {
    const res = await req('DELETE', `/api/admin/telegram/chats/${CHAT2}`, { cookie: adminCookie });
    eq('删除 chat 200', [res.status, res.json], [200, { ok: true }]);
    eq('DB 中已删除', dbGet("SELECT chat_id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT2), undefined);
    const audit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'telegram.chat_delete' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check(
      'audit telegram.chat_delete',
      audit && audit.tenant_id === null && audit.user_id === adminId && audit.target === `telegram_chat:${CHAT2}`,
    );
    const again = await req('DELETE', `/api/admin/telegram/chats/${CHAT2}`, { cookie: adminCookie });
    eq('重复删除 404', [again.status, again.json?.error], [404, 'not_found']);
    const list = await req('GET', '/api/admin/telegram', { cookie: adminCookie });
    eq('剩余 1 个 chat', list.json?.chats?.length, 1);
  }

  // ---------------------------------------------------------------- 新订单提醒与平台/商家隔离
  section('新订单提醒与平台/商家推送隔离');
  {
    const ownerLogin = await login('owner@demo.kl', 'Demo@12345');
    check('demo 店长登录 200', ownerLogin.status === 200);
    const ownerCookie = ownerLogin.cookie;
    const MERCHANT_CHAT = '222222';

    const bind = await req('POST', '/api/app/telegram/bind', {
      cookie: ownerCookie,
      body: { chat_id: MERCHANT_CHAT },
    });
    eq('商家绑定 chat 200', [bind.status, bind.json?.ok], [200, true]);
    const bindRow = dbGet(
      'SELECT * FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?',
      'tn_demo',
      MERCHANT_CHAT,
    );
    check('商家绑定入库（tenant_id=tn_demo）', bindRow && bindRow.status === 'active', JSON.stringify(bindRow));
    await sleep(150);
    await fetch(`${MOCK_BASE}/_mock/reset`, { method: 'POST' });

    const merchantTest = await req('POST', '/api/app/telegram/test', { cookie: ownerCookie });
    eq('商家测试 {sent:1}', [merchantTest.status, merchantTest.json], [200, { sent: 1 }]);
    const merchantTestMsgs = await waitForMessages(
      (b) => String(b.chat_id) === MERCHANT_CHAT && b.text === '🔔 相册通知机器人测试消息',
    );
    check('商家测试消息发给商家绑定', !!merchantTestMsgs);
    await sleep(200);
    eq('商家测试消息不发给平台绑定', sentMessages((b) => String(b.chat_id) === CHAT1).length, 0);

    await fetch(`${MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const renew = await req('POST', '/api/app/billing/renew', {
      cookie: ownerCookie,
      body: { cycle: 'month' },
    });
    check(
      '续费生成发票 201（unpaid）',
      renew.status === 201 && renew.json?.invoice?.status === 'unpaid',
      `status ${renew.status} ${renew.text.slice(0, 200)}`,
    );
    const invId = renew.json?.invoice?.id;
    const orderAmount = renew.json?.invoice?.amount;
    const expectedOrder = `🧾 新订单：康乐养生馆（demo）续费月付 ${orderAmount} USDT，账单编号 ${invId}，请到总控确认收款`;
    const orderMsgs = await waitForMessages(
      (b) => String(b.chat_id) === CHAT1 && b.text === expectedOrder,
    );
    check('平台绑定收到新订单通知', !!orderMsgs, JSON.stringify(sentMessages(() => true).map((m) => m.body)));
    await sleep(300);
    eq('商家绑定不收到新订单通知', sentMessages((b) => String(b.chat_id) === MERCHANT_CHAT).length, 0);

    await fetch(`${MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const reportReason = `TG隔离投诉-${RUN}`;
    const report = await req('POST', '/api/public/demo/report', {
      body: { reason: reportReason, detail: '隔离测试', contact: '@tg_iso' },
    });
    eq('隔离投诉 200', [report.status, report.json?.ok], [200, true]);
    const reportMsgs = await waitForMessages(
      (b) => String(b.chat_id) === CHAT1 && String(b.text).includes(reportReason),
    );
    check('投诉通知发给平台绑定', !!reportMsgs);
    await sleep(300);
    eq('投诉通知不发给商家绑定', sentMessages((b) => String(b.chat_id) === MERCHANT_CHAT).length, 0);

    const noAuthCount = await req('GET', '/api/admin/invoices/unpaid-count');
    eq('unpaid-count 未登录 401', [noAuthCount.status, noAuthCount.json?.error], [401, 'unauthorized']);
    const ownerCount = await req('GET', '/api/admin/invoices/unpaid-count', { cookie: ownerCookie });
    eq('unpaid-count owner 403', [ownerCount.status, ownerCount.json?.error], [403, 'forbidden']);
    const ownerLeadsCount = await req('GET', '/api/admin/leads/new-count', { cookie: ownerCookie });
    eq('leads/new-count owner 403', [ownerLeadsCount.status, ownerLeadsCount.json?.error], [403, 'forbidden']);
    const count1 = await req('GET', '/api/admin/invoices/unpaid-count', { cookie: adminCookie });
    check(
      'unpaid-count 200 且含本单',
      count1.status === 200 && count1.json?.unpaid_count >= 1,
      JSON.stringify(count1.json),
    );
    const unpaidList = await req('GET', '/api/admin/invoices?status=unpaid', { cookie: adminCookie });
    check(
      'GET /api/admin/invoices 返回 unpaid_count',
      unpaidList.status === 200 && unpaidList.json?.unpaid_count === count1.json?.unpaid_count,
      JSON.stringify({ unpaid_count: unpaidList.json?.unpaid_count, expected: count1.json?.unpaid_count }),
    );
    check(
      '未付列表含新订单',
      (unpaidList.json?.items ?? []).some(
        (i) => i.id === invId && i.status === 'unpaid' && i.tenant_slug === 'demo',
      ),
      JSON.stringify(unpaidList.json?.items?.slice(0, 2)),
    );

    const voidRes = await req('POST', `/api/admin/invoices/${invId}/void`, { cookie: adminCookie });
    eq('作废新订单 200', [voidRes.status, voidRes.json?.invoice?.status], [200, 'void']);
    const count2 = await req('GET', '/api/admin/invoices/unpaid-count', { cookie: adminCookie });
    eq('作废后 unpaid_count 减 1', count2.json?.unpaid_count, count1.json?.unpaid_count - 1);

    dbRun('DELETE FROM invoices WHERE id = ?', invId);
    dbRun("DELETE FROM leads WHERE contact = '@tg_iso'");
    dbRun('DELETE FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?', 'tn_demo', MERCHANT_CHAT);
  }

  // ---------------------------------------------------------------- 无 token 实例
  section('无 TELEGRAM_TZ_BOT_KEY（18896 实例）');
  {
    const before = sentMessages((b) => String(b.chat_id) === CHAT_NO_TOKEN).length;
    const res = await webhook(messageUpdate(CHAT_NO_TOKEN, `/subscribe ${SUBSCRIBE_CODE}`), { base: BASE_NO_TOKEN });
    eq('无 token webhook 仍 200 {ok:true}', [res.status, res.json], [200, { ok: true }]);
    const row = dbGet("SELECT * FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", CHAT_NO_TOKEN);
    check('无 token 仍写入 chat', !!row);
    await sleep(300);
    eq('无 token 不调用 sendMessage', sentMessages((b) => String(b.chat_id) === CHAT_NO_TOKEN).length, before);

    const info = await req('GET', '/api/admin/telegram', { base: BASE_NO_TOKEN, cookie: adminCookie });
    check('无 token GET telegram', info.status === 200 && info.json?.configured === false && info.json?.webhook === null);
    check('无 token chats 含 555555', info.json?.chats?.some((c) => c.chat_id === CHAT_NO_TOKEN));
    const setup = await req('POST', '/api/admin/telegram/setup', { base: BASE_NO_TOKEN, cookie: adminCookie });
    eq('无 token setup 400', [setup.status, setup.json?.error], [400, 'telegram_not_configured']);
    const test = await req('POST', '/api/admin/telegram/test', { base: BASE_NO_TOKEN, cookie: adminCookie });
    eq('无 token test {sent:0}', [test.status, test.json], [200, { sent: 0 }]);
    const del = await req('DELETE', `/api/admin/telegram/chats/${CHAT_NO_TOKEN}`, { base: BASE_NO_TOKEN, cookie: adminCookie });
    eq('无 token 删除 chat 200', [del.status, del.json], [200, { ok: true }]);
  }

  // ---------------------------------------------------------------- audit 列表
  section('审计日志（telegram.*）');
  {
    for (const action of ['telegram.setup', 'telegram.test', 'telegram.chat_delete']) {
      const res = await req('GET', `/api/admin/audit?action=${action}`, { cookie: adminCookie });
      check(
        `audit 含 ${action}`,
        res.status === 200 &&
          res.json?.items?.length >= 1 &&
          res.json.items.every((a) => a.action === action && a.tenant_id === null && a.user_email === 'admin@klalbum.my'),
      );
    }
  }
}

try {
  await main();
} catch (err) {
  failures.push(`未捕获异常: ${err?.stack || err}`);
  console.error('\n未捕获异常:', err);
} finally {
  cleanupData();
  if (mockServer) {
    await new Promise((resolve) => mockServer.close(resolve));
  }
  try {
    db.close();
  } catch {
    // ignore
  }
}

console.log(`\n结果：${passed} 通过，${failures.length} 失败`);
if (failures.length > 0) {
  console.log('失败项：');
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}
