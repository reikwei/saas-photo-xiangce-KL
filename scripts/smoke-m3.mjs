#!/usr/bin/env node
// M3 后端 smoke 测试（自包含：启动 mock Telegram / mock CF API / wrangler dev --test-scheduled）。
//
// 覆盖：Cron 到期提醒（7/3/1 天 + KV 去重 + 审计）、宽限期后自动停用、每日备份到 R2（保留 7 天）、
// 总控发票（列表 / 标记已付 / 作废 / 续费延长）、官网线索（校验 / 通知 / 限流）、
// 自定义域名（Cloudflare for SaaS mock 成功 / 失败降级 / 状态刷新 / 删除 / resolve）、
// 商家 Telegram 绑定（bind-link → /start <token>、过期 token、/unbind、手动绑定成功/失败、
// 失败 3 次自动 unbound 且第 4 次不再调用 API、租户通知与平台通知路由、admin 回归）、
// 账号自助修改（PATCH /api/auth/account：名称/邮箱/密码、platform 与 owner）。
//
// 运行：npm run smoke:m3（脚本会自行应用本地迁移、启动并清理 wrangler dev 与 mock 进程）。

import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.SMOKE_M3_PORT || 18895);
const BASE = process.env.SMOKE_M3_BASE_URL || `http://127.0.0.1:${PORT}`;
const STATE_DIR = process.env.SMOKE_M3_STATE_DIR || '.wrangler/state-tg';
const TG_MOCK_PORT = Number(process.env.SMOKE_M3_TG_MOCK_PORT || 18798);
const CF_MOCK_PORT = Number(process.env.SMOKE_M3_CF_MOCK_PORT || 18799);
const TG_MOCK_BASE = `http://127.0.0.1:${TG_MOCK_PORT}`;
const CF_MOCK_BASE = `http://127.0.0.1:${CF_MOCK_PORT}`;
const TOKEN = 'test-token';
const WEBHOOK_SECRET = 'smoke-secret';
const SUBSCRIBE_CODE = 'smoke-subscribe-code';
const CF_TOKEN = 'smoke-token';
const RUN = Date.now().toString(36).toLowerCase().slice(-6);
const PASSWORD = 'Demo@12345';
const PASSWORD_HASH =
  'pbkdf2$100000$U1dGQ5uRfh6XLB7f/ABMPQ==$kktnRnHgUYXCFm0dABUUUaNz63NlizqW82f/FiR96VU=';
const ADMIN_EMAIL = 'admin@klalbum.my';
const ADMIN_PASSWORD = 'Admin@12345';
const ADMIN_HASH =
  'pbkdf2$100000$NEDPElmMV/lUFwIkHg9wvA==$dpvIgRpBf5hCDulJWIjrzmbYEgJjZ8ewq4eepeE2WKw=';
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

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

async function login(emailAddr, password) {
  const res = await req('POST', '/api/auth/login', { body: { email: emailAddr, password } });
  return { ...res, cookie: getCookie(res) };
}

async function waitFor(fn, timeoutMs = 5000, intervalMs = 50) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = await fn();
    if (value) return value;
    await sleep(intervalMs);
  }
  return null;
}

function mytDate(ms) {
  return new Date(ms + MYT_OFFSET_MS).toISOString().slice(0, 10);
}
function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- local state access
function findD1Db() {
  const dir = join(root, STATE_DIR, 'v3', 'd1', 'miniflare-D1DatabaseObject');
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
      const demo = db.prepare("SELECT id FROM tenants WHERE id = 'tn_demo'").get();
      const bindings = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'telegram_bindings'")
        .get();
      if (!demo || !bindings) {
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

const R2_ROOT = join(root, STATE_DIR, 'v3', 'r2');
const R2_DB_DIR = join(R2_ROOT, 'miniflare-R2BucketObject');
const BACKUP_BLOBS_DIR = join(R2_ROOT, 'kl-album-backup', 'blobs');

function listR2BucketDbs() {
  let files;
  try {
    files = readdirSync(R2_DB_DIR)
      .filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite')
      .map((f) => ({ f, mtime: statSync(join(R2_DB_DIR, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return [];
  }
  const dbs = [];
  for (const { f } of files) {
    try {
      const db = new DatabaseSync(join(R2_DB_DIR, f));
      const table = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = '_mf_objects'")
        .get();
      if (!table) {
        db.close();
        continue;
      }
      dbs.push({ db, path: join(R2_DB_DIR, f) });
    } catch {
      // try next
    }
  }
  return dbs;
}

function allR2BlobsDirs() {
  try {
    return readdirSync(R2_ROOT, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== 'miniflare-R2BucketObject')
      .map((d) => join(R2_ROOT, d.name, 'blobs'));
  } catch {
    return [];
  }
}

function findBackupBucketDb() {
  for (const found of listR2BucketDbs()) {
    try {
      const row = found.db.prepare("SELECT key FROM _mf_objects WHERE key LIKE 'backups/%' LIMIT 1").get();
      if (row) return found;
    } catch {
      // try next
    }
    found.db.close();
  }
  return null;
}

function clearBackupsR2() {
  const blobsDirs = allR2BlobsDirs();
  for (const found of listR2BucketDbs()) {
    try {
      const rows = found.db.prepare("SELECT key, blob_id FROM _mf_objects WHERE key LIKE 'backups/%'").all();
      for (const row of rows) {
        for (const dir of blobsDirs) {
          try {
            const blobPath = join(dir, row.blob_id);
            if (existsSync(blobPath)) unlinkSync(blobPath);
          } catch {
            // ignore blob cleanup errors
          }
        }
      }
      found.db.prepare("DELETE FROM _mf_objects WHERE key LIKE 'backups/%'").run();
    } catch (err) {
      console.error('清理 R2 backups 失败:', err);
    } finally {
      found.db.close();
    }
  }
}

function insertOldBackupObjects(dates) {
  const found = findBackupBucketDb();
  if (!found) throw new Error('找不到备份 bucket 的本地 R2 数据库（需先触发一次 Cron 写入今日备份）');
  mkdirSync(BACKUP_BLOBS_DIR, { recursive: true });
  try {
    for (const date of dates) {
      const key = `backups/kl-album-${date}.json`;
      const blobId = randomBytes(40).toString('hex');
      const content = JSON.stringify({ old: true, date });
      writeFileSync(join(BACKUP_BLOBS_DIR, blobId), content);
      const size = Buffer.byteLength(content);
      const etag = createHash('md5').update(content).digest('hex');
      const version = randomBytes(16).toString('hex');
      found.db
        .prepare(
          `INSERT OR REPLACE INTO _mf_objects
           (key, blob_id, version, size, etag, uploaded, checksums, http_metadata, custom_metadata)
           VALUES (?, ?, ?, ?, ?, ?, '{}', '{}', '{}')`,
        )
        .run(key, blobId, version, size, etag, Date.now());
    }
  } finally {
    found.db.close();
  }
}

function listBackupKeys() {
  const found = findBackupBucketDb();
  if (!found) return [];
  try {
    return found.db
      .prepare("SELECT key FROM _mf_objects WHERE key LIKE 'backups/%' ORDER BY key ASC")
      .all()
      .map((r) => r.key);
  } finally {
    found.db.close();
  }
}

function listMediaBackupKeys() {
  const backup = findBackupBucketDb();
  const backupPath = backup?.path ?? null;
  if (backup) backup.db.close();
  const keys = [];
  for (const found of listR2BucketDbs()) {
    if (found.path === backupPath) {
      found.db.close();
      continue;
    }
    try {
      for (const r of found.db.prepare("SELECT key FROM _mf_objects WHERE key LIKE 'backups/%'").all()) {
        keys.push(r.key);
      }
    } finally {
      found.db.close();
    }
  }
  return keys;
}

function readR2Object(key) {
  const found = findBackupBucketDb();
  if (!found) return null;
  try {
    const row = found.db.prepare('SELECT * FROM _mf_objects WHERE key = ?').get(key);
    if (!row) return null;
    const blobPath = join(BACKUP_BLOBS_DIR, row.blob_id);
    const body = existsSync(blobPath) ? readFileSync(blobPath, 'utf8') : null;
    return { row, body };
  } finally {
    found.db.close();
  }
}

function clearKvKeys() {
  try {
    dbRun('DELETE FROM rate_limits');
  } catch {
    // rate_limits 表可能尚未迁移
  }
  const dir = join(root, STATE_DIR, 'v3', 'kv', 'miniflare-KVNamespaceObject');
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
        "DELETE FROM _mf_entries WHERE key LIKE 'rl:%' OR key LIKE 'remind:%' OR key LIKE 'tg:bind:%' OR key = 'tg:bot_username' OR key = 'tg:webhook_secret_registered' OR key LIKE 'sessver:%' OR key LIKE 'tgall%'",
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

// ---------------------------------------------------------------- mock Telegram API
const tgMock = { requests: [], messageSeq: 0 };

function startTgMock() {
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const url = new URL(request.url, TG_MOCK_BASE);
      const send = (status, obj) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(obj));
      };
      if (request.method === 'GET' && url.pathname === '/_mock/requests') {
        return send(200, { requests: tgMock.requests });
      }
      if (request.method === 'POST' && url.pathname === '/_mock/reset') {
        tgMock.requests = [];
        tgMock.messageSeq = 0;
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
        tgMock.requests.push({ method, token, authOk, body: parsed });
        if (!authOk) return send(401, { ok: false, error_code: 401, description: 'Unauthorized' });
        if (method === 'getMe') {
          return send(200, { ok: true, result: { id: 1, is_bot: true, username: 'kl_album_bot' } });
        }
        if (method === 'sendMessage') {
          const chatId = String(parsed.chat_id ?? '');
          if (chatId.startsWith('999')) {
            return send(403, {
              ok: false,
              error_code: 403,
              description: 'Forbidden: bot was blocked by the user',
            });
          }
          if (chatId.startsWith('400')) {
            return send(400, { ok: false, error_code: 400, description: 'Bad Request: chat not found' });
          }
          tgMock.messageSeq++;
          return send(200, {
            ok: true,
            result: { message_id: tgMock.messageSeq, chat: { id: parsed.chat_id }, text: parsed.text },
          });
        }
        if (method === 'setWebhook') {
          return send(200, { ok: true, result: true, description: 'Webhook was set' });
        }
        if (method === 'getWebhookInfo') {
          return send(200, { ok: true, result: { url: '', pending_update_count: 0 } });
        }
        return send(200, { ok: true, result: true });
      }
      send(404, { ok: false, description: 'not found' });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(TG_MOCK_PORT, '127.0.0.1', () => resolve(server));
  });
}

function tgMessages(predicate) {
  return tgMock.requests.filter(
    (r) => r.method === 'sendMessage' && r.authOk && predicate(r.body || {}),
  );
}
function tgMessagesTo(chatId, textPredicate = () => true) {
  return tgMessages((b) => String(b.chat_id) === String(chatId) && textPredicate(String(b.text ?? '')));
}
async function waitForTg(predicate, count = 1, timeoutMs = 5000) {
  return waitFor(() => {
    const list = tgMessages(predicate);
    return list.length >= count ? list : null;
  }, timeoutMs);
}

// ---------------------------------------------------------------- mock Cloudflare API
const cfMock = { hostnames: [], requests: [], seq: 0 };

function startCfMock() {
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const url = new URL(request.url, CF_MOCK_BASE);
      const send = (status, obj) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(obj));
      };
      if (request.method === 'GET' && url.pathname === '/_mock/state') {
        return send(200, { hostnames: cfMock.hostnames, requests: cfMock.requests });
      }
      if (request.method === 'POST' && url.pathname === '/_mock/reset') {
        cfMock.hostnames = [];
        cfMock.requests = [];
        cfMock.seq = 0;
        return send(200, { ok: true });
      }
      const match = /^\/zones\/([^/]+)\/custom_hostnames(?:\/([^/]+))?$/.exec(url.pathname);
      if (!match) return send(404, { success: false, errors: [{ code: 404, message: 'not found' }] });
      const auth = request.headers.authorization || '';
      const authOk = auth === `Bearer ${CF_TOKEN}`;
      let parsed = {};
      try {
        parsed = JSON.parse(body || '{}');
      } catch {
        parsed = {};
      }
      cfMock.requests.push({
        method: request.method,
        zoneId: match[1],
        id: match[2] || null,
        hostname: parsed.hostname || null,
        ssl: parsed.ssl || null,
        authOk,
      });
      if (!authOk) {
        return send(401, { success: false, errors: [{ code: 10000, message: 'Authentication error' }] });
      }
      if (request.method === 'POST' && !match[2]) {
        if (String(parsed.hostname || '').includes('fail')) {
          return send(403, {
            success: false,
            errors: [{ code: 10000, message: 'mock custom hostname failure' }],
          });
        }
        if (cfMock.hostnames.some((h) => h.hostname === parsed.hostname)) {
          return send(400, { success: false, errors: [{ code: 1406, message: 'Duplicate custom hostname' }] });
        }
        const hostname = {
          id: `ch_m3_${++cfMock.seq}`,
          hostname: parsed.hostname,
          status: 'pending',
          ssl: { status: 'pending_validation' },
          ownership_verification: {
            type: 'txt',
            name: `_cf-custom-hostname.${parsed.hostname}`,
            value: 'mock-verify',
          },
        };
        cfMock.hostnames.push(hostname);
        return send(200, { success: true, errors: [], messages: [], result: hostname });
      }
      if (request.method === 'GET' && match[2]) {
        if (match[2] === 'ch_missing') {
          return send(404, { success: false, errors: [{ code: 404, message: 'not found' }] });
        }
        const found = cfMock.hostnames.find((h) => h.id === match[2]);
        if (!found) return send(404, { success: false, errors: [{ code: 404, message: 'not found' }] });
        return send(200, {
          success: true,
          errors: [],
          messages: [],
          result: { ...found, status: 'active', ssl: { status: 'active' } },
        });
      }
      if (request.method === 'DELETE' && match[2]) {
        const idx = cfMock.hostnames.findIndex((h) => h.id === match[2]);
        if (idx >= 0) cfMock.hostnames.splice(idx, 1);
        return send(200, { success: true, errors: [], messages: [], result: { id: match[2] } });
      }
      return send(404, { success: false, errors: [{ code: 404, message: 'not found' }] });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(CF_MOCK_PORT, '127.0.0.1', () => resolve(server));
  });
}

// ---------------------------------------------------------------- wrangler dev lifecycle
let devProc = null;
let devOutput = '';
let tgServer = null;
let cfServer = null;

function runWrangler(args, timeout = 120000) {
  const res = spawnSync('npx', ['wrangler', ...args], {
    cwd: root,
    shell: true,
    encoding: 'utf8',
    timeout,
  });
  return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '' };
}

function killPortWindows(port) {
  try {
    const out = spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout || '';
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      if (!line.includes(`:${port} `) || !line.includes('LISTENING')) continue;
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && /^\d+$/.test(pid)) pids.add(pid);
    }
    for (const pid of pids) {
      spawnSync('taskkill', ['/pid', pid, '/T', '/F'], { stdio: 'ignore' });
    }
  } catch {
    // ignore
  }
}

async function stopDev() {
  if (devProc) {
    const pid = devProc.pid;
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      try {
        process.kill(-pid, 'SIGTERM');
      } catch {
        try {
          devProc.kill('SIGTERM');
        } catch {
          // ignore
        }
      }
    }
    devProc = null;
  }
  for (let i = 0; i < 6; i++) {
    if (process.platform === 'win32') {
      killPortWindows(PORT);
    } else {
      spawnSync('bash', ['-c', `fuser -k ${PORT}/tcp 2>/dev/null || true`], { stdio: 'ignore' });
    }
    const free = await waitFor(async () => {
      try {
        await fetch(`${BASE}/api/public/demo/gate`, { signal: AbortSignal.timeout(800) });
        return false;
      } catch {
        return true;
      }
    }, 1500, 250);
    if (free) return;
  }
}

async function startDev() {
  if (process.platform === 'win32') killPortWindows(PORT);
  else spawnSync('bash', ['-c', `fuser -k ${PORT}/tcp 2>/dev/null || true`], { stdio: 'ignore' });
  await sleep(500);
  const args = [
    'wrangler',
    'dev',
    '--port',
    String(PORT),
    '--ip',
    '127.0.0.1',
    '--persist-to',
    STATE_DIR,
    '--test-scheduled',
    '--var',
    `CF_API_BASE:${CF_MOCK_BASE}`,
    '--var',
    `CF_API_TOKEN:${CF_TOKEN}`,
    '--var',
    `TELEGRAM_API_BASE:${TG_MOCK_BASE}`,
    '--var',
    `TELEGRAM_TZ_BOT_KEY:${TOKEN}`,
    '--var',
    `TELEGRAM_WEBHOOK_SECRET:${WEBHOOK_SECRET}`,
  ];
  devProc = spawn('npx', args, {
    cwd: root,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    detached: process.platform !== 'win32',
  });
  const append = (chunk) => {
    devOutput = (devOutput + chunk.toString()).slice(-8000);
  };
  devProc.stdout?.on('data', append);
  devProc.stderr?.on('data', append);
  const ready = await waitFor(async () => {
    try {
      const res = await fetch(`${BASE}/api/public/demo/gate`, { signal: AbortSignal.timeout(1500) });
      return res.status === 200;
    } catch {
      return false;
    }
  }, 120000, 500);
  if (!ready) {
    throw new Error(`wrangler dev 未就绪（${BASE}）。输出：\n${devOutput.slice(-3000)}`);
  }
}

// ---------------------------------------------------------------- DB helpers
let db = null;
function dbGet(sql, ...params) {
  return db.prepare(sql).get(...params);
}
function dbAll(sql, ...params) {
  return db.prepare(sql).all(...params);
}
function dbRun(sql, ...params) {
  return db.prepare(sql).run(...params);
}

const TEST_CHATS = [
  '700001',
  '700002',
  '700003',
  '700004',
  '700005',
  '710001',
  '710002',
  '710003',
  '710004',
  '700099',
  '999002',
  '999003',
];

function cleanupData() {
  try {
    const tenants = dbAll("SELECT id FROM tenants WHERE id LIKE 'tn_m3_%'");
    for (const t of tenants) {
      for (const table of [
        'media',
        'staff',
        'zones',
        'shop_settings',
        'channels',
        'invoices',
        'audit_logs',
        'users',
        'telegram_bindings',
        'visits',
        'visit_daily',
      ]) {
        dbRun(`DELETE FROM ${table} WHERE tenant_id = ?`, t.id);
      }
      dbRun('DELETE FROM tenants WHERE id = ?', t.id);
    }
    dbRun("DELETE FROM users WHERE email LIKE 'm3-%@smoke.kl'");
    dbRun("DELETE FROM leads WHERE shop_name LIKE 'M3烟测%' OR contact LIKE 'm3-%'");
    dbRun(
      "DELETE FROM audit_logs WHERE tenant_id LIKE 'tn_m3_%' OR action = 'system.backup' OR (tenant_id IS NULL AND (action LIKE 'telegram.%' OR target = 'system_config:tgall'))",
    );
    dbRun("DELETE FROM platform_settings WHERE key IN ('tgall_password','tgall_enabled','tg_channel_id','telegram_subscribe_code')");
    const placeholders = TEST_CHATS.map(() => '?').join(',');
    dbRun(
      `DELETE FROM telegram_bindings WHERE tenant_id LIKE 'tn_m3_%' OR (tenant_id = '' AND chat_id IN (${placeholders}))`,
      ...TEST_CHATS,
    );
    dbRun(
      "UPDATE users SET name = '平台管理员', password_hash = ? WHERE email = ?",
      ADMIN_HASH,
      ADMIN_EMAIL,
    );
    clearKvKeys();
  } catch (err) {
    console.error('清理测试数据失败:', err);
  }
}

function insertTenant(t) {
  dbRun(
    `INSERT INTO tenants (id, slug, name, plan, status, trial_ends_at, period_ends_at, custom_domain, route_status, route_error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', NULL)`,
    t.id,
    t.slug,
    t.name,
    t.plan || 'pro',
    t.status || 'active',
    t.trial_ends_at ?? null,
    t.period_ends_at ?? null,
    t.custom_domain ?? null,
  );
}
function insertOwner(tenantId, email, name) {
  const id = `us_m3_${RUN}_${Math.random().toString(36).slice(2, 8)}`;
  dbRun(
    `INSERT INTO users (id, tenant_id, email, password_hash, name, role, staff_id, active)
     VALUES (?, ?, ?, ?, ?, 'owner', NULL, 1)`,
    id,
    tenantId,
    email,
    PASSWORD_HASH,
    name,
  );
  return id;
}
function insertFrontdesk(tenantId, email, name) {
  const id = `us_m3_${RUN}_${Math.random().toString(36).slice(2, 8)}`;
  dbRun(
    `INSERT INTO users (id, tenant_id, email, password_hash, name, role, staff_id, active)
     VALUES (?, ?, ?, ?, ?, 'frontdesk', NULL, 1)`,
    id,
    tenantId,
    email,
    PASSWORD_HASH,
    name,
  );
  return id;
}
function insertShop(tenantId, shopName) {
  dbRun(
    `INSERT INTO shop_settings (tenant_id, shop_name, theme, watermark, lang, updated_at)
     VALUES (?, ?, 'dark', 0, 'zh,en', ?)`,
    tenantId,
    shopName,
    new Date().toISOString(),
  );
}
function insertBinding(tenantId, chatId, opts = {}) {
  const id = `tb_m3_${RUN}_${Math.random().toString(36).slice(2, 8)}`;
  dbRun(
    `INSERT INTO telegram_bindings (id, tenant_id, chat_id, username, first_name, status, fail_count, last_error, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    id,
    tenantId,
    chatId,
    opts.username ?? null,
    opts.first_name ?? null,
    opts.status ?? 'active',
    opts.fail_count ?? 0,
    opts.last_error ?? null,
  );
  return id;
}

function webhookUpdate(chatId, text, extra = {}) {
  const username = extra.username ?? 'm3_user';
  const firstName = extra.first_name ?? 'M3烟测';
  return {
    update_id: Math.floor(Math.random() * 1_000_000),
    message: {
      message_id: 1,
      chat: { id: Number(chatId), type: 'private', username, first_name: firstName },
      from: { id: Number(chatId), username, first_name: firstName },
      text,
    },
  };
}
async function webhook(update) {
  return req('POST', '/api/telegram/webhook', {
    body: update,
    headers: { 'X-Telegram-Bot-Api-Secret-Token': WEBHOOK_SECRET },
  });
}

async function triggerScheduled() {
  const res = await fetch(`${BASE}/__scheduled?cron=${encodeURIComponent('0 18 * * *')}`);
  const text = await res.text();
  return { status: res.status, text };
}

// ---------------------------------------------------------------- test data ids
const T1 = `tn_m3_${RUN}_t1`;
const T2 = `tn_m3_${RUN}_t2`;
const T3 = `tn_m3_${RUN}_t3`;
const T4 = `tn_m3_${RUN}_t4`;
const R7 = `tn_m3_${RUN}_r7`;
const R3 = `tn_m3_${RUN}_r3`;
const R1 = `tn_m3_${RUN}_r1`;
const EXP = `tn_m3_${RUN}_exp`;
const GRACE = `tn_m3_${RUN}_gr`;
const slugT1 = `m3${RUN}t1`;
const slugT2 = `m3${RUN}t2`;
const slugT3 = `m3${RUN}t3`;
const slugT4 = `m3${RUN}t4`;
const slugR7 = `m3${RUN}r7`;
const slugR3 = `m3${RUN}r3`;
const slugR1 = `m3${RUN}r1`;
const slugExp = `m3${RUN}exp`;
const slugGrace = `m3${RUN}gr`;
const emailT1 = `m3-${RUN}-t1@smoke.kl`;
const emailT2 = `m3-${RUN}-t2@smoke.kl`;
const emailT3 = `m3-${RUN}-t3@smoke.kl`;
const emailT4 = `m3-${RUN}-t4@smoke.kl`;
const emailFrontdesk = `m3-${RUN}-fd@smoke.kl`;
const emailFrontdesk4 = `m3-${RUN}-fd4@smoke.kl`;
const PLATFORM_CHAT = '700001';

async function main() {
  // 1) 迁移 + 清理 + 准备旧备份对象
  const mig = runWrangler(['d1', 'migrations', 'apply', 'kl-album', '--local', '--persist-to', STATE_DIR]);
  if (mig.status !== 0) {
    throw new Error(`本地迁移失败：\n${mig.stdout}\n${mig.stderr}`);
  }
  db = findD1Db();
  if (!db) throw new Error(`找不到 ${STATE_DIR} 的本地 D1（需要 tn_demo 与 telegram_bindings）`);
  cleanupData();
  dbRun(
    "INSERT OR REPLACE INTO platform_settings (key, value, updated_at) VALUES ('telegram_subscribe_code', ?, datetime('now'))",
    SUBSCRIBE_CODE,
  );
  clearBackupsR2();

  const today = mytDate(Date.now());
  const oldDates = [];
  for (let i = 10; i >= 3; i--) oldDates.push(addDays(today, -i));

  // 2) 启动 mock 与 dev
  tgServer = await startTgMock();
  cfServer = await startCfMock();
  await startDev();
  console.log(`smoke:m3 run ${RUN} @ ${BASE} (mock TG ${TG_MOCK_BASE}, mock CF ${CF_MOCK_BASE})`);

  // 3) 准备基础测试租户
  const future30 = new Date(Date.now() + 30 * DAY_MS).toISOString();
  insertTenant({ id: T1, slug: slugT1, name: 'M3烟测店', plan: 'pro', status: 'active', period_ends_at: future30 });
  insertOwner(T1, emailT1, 'M3店长');
  insertFrontdesk(T1, emailFrontdesk, 'M3前台');
  insertShop(T1, 'M3烟测店');
  insertTenant({ id: T2, slug: slugT2, name: 'M3发票店', plan: 'pro', status: 'trial', trial_ends_at: future30 });
  insertOwner(T2, emailT2, 'M3发票店长');
  insertShop(T2, 'M3发票店');
  insertTenant({ id: T3, slug: slugT3, name: 'M3月末店', plan: 'pro', status: 'active', period_ends_at: '2027-01-31T23:59:59.000Z' });
  insertOwner(T3, emailT3, 'M3月末店长');
  insertShop(T3, 'M3月末店');
  insertTenant({ id: T4, slug: slugT4, name: 'M3旗舰店', plan: 'premium', status: 'active', period_ends_at: future30 });
  const ownerT4Id = insertOwner(T4, emailT4, 'M3旗舰店长');
  insertFrontdesk(T4, emailFrontdesk4, 'M3旗舰前台');
  insertShop(T4, 'M3旗舰店');

  const adminLogin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  check('平台管理员登录 200', adminLogin.status === 200 && !!adminLogin.cookie, `status ${adminLogin.status}`);
  const adminCookie = adminLogin.cookie;
  const ownerT1Login = await login(emailT1, PASSWORD);
  check('T1 owner 登录 200', ownerT1Login.status === 200 && !!ownerT1Login.cookie, `status ${ownerT1Login.status}`);
  const ownerT1Cookie = ownerT1Login.cookie;
  const fdLogin = await login(emailFrontdesk, PASSWORD);
  const fdCookie = fdLogin.cookie;

  // ================================================================ Telegram 绑定
  section('Telegram 平台绑定 /subscribe 与商家绑定');
  {
    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const start = await webhook(webhookUpdate(PLATFORM_CHAT, `/subscribe ${SUBSCRIBE_CODE}`, { username: 'platform_user', first_name: '平台' }));
    eq('/subscribe 返回 200 {ok:true}', [start.status, start.json], [200, { ok: true }]);
    const msgs = await waitForTg(
      (b) => String(b.chat_id) === PLATFORM_CHAT && String(b.text).includes('已订阅平台通知'),
    );
    check('平台 /subscribe 回复', !!msgs);
    const row = dbGet("SELECT * FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", PLATFORM_CHAT);
    check(
      '平台绑定入库（tenant_id=\'\' / active / fail_count 0）',
      row && row.status === 'active' && row.fail_count === 0 && row.username === 'platform_user',
      JSON.stringify(row),
    );

    const appTg = await req('GET', '/api/app/telegram', { cookie: ownerT1Cookie });
    check('GET /api/app/telegram 200', appTg.status === 200, `status ${appTg.status} ${appTg.text.slice(0, 200)}`);
    eq('configured true + bot_username', [appTg.json?.configured, appTg.json?.bot_username], [true, 'kl_album_bot']);
    eq('初始 bindings 为空', appTg.json?.bindings, []);

    const fdLink = await req('POST', '/api/app/telegram/bind-link', { cookie: fdCookie });
    eq('frontdesk 生成绑定链接 403', [fdLink.status, fdLink.json?.error], [403, 'forbidden']);

    const link = await req('POST', '/api/app/telegram/bind-link', { cookie: ownerT1Cookie });
    check('bind-link 200', link.status === 200, `status ${link.status} ${link.text.slice(0, 200)}`);
    const url = String(link.json?.url || '');
    const tokenMatch = /^https:\/\/t\.me\/kl_album_bot\?start=([0-9a-f]{48})$/.exec(url);
    check('bind-link url 格式（48 hex token）', !!tokenMatch, url);
    eq('bind-link expires_in 600', link.json?.expires_in, 600);
    const token = tokenMatch?.[1] ?? '';
    check('KV 存 tg:bind:<token>', !!kvGet(`tg:bind:${token}`), `key tg:bind:${token}`);

    // /start <token> 绑定成功
    const bindStart = await webhook(webhookUpdate('700002', `/start ${token}`, { username: 'shop_user', first_name: '店长TG' }));
    eq('/start <token> 返回 200', [bindStart.status, bindStart.json], [200, { ok: true }]);
    const bindReply = await waitForTg(
      (b) => String(b.chat_id) === '700002' && String(b.text).includes('已绑定「M3烟测店」相册通知'),
    );
    check('绑定成功回复文案', !!bindReply, JSON.stringify(tgMock.requests.slice(-3)));
    eq(
      '绑定成功回复全文',
      bindReply?.[0]?.body?.text,
      '✅ 已绑定「M3烟测店」相册通知：到期提醒会推送到这里。发送 /unbind 可解除绑定。',
    );
    const boundRow = dbGet('SELECT * FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?', T1, '700002');
    check(
      '租户绑定入库（active / fail_count 0 / username）',
      boundRow && boundRow.status === 'active' && boundRow.fail_count === 0 && boundRow.username === 'shop_user' && boundRow.first_name === '店长TG',
      JSON.stringify(boundRow),
    );

    // 过期/无效 token
    const expired = await webhook(webhookUpdate('700003', '/start deadbeefdeadbeef'));
    eq('过期 token 返回 200', [expired.status, expired.json], [200, { ok: true }]);
    const expiredReply = await waitForTg(
      (b) => String(b.chat_id) === '700003' && String(b.text).includes('绑定链接已过期'),
    );
    check('过期 token 回复文案', !!expiredReply);
    eq('过期 token 回复全文', expiredReply?.[0]?.body?.text, '绑定链接已过期，请回到商家后台重新获取。');
    eq('过期 token 不建绑定', dbGet('SELECT id FROM telegram_bindings WHERE chat_id = ?', '700003'), undefined);

    // 手动绑定成功
    const manualOk = await req('POST', '/api/app/telegram/bind', {
      cookie: ownerT1Cookie,
      body: { chat_id: '700004' },
    });
    check('手动绑定成功 200', manualOk.status === 200 && manualOk.json?.ok === true, `status ${manualOk.status} ${manualOk.text.slice(0, 200)}`);
    const manualMsg = await waitForTg(
      (b) => String(b.chat_id) === '700004' && b.text === '✅ 已绑定「M3烟测店」相册通知',
    );
    check('手动绑定发送测试消息', !!manualMsg);
    const manualRow = dbGet('SELECT * FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?', T1, '700004');
    check('手动绑定入库 active', manualRow && manualRow.status === 'active' && manualRow.fail_count === 0);

    // 手动绑定失败（999* 被 mock 拒绝）
    const manualFail = await req('POST', '/api/app/telegram/bind', {
      cookie: ownerT1Cookie,
      body: { chat_id: '999001' },
    });
    eq(
      '手动绑定失败 400 telegram_send_failed',
      [manualFail.status, manualFail.json?.error, manualFail.json?.description],
      [400, 'telegram_send_failed', 'Forbidden: bot was blocked by the user'],
    );
    eq('失败不建绑定', dbGet('SELECT id FROM telegram_bindings WHERE chat_id = ?', '999001'), undefined);

    const badChat = await req('POST', '/api/app/telegram/bind', {
      cookie: ownerT1Cookie,
      body: { chat_id: 'abc123' },
    });
    eq('非法 chat_id 400', [badChat.status, badChat.json?.error], [400, 'invalid_request']);

    // 测试消息
    const testRes = await req('POST', '/api/app/telegram/test', { cookie: ownerT1Cookie });
    eq('POST /api/app/telegram/test {sent:2}', [testRes.status, testRes.json], [200, { sent: 2 }]);
    const testMsgs = await waitForTg(
      (b) => b.text === '🔔 相册通知机器人测试消息' && ['700002', '700004'].includes(String(b.chat_id)),
      2,
    );
    check('测试消息发给 2 个 active 绑定', !!testMsgs && testMsgs.length === 2);

    // 失败 3 次自动 unbound，第 4 次不再调用 API
    insertBinding(T1, '999002', { status: 'active', fail_count: 0 });
    for (let i = 0; i < 3; i++) {
      await req('POST', '/api/app/telegram/test', { cookie: ownerT1Cookie });
    }
    const failRow = dbGet('SELECT * FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?', T1, '999002');
    check(
      '失败 3 次 → status unbound / fail_count 3 / last_error / unbound_at',
      failRow &&
        failRow.status === 'unbound' &&
        failRow.fail_count === 3 &&
        String(failRow.last_error).includes('bot was blocked') &&
        typeof failRow.unbound_at === 'string',
      JSON.stringify(failRow),
    );
    const callsBefore = tgMessagesTo('999002').length;
    eq('999002 共被调用 3 次', callsBefore, 3);
    const fourth = await req('POST', '/api/app/telegram/test', { cookie: ownerT1Cookie });
    eq('第 4 次 test 只发给 2 个 active 绑定', [fourth.status, fourth.json], [200, { sent: 2 }]);
    await sleep(200);
    eq('第 4 次不再调用 999002', tgMessagesTo('999002').length, 3);

    const appTg2 = await req('GET', '/api/app/telegram', { cookie: ownerT1Cookie });
    const unboundItem = (appTg2.json?.bindings ?? []).find((b) => b.chat_id === '999002');
    check(
      'GET /api/app/telegram 显示 unbound（含 fail_count/last_error/unbound_at）',
      unboundItem &&
        unboundItem.status === 'unbound' &&
        unboundItem.fail_count === 3 &&
        String(unboundItem.last_error).includes('bot was blocked') &&
        typeof unboundItem.unbound_at === 'string',
      JSON.stringify(unboundItem),
    );

    // 成功发送重置 fail_count
    insertBinding(T1, '700005', { status: 'active', fail_count: 2, last_error: 'old error' });
    await req('POST', '/api/app/telegram/test', { cookie: ownerT1Cookie });
    const resetRow = dbGet('SELECT * FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?', T1, '700005');
    check(
      '发送成功重置 fail_count=0 / last_error=null / last_ok_at',
      resetRow && resetRow.fail_count === 0 && resetRow.last_error === null && typeof resetRow.last_ok_at === 'string',
      JSON.stringify(resetRow),
    );

    // /unbind
    const unbind = await webhook(webhookUpdate('700002', '/unbind'));
    eq('/unbind 返回 200', [unbind.status, unbind.json], [200, { ok: true }]);
    const unbindReply = await waitForTg(
      (b) => String(b.chat_id) === '700002' && b.text === '已解除相册通知绑定。',
    );
    check('/unbind 回复', !!unbindReply);
    eq('/unbind 删除租户绑定', dbGet('SELECT id FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?', T1, '700002'), undefined);
    const unbind2 = await webhook(webhookUpdate('700002', '/unbind'));
    eq('/unbind 再次 200', [unbind2.status, unbind2.json], [200, { ok: true }]);
    const unbindReply2 = await waitForTg(
      (b) => String(b.chat_id) === '700002' && b.text === '当前没有绑定。',
    );
    check('无绑定 /unbind 回复「当前没有绑定。」', !!unbindReply2);
    check('平台绑定不受 /unbind 影响', !!dbGet("SELECT id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ?", PLATFORM_CHAT));

    // DELETE binding
    const delBinding = await req('DELETE', '/api/app/telegram/bindings/700004', { cookie: ownerT1Cookie });
    eq('DELETE 绑定 200', [delBinding.status, delBinding.json], [200, { ok: true }]);
    eq('DELETE 绑定已删除', dbGet('SELECT id FROM telegram_bindings WHERE tenant_id = ? AND chat_id = ?', T1, '700004'), undefined);

    // 举报通知：平台 + 租户
    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const rebind = await req('POST', '/api/app/telegram/bind', {
      cookie: ownerT1Cookie,
      body: { chat_id: '700002' },
    });
    check('重新手动绑定 700002', rebind.status === 200);
    await sleep(100);
    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const reportRes = await req('POST', `/api/public/${slugT1}/report`, {
      body: { reason: `M3投诉-${RUN}`, detail: '详情', contact: '@m3_tg' },
    });
    eq('投诉 200', [reportRes.status, reportRes.json?.ok], [200, true]);
    const platformReport = await waitForTg(
      (b) => String(b.chat_id) === PLATFORM_CHAT && String(b.text).includes('🚩 新投诉') && String(b.text).includes(`M3投诉-${RUN}`),
    );
    await sleep(400);
    const tenantReport = tgMessagesTo('700002', (t) => t.includes('🚩 新投诉'));
    check('举报通知发给平台绑定', !!platformReport);
    check('投诉通知不发给租户绑定', tenantReport.length === 0, JSON.stringify(tenantReport));
    check('投诉通知含店铺名与 slug', String(platformReport?.[0]?.body?.text).includes('店铺：M3烟测店（' + slugT1 + '）'), platformReport?.[0]?.body?.text);

    // 总控 Telegram 回归
    const adminTg = await req('GET', '/api/admin/telegram', { cookie: adminCookie });
    check('GET /api/admin/telegram 200', adminTg.status === 200);
    eq('admin configured true', adminTg.json?.configured, true);
    const platformItem = (adminTg.json?.chats ?? []).find((c) => c.chat_id === PLATFORM_CHAT);
    check(
      'admin chats 含平台绑定（status/fail_count/last_error）',
      platformItem && platformItem.status === 'active' && platformItem.fail_count === 0 && 'last_error' in platformItem,
      JSON.stringify(platformItem),
    );
    check(
      'admin chats 不含租户绑定',
      !(adminTg.json?.chats ?? []).some((c) => c.chat_id === '700002'),
      JSON.stringify(adminTg.json?.chats),
    );
    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const adminTest = await req('POST', '/api/admin/telegram/test', { cookie: adminCookie });
    eq('admin test 只发平台绑定 {sent:1}', [adminTest.status, adminTest.json], [200, { sent: 1 }]);
    const adminTestMsg = await waitForTg((b) => String(b.chat_id) === PLATFORM_CHAT && b.text === '🔔 相册通知机器人测试消息');
    check('admin test 消息发给平台绑定', !!adminTestMsg);
    eq('admin test 不发租户绑定', tgMessagesTo('700002').length, 0);
    const adminDel = await req('DELETE', `/api/admin/telegram/chats/${PLATFORM_CHAT}`, { cookie: adminCookie });
    eq('admin 删除平台绑定 200', [adminDel.status, adminDel.json], [200, { ok: true }]);
    const adminDel2 = await req('DELETE', `/api/admin/telegram/chats/${PLATFORM_CHAT}`, { cookie: adminCookie });
    eq('admin 重复删除 404', [adminDel2.status, adminDel2.json?.error], [404, 'not_found']);
    // 重新订阅平台绑定供后续测试
    await webhook(webhookUpdate(PLATFORM_CHAT, `/subscribe ${SUBSCRIBE_CODE}`, { username: 'platform_user', first_name: '平台' }));
    await sleep(150);
  }

  // ================================================================ 聚合相册 tgall
  section('聚合相册 tgall（总控配置 / 频道测试 / 菜单按钮）');
  {
    dbRun("DELETE FROM platform_settings WHERE key IN ('tgall_password','tgall_enabled','tg_channel_id')");
    clearKvKeys();
    const cfg0 = await req('GET', '/api/admin/system-config', { cookie: adminCookie });
    eq(
      'system-config 默认 tgall',
      [cfg0.status, cfg0.json?.tgall, cfg0.json?.telegram_channel],
      [200, { enabled: true, has_password: false }, { channel_id: '' }],
    );

    const badPwd = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { tgall_password: '12' },
    });
    eq(
      'tgall_password 非 4 位 400',
      [badPwd.status, badPwd.json?.error, badPwd.json?.issues?.[0]?.path],
      [400, 'invalid_request', 'tgall_password'],
    );
    const badChannel = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { tg_channel_id: 'bad channel' },
    });
    eq(
      'tg_channel_id 非法 400',
      [badChannel.status, badChannel.json?.error, badChannel.json?.issues?.[0]?.path],
      [400, 'invalid_request', 'tg_channel_id'],
    );
    const badChannel2 = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { tg_channel_id: '@abc' },
    });
    eq('tg_channel_id @ 太短 400', [badChannel2.status, badChannel2.json?.error], [400, 'invalid_request']);

    const savedPwd = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { tgall_password: '5678' },
    });
    eq(
      'PATCH tgall_password 5678（不回传明文只返回 has_password）',
      [
        savedPwd.status,
        savedPwd.json?.tgall?.has_password,
        savedPwd.json?.tgall?.enabled,
        savedPwd.json?.tgall?.password,
        JSON.stringify(savedPwd.json).includes('5678'),
      ],
      [200, true, true, undefined, false],
    );
    const pwdAudit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'system_config.update' AND target = 'system_config:tgall' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check(
      'audit system_config.update tgall 只记字段名',
      pwdAudit && pwdAudit.detail.includes('tgall_password') && !pwdAudit.detail.includes('5678'),
      pwdAudit?.detail,
    );

    const oldUnlock = await req('POST', '/api/public/tgall/unlock', { body: { password: '1234' } });
    eq('改密后旧密码 403', [oldUnlock.status, oldUnlock.json?.error], [403, '密码错误']);
    const newUnlock = await req('POST', '/api/public/tgall/unlock', { body: { password: '5678' } });
    eq('新密码解锁 200', [newUnlock.status, newUnlock.json?.ok], [200, true]);
    const setCookies =
      typeof newUnlock.headers.getSetCookie === 'function'
        ? newUnlock.headers.getSetCookie()
        : [newUnlock.headers.get('set-cookie')].filter(Boolean);
    const tgallCookie = (setCookies.find((sc) => sc.startsWith('kl_tgall=')) ?? '').split(';')[0];
    check('tgall cookie 已设置', /^kl_tgall=[a-f0-9]{32}$/.test(tgallCookie), tgallCookie);

    const disabled = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { tgall_enabled: false },
    });
    eq('PATCH tgall_enabled false', [disabled.status, disabled.json?.tgall?.enabled], [200, false]);
    const listDisabled = await req('GET', '/api/public/tgall', { cookie: tgallCookie });
    eq('关闭后 GET tgall 403 disabled', [listDisabled.status, listDisabled.json?.error], [403, 'disabled']);
    const enabled = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { tgall_enabled: true },
    });
    eq('PATCH tgall_enabled true', [enabled.status, enabled.json?.tgall?.enabled], [200, true]);
    const listEnabled = await req('GET', '/api/public/tgall', { cookie: tgallCookie });
    eq('重新开启后 GET tgall 200', listEnabled.status, 200);

    const noChannel = await req('POST', '/api/admin/telegram/channel/test', { cookie: adminCookie });
    eq('未配置频道 400 channel_not_configured', [noChannel.status, noChannel.json?.error], [400, 'channel_not_configured']);

    const savedChannel = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { tg_channel_id: ' @testchannel ' },
    });
    eq(
      'PATCH tg_channel_id @testchannel',
      [savedChannel.status, savedChannel.json?.telegram_channel?.channel_id],
      [200, '@testchannel'],
    );
    const channelAudit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'system_config.update' AND target = 'system_config:tgall' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check(
      'audit tg_channel_id 只记字段名',
      channelAudit && channelAudit.detail.includes('tg_channel_id') && !channelAudit.detail.includes('@testchannel'),
      channelAudit?.detail,
    );

    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const channelTest = await req('POST', '/api/admin/telegram/channel/test', { cookie: adminCookie });
    eq(
      '频道测试 200 {ok:true}',
      [channelTest.status, channelTest.json?.ok, channelTest.json?.description],
      [200, true, 'Message sent'],
    );
    const sentChannel = await waitForTg(
      (b) => String(b.chat_id) === '@testchannel' && String(b.text).includes('樱花相册频道测试消息'),
    );
    check('mock 收到频道测试 sendMessage', !!sentChannel, JSON.stringify(tgMock.requests));
    eq(
      '频道测试文案',
      sentChannel?.[0]?.body?.text,
      '🔔 樱花相册频道测试消息：频道已连通，后续会在这里推送各店今日在岗。',
    );
    const channelTestAudit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'telegram.channel_test' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check('audit telegram.channel_test', !!channelTestAudit && channelTestAudit.tenant_id === null, JSON.stringify(channelTestAudit));

    const failChannel = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { tg_channel_id: '999123456' },
    });
    eq(
      'PATCH 数字频道 ID',
      [failChannel.status, failChannel.json?.telegram_channel?.channel_id],
      [200, '999123456'],
    );
    const channelFail = await req('POST', '/api/admin/telegram/channel/test', { cookie: adminCookie });
    eq(
      '频道测试失败返回 {ok:false, description}',
      [channelFail.status, channelFail.json?.ok, channelFail.json?.description],
      [200, false, 'Forbidden: bot was blocked by the user'],
    );

    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const menu = await req('POST', '/api/admin/telegram/menu', { cookie: adminCookie });
    eq(
      '设置菜单按钮 200 {ok:true}',
      [menu.status, menu.json?.ok, menu.json?.description],
      [200, true, 'Menu button set'],
    );
    const setMenuReq = await waitFor(
      () => tgMock.requests.find((r) => r.method === 'setChatMenuButton'),
      3000,
    );
    check('mock 收到 setChatMenuButton', !!setMenuReq, JSON.stringify(tgMock.requests));
    eq('菜单按钮 payload', setMenuReq?.body, {
      menu_button: { type: 'web_app', text: '今日在岗', web_app: { url: 'https://photo.welotg.com/tgall' } },
    });
    const menuAudit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'telegram.menu' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check('audit telegram.menu', !!menuAudit && menuAudit.tenant_id === null, JSON.stringify(menuAudit));

    dbRun("DELETE FROM platform_settings WHERE key IN ('tgall_password','tgall_enabled','tg_channel_id')");
    clearKvKeys();
    const cfgRestored = await req('GET', '/api/admin/system-config', { cookie: adminCookie });
    eq(
      '清理后 tgall 恢复默认',
      [cfgRestored.json?.tgall, cfgRestored.json?.telegram_channel],
      [{ enabled: true, has_password: false }, { channel_id: '' }],
    );
  }

  // ================================================================ 官网线索
  section('官网线索 POST /api/leads');
  {
    clearKvKeys();
    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const lead1 = await req('POST', '/api/leads', {
      body: {
        shop_name: 'M3烟测线索店',
        contact: '陈先生',
        phone: '60123456789',
        email: 'lead@example.com',
        message: '想了解价格',
      },
    });
    eq('线索创建 201 {ok:true}', [lead1.status, lead1.json], [201, { ok: true }]);
    const leadRow = dbGet("SELECT * FROM leads WHERE shop_name = 'M3烟测线索店' ORDER BY created_at DESC LIMIT 1");
    check(
      '线索入库（status new / 字段）',
      leadRow &&
        leadRow.status === 'new' &&
        leadRow.contact === '陈先生' &&
        leadRow.phone === '60123456789' &&
        leadRow.email === 'lead@example.com' &&
        leadRow.message === '想了解价格',
      JSON.stringify(leadRow),
    );
    const leadMsg = await waitForTg(
      (b) => String(b.chat_id) === PLATFORM_CHAT && b.text === '📩 新线索：M3烟测线索店｜陈先生｜60123456789｜想了解价格',
    );
    check('平台绑定收到新线索通知', !!leadMsg, JSON.stringify(tgMock.requests.slice(-3)));

    const lead2 = await req('POST', '/api/leads', { body: { shop_name: 'M3烟测线索店2', contact: '李小姐' } });
    eq('线索最小字段 201', [lead2.status, lead2.json], [201, { ok: true }]);
    const leadMsg2 = await waitForTg(
      (b) => String(b.chat_id) === PLATFORM_CHAT && b.text === '📩 新线索：M3烟测线索店2｜李小姐｜-｜-',
    );
    check('线索缺省字段显示 -', !!leadMsg2);

    const badLead = await req('POST', '/api/leads', { body: { shop_name: '', contact: 'x' } });
    eq('缺 shop_name 400', [badLead.status, badLead.json?.error], [400, 'invalid_request']);
    const longLead = await req('POST', '/api/leads', { body: { shop_name: 'a'.repeat(101), contact: 'x' } });
    eq('shop_name 过长 400', [longLead.status, longLead.json?.error], [400, 'invalid_request']);
    const badEmail = await req('POST', '/api/leads', { body: { shop_name: 'M3烟测线索店3', contact: 'x', email: 'not-email' } });
    eq('非法 email 400', [badEmail.status, badEmail.json?.error], [400, 'invalid_request']);

    // 已用 5 次（2 成功 + 3 失败），第 6 次应 429
    const limited = await req('POST', '/api/leads', { body: { shop_name: 'M3烟测线索店4', contact: '王先生' } });
    eq('第 6 次限流 429', [limited.status, limited.json?.error], [429, 'rate_limited']);
  }

  // ================================================================ 总控发票
  section('总控发票 GET / mark-paid / void');
  {
    const ownerT2 = await login(emailT2, PASSWORD);
    const ownerT2Cookie = ownerT2.cookie;
    const ownerT3 = await login(emailT3, PASSWORD);
    const ownerT3Cookie = ownerT3.cookie;

    const noAuth = await req('GET', '/api/admin/invoices');
    eq('未登录 401', [noAuth.status, noAuth.json?.error], [401, 'unauthorized']);
    const ownerForbidden = await req('GET', '/api/admin/invoices', { cookie: ownerT2Cookie });
    eq('owner 访问 403', [ownerForbidden.status, ownerForbidden.json?.error], [403, 'forbidden']);

    const renewMonth = await req('POST', '/api/app/billing/renew', { cookie: ownerT2Cookie, body: { cycle: 'month' } });
    check('月付续费 201 带 cycle', renewMonth.status === 201 && renewMonth.json?.invoice?.cycle === 'month', renewMonth.text.slice(0, 200));
    const invMonth = renewMonth.json?.invoice;
    eq('月付金额 50', invMonth?.amount, 50);
    const renewYear = await req('POST', '/api/app/billing/renew', { cookie: ownerT2Cookie, body: { cycle: 'year' } });
    check('年付续费 201 带 cycle', renewYear.status === 201 && renewYear.json?.invoice?.cycle === 'year', renewYear.text.slice(0, 200));
    const invYear = renewYear.json?.invoice;
    eq('年付金额 500', invYear?.amount, 500);

    const list = await req('GET', `/api/admin/invoices?tenant_id=${T2}`, { cookie: adminCookie });
    check('GET /api/admin/invoices 200', list.status === 200, `status ${list.status} ${list.text.slice(0, 200)}`);
    eq('发票列表 total 2 / page 1 / page_size 20', [list.json?.total, list.json?.page, list.json?.page_size], [2, 1, 20]);
    const itemMonth = (list.json?.items ?? []).find((i) => i.id === invMonth.id);
    check(
      '列表项字段（tenant_name/tenant_slug/cycle/amount/status）',
      itemMonth &&
        itemMonth.tenant_name === 'M3发票店' &&
        itemMonth.tenant_slug === slugT2 &&
        itemMonth.cycle === 'month' &&
        itemMonth.amount === 50 &&
        itemMonth.status === 'unpaid' &&
        itemMonth.method === null &&
        itemMonth.paid_at === null,
      JSON.stringify(itemMonth),
    );
    const listUnpaid = await req('GET', `/api/admin/invoices?tenant_id=${T2}&status=unpaid`, { cookie: adminCookie });
    eq('status=unpaid 过滤 2', listUnpaid.json?.total, 2);
    const listPaid = await req('GET', `/api/admin/invoices?tenant_id=${T2}&status=paid`, { cookie: adminCookie });
    eq('status=paid 过滤 0', listPaid.json?.total, 0);

    // mark-paid 月付（duitnow）
    const paidMonth = await req('POST', `/api/admin/invoices/${invMonth.id}/mark-paid`, {
      cookie: adminCookie,
      body: { method: 'duitnow' },
    });
    check('mark-paid 月付 200', paidMonth.status === 200, `status ${paidMonth.status} ${paidMonth.text.slice(0, 200)}`);
    eq(
      '月付发票状态 paid / method duitnow / paid_at',
      [paidMonth.json?.invoice?.status, paidMonth.json?.invoice?.method, typeof paidMonth.json?.invoice?.paid_at],
      ['paid', 'duitnow', 'string'],
    );
    const expectedMonthEnd = paidMonth.json?.invoice?.period_end;
    eq('租户 status active', paidMonth.json?.tenant?.status, 'active');
    eq('租户 period_ends_at = 发票 period_end', paidMonth.json?.tenant?.period_ends_at, expectedMonthEnd);
    const paidAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'invoice.mark_paid' ORDER BY created_at DESC, id DESC LIMIT 1",
      T2,
    );
    check(
      'audit invoice.mark_paid（invoice_id/method/period_end）',
      paidAudit &&
        paidAudit.detail.includes(invMonth.id) &&
        paidAudit.detail.includes('duitnow') &&
        paidAudit.detail.includes(expectedMonthEnd),
      paidAudit?.detail,
    );

    const againPaid = await req('POST', `/api/admin/invoices/${invMonth.id}/mark-paid`, {
      cookie: adminCookie,
      body: { method: 'cash' },
    });
    eq('重复 mark-paid 409 invalid_state', [againPaid.status, againPaid.json?.error], [409, 'invalid_state']);

    // mark-paid 年付（空 body → 默认 bank_transfer，从未来 period_ends_at 续接）
    const paidYear = await req('POST', `/api/admin/invoices/${invYear.id}/mark-paid`, { cookie: adminCookie });
    check('mark-paid 年付（空 body）200', paidYear.status === 200, `status ${paidYear.status} ${paidYear.text.slice(0, 200)}`);
    eq('默认 method bank_transfer', paidYear.json?.invoice?.method, 'bank_transfer');
    eq('年付 period_start = 原 period_ends_at', paidYear.json?.invoice?.period_start, expectedMonthEnd);
    const expectedYearEnd = paidYear.json?.invoice?.period_end;
    const startD = new Date(expectedMonthEnd);
    const endD = new Date(expectedYearEnd);
    check(
      '年付 period_end = period_start + 1 年（UTC 日期）',
      endD.getUTCFullYear() === startD.getUTCFullYear() + 1 &&
        endD.getUTCMonth() === startD.getUTCMonth() &&
        endD.getUTCDate() === startD.getUTCDate(),
      `${expectedMonthEnd} -> ${expectedYearEnd}`,
    );
    eq('租户 period_ends_at 延长到年付 period_end', paidYear.json?.tenant?.period_ends_at, expectedYearEnd);

    // 作废
    const renewVoid = await req('POST', '/api/app/billing/renew', { cookie: ownerT2Cookie, body: { cycle: 'month' } });
    const invVoid = renewVoid.json?.invoice;
    const voidRes = await req('POST', `/api/admin/invoices/${invVoid.id}/void`, { cookie: adminCookie });
    eq('void 200', [voidRes.status, voidRes.json?.invoice?.status], [200, 'void']);
    const voidAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'invoice.void' ORDER BY created_at DESC, id DESC LIMIT 1",
      T2,
    );
    check('audit invoice.void', voidAudit && voidAudit.detail.includes(invVoid.id));
    const voidAgain = await req('POST', `/api/admin/invoices/${invVoid.id}/void`, { cookie: adminCookie });
    eq('重复 void 409', [voidAgain.status, voidAgain.json?.error], [409, 'invalid_state']);
    const payVoid = await req('POST', `/api/admin/invoices/${invVoid.id}/mark-paid`, { cookie: adminCookie, body: {} });
    eq('void 发票 mark-paid 409', [payVoid.status, payVoid.json?.error], [409, 'invalid_state']);

    // 非法 method
    const renewBad = await req('POST', '/api/app/billing/renew', { cookie: ownerT2Cookie, body: { cycle: 'month' } });
    const invBad = renewBad.json?.invoice;
    const badMethod = await req('POST', `/api/admin/invoices/${invBad.id}/mark-paid`, {
      cookie: adminCookie,
      body: { method: 'bitcoin' },
    });
    eq('非法 method 400', [badMethod.status, badMethod.json?.error], [400, 'invalid_request']);
    eq('非法 method 不改状态', dbGet('SELECT status FROM invoices WHERE id = ?', invBad.id)?.status, 'unpaid');
    const missingInv = await req('POST', '/api/admin/invoices/inv_missing/mark-paid', { cookie: adminCookie, body: {} });
    eq('不存在发票 404', [missingInv.status, missingInv.json?.error], [404, 'not_found']);

    // 月末收敛：2027-01-31 + 1 月 → 2027-02-28
    const renewClamp = await req('POST', '/api/app/billing/renew', { cookie: ownerT3Cookie, body: { cycle: 'month' } });
    const invClamp = renewClamp.json?.invoice;
    eq('月末续费 period_start', invClamp?.period_start, '2027-01-31T23:59:59.000Z');
    eq('月末续费 period_end 收敛到 2/28', invClamp?.period_end, '2027-02-28T23:59:59.000Z');
    const paidClamp = await req('POST', `/api/admin/invoices/${invClamp.id}/mark-paid`, {
      cookie: adminCookie,
      body: { method: 'stripe' },
    });
    eq('月末 mark-paid 租户 period_ends_at', paidClamp.json?.tenant?.period_ends_at, '2027-02-28T23:59:59.000Z');
  }

  // ================================================================ 自定义域名
  section('自定义域名（Cloudflare for SaaS mock）');
  {
    await fetch(`${CF_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const bad1 = await req('POST', `/api/admin/tenants/${T1}/domain`, {
      cookie: adminCookie,
      body: { custom_domain: 'not a domain' },
    });
    eq('非法域名 400', [bad1.status, bad1.json?.error], [400, 'invalid_request']);
    const bad2 = await req('POST', `/api/admin/tenants/${T1}/domain`, {
      cookie: adminCookie,
      body: { custom_domain: 'foo.welotg.com' },
    });
    eq('*.welotg.com 子域名 400', [bad2.status, bad2.json?.error], [400, 'invalid_request']);
    const bad3 = await req('POST', `/api/admin/tenants/${T1}/domain`, {
      cookie: adminCookie,
      body: { custom_domain: 'welotg.com' },
    });
    eq('根域 welotg.com 400', [bad3.status, bad3.json?.error], [400, 'invalid_request']);
    const bad4 = await req('POST', `/api/admin/tenants/${T1}/domain`, {
      cookie: adminCookie,
      body: { custom_domain: '*.example.com' },
    });
    eq('通配符域名 400', [bad4.status, bad4.json?.error], [400, 'invalid_request']);

    const bind = await req('POST', `/api/admin/tenants/${T1}/domain`, {
      cookie: adminCookie,
      body: { custom_domain: 'Album.Example.com' },
    });
    check('POST domain 成功 200', bind.status === 200 && bind.json?.ok === true, `status ${bind.status} ${bind.text.slice(0, 300)}`);
    eq(
      'domain 响应字段（小写 / hostname id / pending）',
      [bind.json?.custom_domain, bind.json?.custom_hostname_id, bind.json?.custom_hostname_status],
      ['album.example.com', 'ch_m3_1', 'pending'],
    );
    eq('响应含 tenant', [bind.json?.tenant?.custom_domain, bind.json?.tenant?.custom_hostname_id, bind.json?.tenant?.custom_hostname_status], ['album.example.com', 'ch_m3_1', 'pending']);
    const cfReq = cfMock.requests.find((r) => r.method === 'POST');
    check(
      'mock CF 收到 POST custom_hostnames（Bearer / zone / ssl http+dv）',
      cfReq &&
        cfReq.authOk &&
        cfReq.zoneId === 'd3817b2dfc1885116930e8e6a8680450' &&
        cfReq.hostname === 'album.example.com' &&
        cfReq.ssl?.method === 'http' &&
        cfReq.ssl?.type === 'dv',
      JSON.stringify(cfReq),
    );
    const domainAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.domain' ORDER BY created_at DESC, id DESC LIMIT 1",
      T1,
    );
    check('audit tenant.domain', domainAudit && domainAudit.detail.includes('album.example.com') && domainAudit.detail.includes('ch_m3_1'));

    const dup = await req('POST', `/api/admin/tenants/${T2}/domain`, {
      cookie: adminCookie,
      body: { custom_domain: 'album.example.com' },
    });
    eq('重复域名 409', [dup.status, dup.json?.error], [409, 'domain_taken']);

    const status = await req('GET', `/api/admin/tenants/${T1}/domain/status`, { cookie: adminCookie });
    check('GET domain/status 200', status.status === 200, `status ${status.status} ${status.text.slice(0, 200)}`);
    eq(
      'status 刷新为 active + ssl_status + verification',
      [status.json?.custom_domain, status.json?.custom_hostname_status, status.json?.ssl_status, status.json?.verification?.type],
      ['album.example.com', 'active', 'active', 'txt'],
    );
    eq('DB custom_hostname_status 已刷新', dbGet('SELECT custom_hostname_status FROM tenants WHERE id = ?', T1)?.custom_hostname_status, 'active');

    const resolve = await req('GET', '/api/public/resolve?host=album.example.com');
    eq('resolve 命中', [resolve.status, resolve.json], [200, { slug: slugT1 }]);
    const resolvePort = await req('GET', '/api/public/resolve?host=ALBUM.EXAMPLE.COM:443');
    eq('resolve 大小写/端口归一化', [resolvePort.status, resolvePort.json], [200, { slug: slugT1 }]);
    const resolveMiss = await req('GET', '/api/public/resolve?host=unknown.example.com');
    eq('resolve 未命中 404', [resolveMiss.status, resolveMiss.json?.error], [404, 'not_found']);
    const resolveEmpty = await req('GET', '/api/public/resolve');
    eq('resolve 缺 host 404', [resolveEmpty.status, resolveEmpty.json?.error], [404, 'not_found']);

    // 失败降级
    const failBind = await req('POST', `/api/admin/tenants/${T1}/domain`, {
      cookie: adminCookie,
      body: { custom_domain: 'fail.example.com' },
    });
    check('CF 失败仍 200 降级', failBind.status === 200 && failBind.json?.ok === false && failBind.json?.manual_required === true, failBind.text.slice(0, 300));
    check('失败 error 含 mock 信息', String(failBind.json?.error).includes('mock custom hostname failure'), failBind.json?.error);
    eq(
      '失败 guidance 文案',
      failBind.json?.guidance,
      '需在 Cloudflare 控制台为 welotg.com 开通 Cloudflare for SaaS 并设置回退源，然后重试',
    );
    const failRow = dbGet('SELECT * FROM tenants WHERE id = ?', T1);
    check(
      '失败仍保存 custom_domain + manual_required + 清空 hostname id',
      failRow.custom_domain === 'fail.example.com' && failRow.custom_hostname_id === null && failRow.custom_hostname_status === 'manual_required',
      JSON.stringify(failRow),
    );
    const failStatus = await req('GET', `/api/admin/tenants/${T1}/domain/status`, { cookie: adminCookie });
    eq('manual_required 状态查询返回已存状态', [failStatus.status, failStatus.json?.custom_domain, failStatus.json?.custom_hostname_status], [200, 'fail.example.com', 'manual_required']);
    const failAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.domain' ORDER BY created_at DESC, id DESC LIMIT 1",
      T1,
    );
    check('失败也写 audit tenant.domain', failAudit && failAudit.detail.includes('manual_required'));

    // 删除
    const remove = await req('DELETE', `/api/admin/tenants/${T1}/domain`, { cookie: adminCookie });
    eq('DELETE domain 200', [remove.status, remove.json?.ok], [200, true]);
    eq(
      '删除后字段清空',
      [remove.json?.tenant?.custom_domain, remove.json?.tenant?.custom_hostname_id, remove.json?.tenant?.custom_hostname_status],
      [null, null, null],
    );
    const removeAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.domain_remove' ORDER BY created_at DESC, id DESC LIMIT 1",
      T1,
    );
    check('audit tenant.domain_remove', !!removeAudit && removeAudit.detail.includes('fail.example.com'));
    const resolveAfter = await req('GET', '/api/public/resolve?host=fail.example.com');
    eq('删除后 resolve 404', [resolveAfter.status, resolveAfter.json?.error], [404, 'not_found']);
  }

  // ================================================================ 商家自定义域名（旗舰版自助）
  section('商家自定义域名（/api/app/domain，旗舰版自助）');
  {
    await fetch(`${CF_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const APP_DOMAIN_GUIDANCE =
      '域名已保存，平台将手动协助完成配置，请稍后点击「刷新状态」查看进度或联系客服';

    const noAuth = await req('GET', '/api/app/domain');
    eq('未登录 GET /api/app/domain 401', [noAuth.status, noAuth.json?.error], [401, 'unauthorized']);

    // 非旗舰版（T1 = pro）
    const proGet = await req('GET', '/api/app/domain', { cookie: ownerT1Cookie });
    eq(
      '非旗舰版 GET allowed=false',
      [proGet.status, proGet.json?.allowed, proGet.json?.custom_domain, proGet.json?.custom_hostname_status, proGet.json?.cname_target],
      [200, false, null, null, 'p.welotg.com'],
    );
    const proPost = await req('POST', '/api/app/domain', {
      cookie: ownerT1Cookie,
      body: { custom_domain: 'pro.example.com' },
    });
    eq('非旗舰版 POST 403 plan_not_allowed', [proPost.status, proPost.json?.error], [403, 'plan_not_allowed']);
    const proDel = await req('DELETE', '/api/app/domain', { cookie: ownerT1Cookie });
    eq('非旗舰版 DELETE 403 plan_not_allowed', [proDel.status, proDel.json?.error], [403, 'plan_not_allowed']);

    // 旗舰版（T4 = premium）
    const ownerT4Login = await login(emailT4, PASSWORD);
    check('T4 owner 登录 200', ownerT4Login.status === 200 && !!ownerT4Login.cookie, `status ${ownerT4Login.status}`);
    const ownerT4Cookie = ownerT4Login.cookie;
    const fd4Login = await login(emailFrontdesk4, PASSWORD);
    const fd4Cookie = fd4Login.cookie;

    const fdGet = await req('GET', '/api/app/domain', { cookie: fd4Cookie });
    eq(
      '前台可读 GET allowed=true 未绑定',
      [fdGet.status, fdGet.json?.allowed, fdGet.json?.custom_domain, fdGet.json?.custom_hostname_status, fdGet.json?.cname_target],
      [200, true, null, null, 'p.welotg.com'],
    );
    const fdPost = await req('POST', '/api/app/domain', {
      cookie: fd4Cookie,
      body: { custom_domain: 'shop.example.com' },
    });
    eq('前台 POST 403 forbidden', [fdPost.status, fdPost.json?.error], [403, 'forbidden']);
    const fdDel = await req('DELETE', '/api/app/domain', { cookie: fd4Cookie });
    eq('前台 DELETE 403 forbidden', [fdDel.status, fdDel.json?.error], [403, 'forbidden']);

    const bad1 = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: 'not a domain' },
    });
    eq('app 非法域名 400', [bad1.status, bad1.json?.error], [400, 'invalid_request']);
    const bad2 = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: 'foo.welotg.com' },
    });
    eq('app *.welotg.com 子域 400', [bad2.status, bad2.json?.error], [400, 'invalid_request']);
    const bad3 = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: 'welotg.com' },
    });
    eq('app 根域 welotg.com 400', [bad3.status, bad3.json?.error], [400, 'invalid_request']);
    const bad4 = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: '*.example.com' },
    });
    eq('app 通配符域名 400', [bad4.status, bad4.json?.error], [400, 'invalid_request']);

    const bind = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: 'Shop.Example.com' },
    });
    check('app POST 绑定成功 200', bind.status === 200 && bind.json?.ok === true, `status ${bind.status} ${bind.text.slice(0, 300)}`);
    eq(
      'app 绑定响应字段（小写 / hostname id / pending / cname_target）',
      [bind.json?.custom_domain, bind.json?.custom_hostname_id, bind.json?.custom_hostname_status, bind.json?.cname_target],
      ['shop.example.com', 'ch_m3_1', 'pending', 'p.welotg.com'],
    );
    const cfPost = cfMock.requests.find((r) => r.method === 'POST');
    check(
      'app mock CF 收到 POST custom_hostnames（Bearer / zone / ssl http+dv）',
      cfPost &&
        cfPost.authOk &&
        cfPost.zoneId === 'd3817b2dfc1885116930e8e6a8680450' &&
        cfPost.hostname === 'shop.example.com' &&
        cfPost.ssl?.method === 'http' &&
        cfPost.ssl?.type === 'dv',
      JSON.stringify(cfPost),
    );
    const bindRow = dbGet('SELECT * FROM tenants WHERE id = ?', T4);
    check(
      'app 绑定写入 tenants',
      bindRow.custom_domain === 'shop.example.com' &&
        bindRow.custom_hostname_id === 'ch_m3_1' &&
        bindRow.custom_hostname_status === 'pending',
      JSON.stringify(bindRow),
    );
    const bindAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.domain' ORDER BY created_at DESC, id DESC LIMIT 1",
      T4,
    );
    check(
      'app 绑定写 audit tenant.domain（user_id 为商家 owner）',
      bindAudit &&
        bindAudit.user_id === ownerT4Id &&
        bindAudit.detail.includes('shop.example.com') &&
        bindAudit.detail.includes('ch_m3_1'),
      JSON.stringify(bindAudit),
    );

    const dup = await req('POST', '/api/admin/tenants/' + T2 + '/domain', {
      cookie: adminCookie,
      body: { custom_domain: 'shop.example.com' },
    });
    eq('app 已绑定域名被其他租户占用 409', [dup.status, dup.json?.error], [409, 'domain_taken']);

    const refresh = await req('GET', '/api/app/domain', { cookie: ownerT4Cookie });
    eq(
      'app GET 刷新为 active + ssl_status + verification',
      [refresh.status, refresh.json?.custom_domain, refresh.json?.custom_hostname_status, refresh.json?.ssl_status, refresh.json?.verification?.type, refresh.json?.cname_target],
      [200, 'shop.example.com', 'active', 'active', 'txt', 'p.welotg.com'],
    );
    eq('app 刷新回写 DB custom_hostname_status', dbGet('SELECT custom_hostname_status FROM tenants WHERE id = ?', T4)?.custom_hostname_status, 'active');

    const postCountBefore = cfMock.requests.filter((r) => r.method === 'POST').length;
    const same = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: 'shop.example.com' },
    });
    eq(
      'app 同域名再次提交走刷新不重复创建',
      [same.status, same.json?.ok, same.json?.custom_domain, same.json?.custom_hostname_id, same.json?.custom_hostname_status, cfMock.requests.filter((r) => r.method === 'POST').length],
      [200, true, 'shop.example.com', 'ch_m3_1', 'active', postCountBefore],
    );

    const change = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: 'new.example.com' },
    });
    check('app 更换域名成功 200', change.status === 200 && change.json?.ok === true, `status ${change.status} ${change.text.slice(0, 300)}`);
    eq(
      'app 更换域名响应字段',
      [change.json?.custom_domain, change.json?.custom_hostname_id, change.json?.custom_hostname_status, change.json?.cname_target],
      ['new.example.com', 'ch_m3_2', 'pending', 'p.welotg.com'],
    );
    check(
      'app 更换域名删除旧 custom hostname',
      cfMock.requests.some((r) => r.method === 'DELETE' && r.id === 'ch_m3_1'),
      JSON.stringify(cfMock.requests.filter((r) => r.method === 'DELETE')),
    );

    const failBind = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: 'fail.example.com' },
    });
    check(
      'app CF 失败仍 200 降级 manual_required',
      failBind.status === 200 && failBind.json?.ok === false && failBind.json?.manual_required === true,
      failBind.text.slice(0, 300),
    );
    check('app 失败 error 含 mock 信息', String(failBind.json?.error).includes('mock custom hostname failure'), failBind.json?.error);
    eq('app 失败 guidance 文案', failBind.json?.guidance, APP_DOMAIN_GUIDANCE);
    eq(
      'app 失败响应字段',
      [failBind.json?.custom_domain, failBind.json?.custom_hostname_id, failBind.json?.custom_hostname_status, failBind.json?.cname_target],
      ['fail.example.com', null, 'manual_required', 'p.welotg.com'],
    );
    const failRow = dbGet('SELECT * FROM tenants WHERE id = ?', T4);
    check(
      'app 失败仍保存 custom_domain + manual_required + 清空 hostname id',
      failRow.custom_domain === 'fail.example.com' && failRow.custom_hostname_id === null && failRow.custom_hostname_status === 'manual_required',
      JSON.stringify(failRow),
    );
    const failAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.domain' ORDER BY created_at DESC, id DESC LIMIT 1",
      T4,
    );
    check('app 失败也写 audit tenant.domain', failAudit && failAudit.user_id === ownerT4Id && failAudit.detail.includes('manual_required'));

    const failGet = await req('GET', '/api/app/domain', { cookie: ownerT4Cookie });
    eq(
      'app GET manual_required 返回已存状态 + guidance',
      [failGet.status, failGet.json?.custom_domain, failGet.json?.custom_hostname_status, failGet.json?.guidance],
      [200, 'fail.example.com', 'manual_required', APP_DOMAIN_GUIDANCE],
    );

    const remove = await req('DELETE', '/api/app/domain', { cookie: ownerT4Cookie });
    eq(
      'app DELETE 200 清空字段',
      [remove.status, remove.json?.ok, remove.json?.custom_domain, remove.json?.custom_hostname_status],
      [200, true, null, null],
    );
    const removeRow = dbGet('SELECT * FROM tenants WHERE id = ?', T4);
    check(
      'app DELETE 清空 tenants 字段',
      removeRow.custom_domain === null && removeRow.custom_hostname_id === null && removeRow.custom_hostname_status === null,
      JSON.stringify(removeRow),
    );
    const removeAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.domain_remove' ORDER BY created_at DESC, id DESC LIMIT 1",
      T4,
    );
    check('app DELETE 写 audit tenant.domain_remove', removeAudit && removeAudit.user_id === ownerT4Id && removeAudit.detail.includes('fail.example.com'));

    // 限流：每租户 10 次/小时（此前已成功 POST 4 次：bind / same / change / fail）
    for (let i = 0; i < 6; i++) {
      const okPost = await req('POST', '/api/app/domain', {
        cookie: ownerT4Cookie,
        body: { custom_domain: 'shop.example.com' },
      });
      if (okPost.status !== 200) {
        check(`app 限流前第 ${i + 5} 次 POST 200`, false, `status ${okPost.status} ${okPost.text.slice(0, 200)}`);
      }
    }
    const limited = await req('POST', '/api/app/domain', {
      cookie: ownerT4Cookie,
      body: { custom_domain: 'shop.example.com' },
    });
    eq('app 第 11 次 POST 429 rate_limited', [limited.status, limited.json?.error], [429, 'rate_limited']);
  }

  // ================================================================ Cron
  section('Cron：到期提醒 / 自动停用 / 备份');
  {
    const now = Date.now();
    const expiry7 = now + 7 * DAY_MS;
    const expiry3 = now + 3 * DAY_MS;
    const expiry1 = now + 1 * DAY_MS;
    const expiryExp = now - 4 * DAY_MS;
    const expiryGrace = now - 1 * DAY_MS;
    insertTenant({ id: R7, slug: slugR7, name: 'M3到期7天', plan: 'pro', status: 'trial', trial_ends_at: new Date(expiry7).toISOString() });
    insertTenant({ id: R3, slug: slugR3, name: 'M3到期3天', plan: 'basic', status: 'active', period_ends_at: new Date(expiry3).toISOString() });
    insertTenant({ id: R1, slug: slugR1, name: 'M3到期1天', plan: 'pro', status: 'trial', trial_ends_at: new Date(expiry1).toISOString() });
    insertTenant({ id: EXP, slug: slugExp, name: 'M3过期店', plan: 'pro', status: 'active', period_ends_at: new Date(expiryExp).toISOString() });
    insertTenant({ id: GRACE, slug: slugGrace, name: 'M3宽限店', plan: 'pro', status: 'active', period_ends_at: new Date(expiryGrace).toISOString() });
    insertBinding(R7, '710001');
    insertBinding(R3, '710002');
    insertBinding(R1, '710003');
    insertBinding(EXP, '710004');
    insertBinding(GRACE, '710005');
    // 确保平台绑定存在且 active
    if (!dbGet("SELECT id FROM telegram_bindings WHERE tenant_id = '' AND chat_id = ? AND status = 'active'", PLATFORM_CHAT)) {
      await webhook(webhookUpdate(PLATFORM_CHAT, `/subscribe ${SUBSCRIBE_CODE}`));
      await sleep(150);
    }
    clearKvKeys();
    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });

    const sched = await triggerScheduled();
    check('触发 scheduled 成功', sched.status === 200, `status ${sched.status} ${sched.text.slice(0, 200)}`);
    await sleep(300);

    const cronSetWebhook = tgMock.requests.find((r) => r.method === 'setWebhook');
    check(
      'cron 幂等 setWebhook 带 secret_token',
      !!cronSetWebhook &&
        cronSetWebhook.authOk &&
        cronSetWebhook.token === TOKEN &&
        cronSetWebhook.body?.url === 'https://p.welotg.com/api/telegram/webhook' &&
        JSON.stringify(cronSetWebhook.body?.allowed_updates) === JSON.stringify(['message']) &&
        cronSetWebhook.body?.secret_token === WEBHOOK_SECRET,
      JSON.stringify(cronSetWebhook?.body),
    );
    check('cron 写入 KV 标记 tg:webhook_secret_registered', !!kvGet('tg:webhook_secret_registered'));

    const date7 = mytDate(expiry7);
    const date3 = mytDate(expiry3);
    const date1 = mytDate(expiry1);
    const dateExp = mytDate(expiryExp);

    const msg7 = `⏰ 到期提醒：M3到期7天（${slugR7}）将于 ${date7} 到期（剩余 7 天，当前套餐 pro）`;
    const msg3 = `⏰ 到期提醒：M3到期3天（${slugR3}）将于 ${date3} 到期（剩余 3 天，当前套餐 basic）`;
    const msg1 = `⏰ 到期提醒：M3到期1天（${slugR1}）将于 ${date1} 到期（剩余 1 天，当前套餐 pro）`;
    const msgExp = `⛔ 已自动停用：M3过期店（${slugExp}），到期日 ${dateExp}，宽限期已过`;
    const tenantMsg7 = `⏰ 到期提醒：您的相册「M3到期7天」将于 ${date7} 到期（剩余 7 天），请及时续费以免影响展示。`;
    const tenantMsg3 = `⏰ 到期提醒：您的相册「M3到期3天」将于 ${date3} 到期（剩余 3 天），请及时续费以免影响展示。`;
    const tenantMsg1 = `⏰ 到期提醒：您的相册「M3到期1天」将于 ${date1} 到期（剩余 1 天），请及时续费以免影响展示。`;
    const tenantMsgExp = `⛔ 相册已暂停：您的相册「M3过期店」已于 ${dateExp} 到期且宽限期已过，已自动暂停展示。续费后请联系平台恢复。`;

    check('7 天提醒发给平台', tgMessagesTo(PLATFORM_CHAT, (t) => t === msg7).length === 1, JSON.stringify(tgMessagesTo(PLATFORM_CHAT).map((m) => m.body.text)));
    check('7 天提醒发给租户绑定（商家文案）', tgMessagesTo('710001', (t) => t === tenantMsg7).length === 1);
    check('7 天提醒租户不收到平台文案', tgMessagesTo('710001', (t) => t === msg7).length === 0);
    check('7 天提醒平台不收到商家文案', tgMessagesTo(PLATFORM_CHAT, (t) => t === tenantMsg7).length === 0);
    check('3 天提醒发给平台', tgMessagesTo(PLATFORM_CHAT, (t) => t === msg3).length === 1);
    check('3 天提醒发给租户绑定（商家文案）', tgMessagesTo('710002', (t) => t === tenantMsg3).length === 1);
    check('3 天提醒租户不收到平台文案', tgMessagesTo('710002', (t) => t === msg3).length === 0);
    check('1 天提醒发给平台', tgMessagesTo(PLATFORM_CHAT, (t) => t === msg1).length === 1);
    check('1 天提醒发给租户绑定（商家文案）', tgMessagesTo('710003', (t) => t === tenantMsg1).length === 1);
    check('1 天提醒租户不收到平台文案', tgMessagesTo('710003', (t) => t === msg1).length === 0);
    check('自动停用通知发给平台', tgMessagesTo(PLATFORM_CHAT, (t) => t === msgExp).length === 1);
    check('自动停用通知发给租户绑定（商家文案）', tgMessagesTo('710004', (t) => t === tenantMsgExp).length === 1);
    check('自动停用租户不收到平台文案', tgMessagesTo('710004', (t) => t === msgExp).length === 0);
    check('自动停用平台不收到商家文案', tgMessagesTo(PLATFORM_CHAT, (t) => t === tenantMsgExp).length === 0);
    eq('宽限期内租户不提醒不停用', [dbGet('SELECT status FROM tenants WHERE id = ?', GRACE)?.status, tgMessagesTo('710005').length], ['active', 0]);
    eq('过期超宽限租户被置 suspended', dbGet('SELECT status FROM tenants WHERE id = ?', EXP)?.status, 'suspended');

    for (const [id, days, date] of [
      [R7, 7, date7],
      [R3, 3, date3],
      [R1, 1, date1],
    ]) {
      const audit = dbGet(
        "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'reminder.sent' ORDER BY created_at DESC, id DESC LIMIT 1",
        id,
      );
      check(
        `audit reminder.sent（${days} 天，含 days/date）`,
        audit && audit.detail.includes(`"days":${days}`) && audit.detail.includes(date),
        audit?.detail,
      );
      check(`KV 去重键 remind:${id}:${date}:${days}`, !!kvGet(`remind:${id}:${date}:${days}`));
    }
    const suspendAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.auto_suspend' ORDER BY created_at DESC, id DESC LIMIT 1",
      EXP,
    );
    check('audit tenant.auto_suspend', suspendAudit && suspendAudit.detail.includes(dateExp), suspendAudit?.detail);

    // 备份对象与保留 7 天
    const backupKey = `backups/kl-album-${today}.json`;
    const backupObj = readR2Object(backupKey);
    check('R2 存在今日备份对象', !!backupObj, backupKey);
    check(
      '备份 Content-Type application/json',
      backupObj && String(backupObj.row.http_metadata || '').includes('application/json'),
      backupObj?.row?.http_metadata,
    );
    check('媒体 bucket 无 backups 对象', listMediaBackupKeys().length === 0, JSON.stringify(listMediaBackupKeys()));

    let backupJson = null;
    try {
      backupJson = JSON.parse(backupObj?.body || 'null');
    } catch {
      backupJson = null;
    }
    check('备份 JSON 可解析', !!backupJson && typeof backupJson === 'object');
    const tableNames = Object.keys(backupJson?.tables ?? {});
    const expectedTables = ['tenants', 'users', 'zones', 'staff', 'media', 'shop_settings', 'channels', 'plans', 'invoices', 'leads', 'audit_logs', 'telegram_chats', 'telegram_bindings'];
    check('备份包含全部表', expectedTables.every((t) => tableNames.includes(t)), JSON.stringify(tableNames));
    check('备份含测试租户', (backupJson?.tables?.tenants ?? []).some((t) => t.id === R7));
    const backupUsers = backupJson?.tables?.users ?? [];
    check(
      '备份 users 不含 password_hash',
      backupUsers.length > 0 && backupUsers.every((u) => !('password_hash' in u)) && !JSON.stringify(backupUsers).includes('pbkdf2$'),
      JSON.stringify(backupUsers[0]),
    );
    const backupAudit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'system.backup' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check(
      'audit system.backup（tenant_id NULL / key / size / counts）',
      backupAudit &&
        backupAudit.tenant_id === null &&
        backupAudit.detail.includes(backupKey) &&
        backupAudit.detail.includes('"size"') &&
        backupAudit.detail.includes('"counts"'),
      backupAudit?.detail?.slice(0, 300),
    );

    // 二次触发：去重不重复发 + 备份保留 7 天
    insertOldBackupObjects(oldDates);
    const reminderCountBefore = tgMessages((b) => String(b.text).includes('⏰ 到期提醒')).length;
    const suspendCountBefore = tgMessages(
      (b) => String(b.text).includes('⛔ 已自动停用') || String(b.text).includes('⛔ 相册已暂停'),
    ).length;
    const auditReminderBefore = dbGet("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'reminder.sent'").c;
    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const sched2 = await triggerScheduled();
    check('二次触发 scheduled 成功', sched2.status === 200);
    await sleep(300);
    eq('二次触发不重复发提醒', tgMessages((b) => String(b.text).includes('⏰ 到期提醒')).length, 0);
    eq(
      '二次触发不重复发自动停用',
      tgMessages(
        (b) => String(b.text).includes('⛔ 已自动停用') || String(b.text).includes('⛔ 相册已暂停'),
      ).length,
      0,
    );
    eq('二次触发不新增 reminder.sent 审计', dbGet("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'reminder.sent'").c, auditReminderBefore);
    const keysAfter = listBackupKeys();
    eq('二次触发后备份仍保留 7 个对象', keysAfter.length, 7);
    check('保留今日 + 最近 6 个旧对象', keysAfter.includes(backupKey) && keysAfter.includes(`backups/kl-album-${addDays(today, -3)}.json`) && keysAfter.includes(`backups/kl-album-${addDays(today, -8)}.json`), JSON.stringify(keysAfter));
    check('删除最旧 2 个对象', !keysAfter.includes(`backups/kl-album-${addDays(today, -9)}.json`) && !keysAfter.includes(`backups/kl-album-${addDays(today, -10)}.json`), JSON.stringify(keysAfter));
    check('保留后媒体 bucket 仍无 backups 对象', listMediaBackupKeys().length === 0, JSON.stringify(listMediaBackupKeys()));
    check('首次触发确实发送过提醒/停用', reminderCountBefore >= 6 && suspendCountBefore >= 2, `${reminderCountBefore}/${suspendCountBefore}`);
    const secondSetWebhook = tgMock.requests.find((r) => r.method === 'setWebhook');
    check(
      '二次触发仍幂等 setWebhook（带 secret_token）',
      !!secondSetWebhook && secondSetWebhook.body?.secret_token === WEBHOOK_SECRET,
      JSON.stringify(secondSetWebhook?.body),
    );
  }

  // ================================================================ 访问统计每小时聚合
  section('访问统计每小时聚合（0 * * * *）');
  {
    const today = mytDate(Date.now());
    const oldDay = addDays(today, -35);
    const recentDay = addDays(today, -2);
    const hour = (day, h) => `${day}-${String(h).padStart(2, '0')}`;
    dbRun('DELETE FROM visits WHERE tenant_id = ?', R7);
    dbRun('DELETE FROM visit_daily WHERE tenant_id = ?', R7);
    dbRun(
      "INSERT INTO visits (id, tenant_id, event_type, staff_id, ip_hash, hour_bucket) VALUES (?, ?, 'home_view', NULL, 'h1', ?)",
      `v_m3_${RUN}_1`,
      R7,
      hour(today, 1),
    );
    dbRun(
      "INSERT INTO visits (id, tenant_id, event_type, staff_id, ip_hash, hour_bucket) VALUES (?, ?, 'home_view', NULL, 'h2', ?)",
      `v_m3_${RUN}_2`,
      R7,
      hour(today, 2),
    );
    dbRun(
      "INSERT INTO visits (id, tenant_id, event_type, staff_id, ip_hash, hour_bucket) VALUES (?, ?, 'detail_view', 'st_a01', 'h1', ?)",
      `v_m3_${RUN}_3`,
      R7,
      hour(today, 3),
    );
    dbRun(
      "INSERT INTO visits (id, tenant_id, event_type, staff_id, ip_hash, hour_bucket) VALUES (?, ?, 'home_view', NULL, 'h4', ?)",
      `v_m3_${RUN}_4`,
      R7,
      hour(recentDay, 5),
    );
    dbRun(
      "INSERT INTO visits (id, tenant_id, event_type, staff_id, ip_hash, hour_bucket) VALUES (?, ?, 'home_view', NULL, 'h5', ?)",
      `v_m3_${RUN}_5`,
      R7,
      hour(oldDay, 5),
    );

    const hourlyRes = await fetch(`${BASE}/__scheduled?cron=${encodeURIComponent('0 * * * *')}`);
    check('触发每小时 scheduled 成功', hourlyRes.status === 200, `status ${hourlyRes.status}`);
    await sleep(200);

    const todayRow = dbGet(
      'SELECT home_pv, detail_pv, uv FROM visit_daily WHERE tenant_id = ? AND date = ?',
      R7,
      today,
    );
    eq(
      '今日聚合 home_pv=2 / detail_pv=1 / uv=2（同 ip 去重）',
      [todayRow?.home_pv, todayRow?.detail_pv, todayRow?.uv],
      [2, 1, 2],
    );
    const recentRow = dbGet(
      'SELECT home_pv, detail_pv, uv FROM visit_daily WHERE tenant_id = ? AND date = ?',
      R7,
      recentDay,
    );
    eq(
      '2 天前聚合 home_pv=1 / detail_pv=0 / uv=1',
      [recentRow?.home_pv, recentRow?.detail_pv, recentRow?.uv],
      [1, 0, 1],
    );
    eq(
      '35 天前明细已清理',
      dbGet('SELECT COUNT(*) AS c FROM visits WHERE tenant_id = ? AND hour_bucket LIKE ?', R7, `${oldDay}%`).c,
      0,
    );
    const oldRow = dbGet(
      'SELECT home_pv, detail_pv, uv FROM visit_daily WHERE tenant_id = ? AND date = ?',
      R7,
      oldDay,
    );
    eq(
      '35 天前仍保留最终聚合',
      [oldRow?.home_pv, oldRow?.detail_pv, oldRow?.uv],
      [1, 0, 1],
    );
    eq('近 30 天明细保留', dbGet('SELECT COUNT(*) AS c FROM visits WHERE tenant_id = ?', R7).c, 4);

    const hourlyRes2 = await fetch(`${BASE}/__scheduled?cron=${encodeURIComponent('0 * * * *')}`);
    check('二次触发每小时 scheduled 成功', hourlyRes2.status === 200);
    await sleep(200);
    const todayRow2 = dbGet(
      'SELECT home_pv, detail_pv, uv FROM visit_daily WHERE tenant_id = ? AND date = ?',
      R7,
      today,
    );
    eq(
      '二次聚合幂等不重复累加',
      [todayRow2?.home_pv, todayRow2?.detail_pv, todayRow2?.uv],
      [2, 1, 2],
    );

    dbRun('DELETE FROM visits WHERE tenant_id = ?', R7);
    dbRun('DELETE FROM visit_daily WHERE tenant_id = ?', R7);
  }

  // ================================================================ Webhook secret 校验
  section('Webhook secret 校验（标记已存在）');
  {
    await fetch(`${TG_MOCK_BASE}/_mock/reset`, { method: 'POST' });
    const wrong = await req('POST', '/api/telegram/webhook', {
      body: webhookUpdate('700099', '/subscribe'),
      headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wrong-secret' },
    });
    eq('secret 不匹配返回 200 {ok:true}', [wrong.status, wrong.json], [200, { ok: true }]);
    await sleep(250);
    eq('secret 不匹配不写绑定', dbGet('SELECT id FROM telegram_bindings WHERE chat_id = ?', '700099'), undefined);
    eq('secret 不匹配不发送消息', tgMessagesTo('700099').length, 0);
    eq('secret 不匹配不调用 setWebhook', tgMock.requests.filter((r) => r.method === 'setWebhook').length, 0);
  }

  // ================================================================ 账号自助修改
  section('账号自助修改 PATCH /api/auth/account');
  {
    const wrong = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { name: '新名字', current_password: 'WrongPass1' },
    });
    eq('错误 current_password 400 wrong_password', [wrong.status, wrong.json?.error], [400, 'wrong_password']);
    const missing = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { name: '新名字' },
    });
    eq('缺 current_password 400', [missing.status, missing.json?.error], [400, 'invalid_request']);

    const nameRes = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { name: 'M3新店长', current_password: PASSWORD },
    });
    check('owner 改名称 200', nameRes.status === 200 && nameRes.json?.user?.name === 'M3新店长', nameRes.text.slice(0, 200));
    const me = await req('GET', '/api/auth/me', { cookie: ownerT1Cookie });
    eq('/me 反映新名称', me.json?.user?.name, 'M3新店长');
    const nameAudit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'user.account_update' AND tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT 1",
      T1,
    );
    check('audit user.account_update（tenant_id / 字段 / 不含密码）', nameAudit && nameAudit.detail.includes('name') && !nameAudit.detail.includes(PASSWORD), nameAudit?.detail);

    const dupEmail = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { email: ADMIN_EMAIL, current_password: PASSWORD },
    });
    eq('商家改邮箱 403 email_locked', [dupEmail.status, dupEmail.json?.error], [403, 'email_locked']);
    const badEmail = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { email: 'not-an-email', current_password: PASSWORD },
    });
    eq('非法邮箱 400', [badEmail.status, badEmail.json?.error], [400, 'invalid_request']);

    const newEmail = `m3-${RUN}-t1-new@smoke.kl`;
    const emailRes = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { email: newEmail, current_password: PASSWORD },
    });
    eq('owner 改邮箱 403 email_locked', [emailRes.status, emailRes.json?.error], [403, 'email_locked']);
    const oldLogin = await login(emailT1, PASSWORD);
    check('旧邮箱仍可登录 200', oldLogin.status === 200 && !!oldLogin.cookie);
    const newLogin = await login(newEmail, PASSWORD);
    eq('新邮箱登录 401', [newLogin.status, newLogin.json?.error], [401, 'invalid_credentials']);

    const weak = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { current_password: PASSWORD, new_password: 'short' },
    });
    eq('弱密码（太短）400', [weak.status, weak.json?.error], [400, 'invalid_request']);
    const weak2 = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { current_password: PASSWORD, new_password: 'abcdefgh' },
    });
    eq('弱密码（缺数字）400', [weak2.status, weak2.json?.error], [400, 'invalid_request']);

    const ownerT1Second = await login(emailT1, PASSWORD);
    check('owner 第二会话登录 200', ownerT1Second.status === 200 && !!ownerT1Second.cookie);

    const newPassword = 'NewPass@12345';
    const passRes = await req('PATCH', '/api/auth/account', {
      cookie: ownerT1Cookie,
      body: { current_password: PASSWORD, new_password: newPassword },
    });
    check('owner 改密码 200', passRes.status === 200, passRes.text.slice(0, 200));
    const meAfterPass = await req('GET', '/api/auth/me', { cookie: ownerT1Cookie });
    eq('改密码后当前 session 仍有效', meAfterPass.status, 200);
    const oldSessionAfterPass = await req('GET', '/api/auth/me', { cookie: ownerT1Second.cookie });
    eq('改密码后旧会话失效 401', [oldSessionAfterPass.status, oldSessionAfterPass.json?.error], [401, 'unauthorized']);
    const t1OwnerId = dbGet('SELECT id FROM users WHERE email = ?', emailT1)?.id;
    check('KV sessver 已递增', Number(kvGet(`sessver:${t1OwnerId}`)) >= 1, String(kvGet(`sessver:${t1OwnerId}`)));
    const oldPassLogin = await login(emailT1, PASSWORD);
    eq('旧密码登录 401', [oldPassLogin.status, oldPassLogin.json?.error], [401, 'invalid_credentials']);
    const newPassLogin = await login(emailT1, newPassword);
    check('新密码登录 200', newPassLogin.status === 200 && !!newPassLogin.cookie);
    const passAudit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'user.account_update' AND tenant_id = ? ORDER BY created_at DESC, id DESC LIMIT 1",
      T1,
    );
    check('改密码审计只记 changed 不含密码', passAudit && passAudit.detail.includes('"password":{"changed":true}') && !passAudit.detail.includes(newPassword), passAudit?.detail);

    // platform 管理员
    const adminName = await req('PATCH', '/api/auth/account', {
      cookie: adminCookie,
      body: { name: '平台管理员M3', current_password: ADMIN_PASSWORD },
    });
    check('platform 改名称 200', adminName.status === 200 && adminName.json?.user?.name === '平台管理员M3', adminName.text.slice(0, 200));
    const adminPassNew = 'AdminNew@12345';
    const adminPass = await req('PATCH', '/api/auth/account', {
      cookie: adminCookie,
      body: { current_password: ADMIN_PASSWORD, new_password: adminPassNew },
    });
    check('platform 改密码 200', adminPass.status === 200, adminPass.text.slice(0, 200));
    const adminOldLogin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    eq('platform 旧密码登录 401', [adminOldLogin.status, adminOldLogin.json?.error], [401, 'invalid_credentials']);
    const adminNewLogin = await login(ADMIN_EMAIL, adminPassNew);
    check('platform 新密码登录 200', adminNewLogin.status === 200 && !!adminNewLogin.cookie);
    const adminRestore = await req('PATCH', '/api/auth/account', {
      cookie: adminCookie,
      body: { name: '平台管理员', current_password: adminPassNew, new_password: ADMIN_PASSWORD },
    });
    check('platform 恢复名称与密码 200', adminRestore.status === 200 && adminRestore.json?.user?.name === '平台管理员', adminRestore.text.slice(0, 200));
    const adminRestoredLogin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    check('platform 恢复后旧密码登录 200', adminRestoredLogin.status === 200);
  }
}

try {
  await main();
} catch (err) {
  failures.push(`未捕获异常: ${err?.stack || err}`);
  console.error('\n未捕获异常:', err);
} finally {
  await stopDev();
  if (tgServer) await new Promise((resolve) => tgServer.close(resolve));
  if (cfServer) await new Promise((resolve) => cfServer.close(resolve));
  if (db) {
    cleanupData();
    clearBackupsR2();
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}

console.log(`\n结果：${passed} 通过，${failures.length} 失败`);
if (failures.length > 0) {
  console.log('失败项：');
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}
