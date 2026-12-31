#!/usr/bin/env node
// M2 本地 smoke 测试：注册开通 + 总控后台 API + 审计 + 子域名路由开通 + SPA shell。
//
// 需要两个本地 wrangler dev 实例（共享 .wrangler/state 本地 D1/KV）：
//   1) 8787：带 mock CF API 变量（npm run dev:api:m2）
//      wrangler dev --port 8787 --ip 127.0.0.1 --var CF_API_BASE:http://127.0.0.1:8799 --var CF_API_TOKEN:smoke-token
//   2) 8788：不带 CF_API_TOKEN（npm run dev:api:notoken），用于验证 pending 路径
// 脚本会在 127.0.0.1:8799 启动本地 mock Cloudflare API 服务，结束时自动关闭并清理测试数据。

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8787';
const BASE_NO_TOKEN = process.env.SMOKE_NO_TOKEN_BASE_URL || 'http://127.0.0.1:8788';
const MOCK_PORT = Number(process.env.SMOKE_MOCK_PORT || 8799);
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;
const MOCK_TOKEN = 'smoke-token';
const RUN = Date.now().toString(36).toLowerCase().slice(-6);

const slug1 = `sm${RUN}`;
const slugFail = `fail${RUN}`;
const slugNoTok = `nt${RUN}`;
const email1 = `owner-${RUN}@smoke.kl`;
const email2 = `owner2-${RUN}@smoke.kl`;
const emailFail = `fail-${RUN}@smoke.kl`;
const emailNoTok = `nt-${RUN}@smoke.kl`;
const PASSWORD = 'Smoke@12345';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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
  else {
    const gateSlug = gateSlugFromPath(path);
    if (gateSlug && gateCookies[gateSlug]) headers.Cookie = gateCookies[gateSlug];
  }
  let body;
  if (options.raw !== undefined) {
    body = options.raw;
  } else if (options.body !== undefined) {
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

// ---------------------------------------------------------------- 相册访问密码门
const gateCookies = {};

function gateSlugFromPath(path) {
  const m = /^\/api\/public\/([^/?]+)(\/(staff|status|gate))?(\?|$)/.exec(path);
  return m ? decodeURIComponent(m[1]) : null;
}

async function unlockGate(slug, password = '1234') {
  const res = await req('POST', `/api/public/${encodeURIComponent(slug)}/unlock`, {
    body: { password },
  });
  const list =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
  for (const sc of list) {
    const m = new RegExp(`kl_gate_${slug}=([^;]*)`).exec(sc);
    if (m) gateCookies[slug] = `kl_gate_${slug}=${m[1]}`;
  }
  return res;
}


async function login(email, password, headers = {}, base = BASE) {
  const res = await req('POST', '/api/auth/login', { body: { email, password }, headers, base });
  return { ...res, cookie: getCookie(res) };
}

async function getCaptcha(base = BASE) {
  const res = await req('GET', '/api/signup/captcha', { base });
  if (res.status !== 200 || !res.json?.id || !res.json?.code) {
    throw new Error(`captcha failed: ${res.status} ${res.text.slice(0, 200)}`);
  }
  return { id: res.json.id, code: res.json.code };
}

function findLocalDb() {
  const dir = join(root, '.wrangler/state/v3/d1/miniflare-D1DatabaseObject');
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
      const cols = db.prepare('PRAGMA table_info(tenants)').all().map((c) => c.name);
      if (!cols.includes('route_status')) {
        db.close();
        continue;
      }
      return db;
    } catch {
      // try next file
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
  const dir = join(root, '.wrangler/state/v3/kv/miniflare-KVNamespaceObject');
  let files = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  } catch {
    return;
  }
  for (const f of files) {
    try {
      const kv = new DatabaseSync(join(dir, f));
      kv.prepare("DELETE FROM _mf_entries WHERE key LIKE 'rl:%' OR key LIKE 'cap:%'").run();
      kv.close();
    } catch {
      // ignore
    }
  }
}

const db = findLocalDb();
if (!db) {
  console.error('找不到本地 D1 数据库（需要已应用 0002_m2.sql）。请先运行 npm run db:migrate:local && npm run db:seed:local');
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

// ---------------------------------------------------------------- mock Cloudflare API
const mock = { routes: [], customHostnames: [], requests: [] };

function startMockServer() {
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const url = new URL(request.url, MOCK_BASE);
      const send = (status, obj) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(obj));
      };
      if (request.method === 'GET' && url.pathname === '/_mock/routes') {
        return send(200, { routes: mock.routes });
      }
      if (request.method === 'GET' && url.pathname === '/_mock/requests') {
        return send(200, { requests: mock.requests });
      }
      if (request.method === 'POST' && url.pathname === '/_mock/reset') {
        mock.routes = [];
        mock.customHostnames = [];
        mock.requests = [];
        return send(200, { ok: true });
      }
      const chMatch = /^\/zones\/([^/]+)\/custom_hostnames(?:\/([^/]+))?$/.exec(url.pathname);
      if (chMatch) {
        const auth = request.headers.authorization || '';
        const authOk = auth === `Bearer ${MOCK_TOKEN}`;
        let parsed = {};
        try {
          parsed = JSON.parse(body || '{}');
        } catch {
          parsed = {};
        }
        mock.requests.push({
          kind: 'custom_hostnames',
          method: request.method,
          zoneId: chMatch[1],
          id: chMatch[2] || null,
          hostname: parsed.hostname || null,
          ssl: parsed.ssl || null,
          authOk,
        });
        if (!authOk) {
          return send(401, { success: false, errors: [{ code: 10000, message: 'Authentication error' }] });
        }
        if (request.method === 'POST' && !chMatch[2]) {
          if (String(parsed.hostname || '').includes('fail')) {
            return send(403, { success: false, errors: [{ code: 10000, message: 'mock custom hostname failure' }] });
          }
          if (mock.customHostnames.some((h) => h.hostname === parsed.hostname)) {
            return send(400, { success: false, errors: [{ code: 1406, message: 'Duplicate custom hostname' }] });
          }
          const hostname = {
            id: `ch_mock_${mock.customHostnames.length + 1}`,
            hostname: parsed.hostname,
            status: 'pending',
            ssl: { status: 'pending_validation' },
            ownership_verification: { type: 'txt', name: `_cf-custom-hostname.${parsed.hostname}`, value: 'mock-verify' },
          };
          mock.customHostnames.push(hostname);
          return send(200, { success: true, errors: [], messages: [], result: hostname });
        }
        if (request.method === 'GET' && chMatch[2]) {
          const found = mock.customHostnames.find((h) => h.id === chMatch[2]);
          if (!found) return send(404, { success: false, errors: [{ code: 404, message: 'not found' }] });
          return send(200, {
            success: true,
            errors: [],
            messages: [],
            result: { ...found, status: 'active', ssl: { status: 'active' } },
          });
        }
        if (request.method === 'DELETE' && chMatch[2]) {
          const idx = mock.customHostnames.findIndex((h) => h.id === chMatch[2]);
          if (idx >= 0) mock.customHostnames.splice(idx, 1);
          return send(200, { success: true, errors: [], messages: [], result: { id: chMatch[2] } });
        }
        return send(404, { success: false, errors: [{ code: 404, message: 'not found' }] });
      }
      const match = /^\/zones\/([^/]+)\/workers\/routes$/.exec(url.pathname);
      if (request.method === 'POST' && match) {
        let parsed = {};
        try {
          parsed = JSON.parse(body || '{}');
        } catch {
          parsed = {};
        }
        const auth = request.headers.authorization || '';
        const authOk = auth === `Bearer ${MOCK_TOKEN}`;
        mock.requests.push({
          zoneId: match[1],
          pattern: parsed.pattern,
          script: parsed.script,
          authOk,
        });
        if (!authOk) {
          return send(401, { success: false, errors: [{ code: 10000, message: 'Authentication error' }] });
        }
        if (String(parsed.pattern || '').includes('fail')) {
          return send(403, { success: false, errors: [{ code: 10000, message: 'mock route failure' }] });
        }
        if (mock.routes.some((r) => r.pattern === parsed.pattern)) {
          return send(400, { success: false, errors: [{ code: 10020, message: 'Route already exists' }] });
        }
        const route = {
          id: `mock_${mock.routes.length + 1}`,
          pattern: parsed.pattern,
          script: parsed.script,
        };
        mock.routes.push(route);
        return send(200, { success: true, errors: [], messages: [], result: route });
      }
      send(404, { success: false, errors: [{ code: 404, message: 'not found' }] });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(MOCK_PORT, '127.0.0.1', () => resolve(server));
  });
}

const createdTenantIds = [];
const createdLeadIds = [];
let planBackup = null;
let runStartSql = '';
let mockServer = null;

function cleanup() {
  try {
    for (const id of createdTenantIds) {
      for (const table of ['media', 'staff', 'zones', 'shop_settings', 'channels', 'invoices', 'audit_logs', 'users']) {
        dbRun(`DELETE FROM ${table} WHERE tenant_id = ?`, id);
      }
      dbRun('DELETE FROM tenants WHERE id = ?', id);
    }
    for (const id of createdLeadIds) dbRun('DELETE FROM leads WHERE id = ?', id);
    dbRun("DELETE FROM platform_settings WHERE key LIKE 'basic_auth%'");
    if (runStartSql) {
      dbRun(
        "DELETE FROM audit_logs WHERE tenant_id IS NULL AND (target LIKE 'lead:%' OR target = 'plan:basic' OR action = 'system_config.update') AND created_at >= ?",
        runStartSql,
      );
    }
    if (planBackup) {
      dbRun(
        "UPDATE plans SET name = ?, price_month = ?, price_year = ?, staff_max = ?, photo_max = ?, video_max = ?, zone_max = ?, store_max = ?, custom_domain = ?, staff_portal = ?, languages = ? WHERE id = 'basic'",
        planBackup.name,
        planBackup.price_month,
        planBackup.price_year,
        planBackup.staff_max,
        planBackup.photo_max,
        planBackup.video_max,
        planBackup.zone_max,
        planBackup.store_max,
        planBackup.custom_domain,
        planBackup.staff_portal,
        planBackup.languages,
      );
    }
    clearKvRateLimits();
  } catch (err) {
    console.error('清理测试数据失败:', err);
  }
}

async function main() {
  try {
    const ping = await fetch(`${BASE}/api/public/demo/gate`);
    if (!ping.ok) throw new Error(`HTTP ${ping.status}`);
  } catch (err) {
    console.error(`无法连接 ${BASE}，请先启动 npm run dev:api:m2（${err.message}）`);
    process.exit(1);
  }
  try {
    const ping = await fetch(`${BASE_NO_TOKEN}/api/public/demo/gate`);
    if (!ping.ok) throw new Error(`HTTP ${ping.status}`);
  } catch (err) {
    console.error(
      `无法连接 ${BASE_NO_TOKEN}（无 token 实例），请先启动 npm run dev:api:notoken（${err.message}）`,
    );
    process.exit(1);
  }

  mockServer = await startMockServer();
  runStartSql = dbGet("SELECT datetime('now') AS t").t;
  clearKvRateLimits();
  console.log(`smoke:m2 run ${RUN} @ ${BASE} / ${BASE_NO_TOKEN} (mock CF ${MOCK_BASE})`);

  // ---------------------------------------------------------------- check-slug
  section('check-slug');
  {
    const ok = await req('GET', `/api/signup/check-slug?slug=${slug1}`);
    eq('可用 slug', [ok.status, ok.json], [200, { available: true }]);
    eq('保留词 admin', (await req('GET', '/api/signup/check-slug?slug=admin')).json, { available: false, reason: 'reserved' });
    eq('保留词 signup', (await req('GET', '/api/signup/check-slug?slug=signup')).json, { available: false, reason: 'reserved' });
    eq('保留词 photo', (await req('GET', '/api/signup/check-slug?slug=photo')).json, { available: false, reason: 'reserved' });
    eq('太短', (await req('GET', '/api/signup/check-slug?slug=abcd')).json, { available: false, reason: 'invalid' });
    eq('太长', (await req('GET', `/api/signup/check-slug?slug=${'a'.repeat(21)}`)).json, { available: false, reason: 'invalid' });
    eq('非法字符', (await req('GET', '/api/signup/check-slug?slug=ab_cd')).json, { available: false, reason: 'invalid' });
    eq('连字符开头', (await req('GET', '/api/signup/check-slug?slug=-abcde')).json, { available: false, reason: 'invalid' });
    eq('连字符结尾', (await req('GET', '/api/signup/check-slug?slug=abcde-')).json, { available: false, reason: 'invalid' });
    eq('连续连字符', (await req('GET', '/api/signup/check-slug?slug=ab--cd')).json, { available: false, reason: 'invalid' });
    eq('保留词 demo', (await req('GET', '/api/signup/check-slug?slug=demo')).json, { available: false, reason: 'reserved' });
    eq('缺参数', (await req('GET', '/api/signup/check-slug')).json, { available: false, reason: 'invalid' });
    eq('大写归一化', (await req('GET', '/api/signup/check-slug?slug=MyShop')).json, { available: true });
    eq('合法连字符', (await req('GET', '/api/signup/check-slug?slug=my-shop-1')).json, { available: true });
  }

  // ---------------------------------------------------------------- 注册验证码
  section('注册验证码');
  {
    clearKvRateLimits();
    const cap = await req('GET', '/api/signup/captcha');
    eq('captcha 200', cap.status, 200);
    check('captcha id 32 位 hex', /^[0-9a-f]{32}$/.test(cap.json?.id ?? ''), `got ${cap.json?.id}`);
    check(
      'captcha code 4 位字符集',
      /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/.test(cap.json?.code ?? ''),
      `got ${cap.json?.code}`,
    );
    check(
      'captcha svg 120x44',
      typeof cap.json?.svg === 'string' &&
        cap.json.svg.startsWith('<svg') &&
        cap.json.svg.includes('width="120"') &&
        cap.json.svg.includes('height="44"'),
    );
    check('captcha Cache-Control no-store', /no-store/.test(cap.headers.get('cache-control') ?? ''));

    const validBody = {
      shop_name: '验证码测试店',
      contact_name: '验证码店长',
      whatsapp: '60123456789',
      email: `cap-${RUN}@smoke.kl`,
      password: PASSWORD,
      slug: `cap${RUN}`,
    };
    const missing = await req('POST', '/api/signup', { body: validBody });
    eq('缺 captcha → 400 captcha_invalid', [missing.status, missing.json?.error], [400, 'captcha_invalid']);

    const wrongCode = cap.json.code === 'AAAA' ? 'BBBB' : 'AAAA';
    const wrong = await req('POST', '/api/signup', {
      body: { ...validBody, captcha_id: cap.json.id, captcha_code: wrongCode },
    });
    eq('错误验证码 → 400 captcha_invalid', [wrong.status, wrong.json?.error], [400, 'captcha_invalid']);
    const afterWrong = await req('POST', '/api/signup', {
      body: { ...validBody, captcha_id: cap.json.id, captcha_code: cap.json.code },
    });
    eq('错误后同 id 已作废', [afterWrong.status, afterWrong.json?.error], [400, 'captcha_invalid']);

    const expired = await req('POST', '/api/signup', {
      body: { ...validBody, captcha_id: '0'.repeat(32), captcha_code: 'ABCD' },
    });
    eq('不存在/过期 id → 400 captcha_invalid', [expired.status, expired.json?.error], [400, 'captcha_invalid']);

    clearKvRateLimits();
    const cap2 = await req('GET', '/api/signup/captcha');
    const ok = await req('POST', '/api/signup', {
      body: { ...validBody, captcha_id: cap2.json.id, captcha_code: cap2.json.code.toLowerCase() },
    });
    check('小写验证码可注册 201', ok.status === 201, `status ${ok.status} ${ok.text.slice(0, 200)}`);
    if (ok.status === 201) createdTenantIds.push(ok.json?.tenant?.id);
    const reuse = await req('POST', '/api/signup', {
      body: {
        ...validBody,
        email: `cap2-${RUN}@smoke.kl`,
        slug: `cap2${RUN}`,
        captcha_id: cap2.json.id,
        captcha_code: cap2.json.code,
      },
    });
    eq('验证码重用 → 400 captcha_invalid', [reuse.status, reuse.json?.error], [400, 'captcha_invalid']);

    const fieldFirst = await req('POST', '/api/signup', {
      body: { shop_name: '', captcha_id: 'bad', captcha_code: 'bad' },
    });
    eq('字段校验先于验证码', [fieldFirst.status, fieldFirst.json?.error], [400, 'validation_failed']);

    clearKvRateLimits();
    let lastCap = null;
    for (let i = 0; i < 20; i++) lastCap = await req('GET', '/api/signup/captcha');
    eq('captcha 前 20 次 200', lastCap.status, 200);
    const cap21 = await req('GET', '/api/signup/captcha');
    eq('captcha 第 21 次 429', [cap21.status, cap21.json?.error], [429, 'rate_limited']);
    clearKvRateLimits();
  }

  // ---------------------------------------------------------------- 注册校验
  section('注册校验失败');
  {
    clearKvRateLimits();
    const empty = await req('POST', '/api/signup', { body: {} });
    eq('空 body 400 validation_failed', [empty.status, empty.json?.error], [400, 'validation_failed']);
    check(
      'fields 含必填项',
      ['shop_name', 'contact_name', 'whatsapp', 'email', 'password'].every(
        (k) => typeof empty.json?.fields?.[k] === 'string',
      ),
    );
    check('未传 slug 不报 slug 错误', empty.json?.fields?.slug === undefined);

    const bad = await req('POST', '/api/signup', {
      body: {
        shop_name: 'x'.repeat(61),
        contact_name: 'y'.repeat(41),
        whatsapp: '12345',
        email: 'not-an-email',
        password: 'abcdefgh',
        slug: 'admin',
      },
    });
    eq('多字段校验 400', [bad.status, bad.json?.error], [400, 'validation_failed']);
    eq('shop_name too_long', bad.json?.fields?.shop_name, 'too_long');
    eq('contact_name too_long', bad.json?.fields?.contact_name, 'too_long');
    eq('whatsapp invalid_whatsapp', bad.json?.fields?.whatsapp, 'invalid_whatsapp');
    eq('email invalid_email', bad.json?.fields?.email, 'invalid_email');
    eq('password weak_password', bad.json?.fields?.password, 'weak_password');
    eq('slug reserved_slug', bad.json?.fields?.slug, 'reserved_slug');

    const short = await req('POST', '/api/signup', {
      body: {
        shop_name: '店',
        contact_name: '人',
        whatsapp: '60123456789',
        email: `x-${RUN}@smoke.kl`,
        password: 'abc1',
        slug: 'ab',
      },
    });
    eq('password too_short', short.json?.fields?.password, 'too_short');
    eq('slug invalid_slug', short.json?.fields?.slug, 'invalid_slug');

    const wa1 = await req('POST', '/api/signup', {
      body: { shop_name: '店', contact_name: '人', whatsapp: '0123456789', email: `x-${RUN}@smoke.kl`, password: 'Abcd1234' },
    });
    eq('whatsapp 0 开头', wa1.json?.fields?.whatsapp, 'invalid_whatsapp');
    const wa2 = await req('POST', '/api/signup', {
      body: { shop_name: '店', contact_name: '人', whatsapp: '6012345678901234', email: `x-${RUN}@smoke.kl`, password: 'Abcd1234' },
    });
    eq('whatsapp 超 15 位', wa2.json?.fields?.whatsapp, 'invalid_whatsapp');
    clearKvRateLimits();
    const wa3 = await req('POST', '/api/signup', {
      body: { shop_name: '店', contact_name: '人', whatsapp: '60abc12345', email: `x-${RUN}@smoke.kl`, password: 'Abcd1234' },
    });
    eq('whatsapp 含字母', wa3.json?.fields?.whatsapp, 'invalid_whatsapp');
  }

  // ---------------------------------------------------------------- 注册成功
  section('注册成功（指定 slug）');
  let signupCookie = null;
  let signupCookie2 = null;
  let tenant1Id = null;
  let tenant2Id = null;
  let tenantFailId = null;
  let tenantNtId = null;
  let autoSlug = null;
  let adminCookie = null;
  let adminId = null;
  {
    clearKvRateLimits();
    const cap = await getCaptcha();
    const res = await req('POST', '/api/signup', {
      body: {
        shop_name: '烟测养生馆',
        contact_name: '烟测店长',
        whatsapp: '+60 12-345 6789',
        email: email1.toUpperCase(),
        password: PASSWORD,
        slug: slug1,
        captcha_id: cap.id,
        captcha_code: cap.code,
      },
    });
    check('signup 201', res.status === 201, `status ${res.status} ${res.text.slice(0, 200)}`);
    eq(
      'signup tenant 字段',
      [res.json?.tenant?.slug, res.json?.tenant?.name, res.json?.tenant?.plan, res.json?.tenant?.status],
      [slug1, '烟测养生馆', 'pro', 'trial'],
    );
    check('tenant id 前缀 tn_', /^tn_/.test(res.json?.tenant?.id ?? ''));
    const trialMs = Date.parse(res.json?.tenant?.trial_ends_at ?? '');
    check(
      'trial_ends_at ≈ now+14d',
      Number.isFinite(trialMs) && Math.abs(trialMs - (Date.now() + 14 * 86400_000)) < 60_000,
      `got ${res.json?.tenant?.trial_ends_at}`,
    );
    eq('album_url', res.json?.album_url, `https://${slug1}.welotg.com`);
    eq('admin_url', res.json?.admin_url, 'https://p.welotg.com/app/');
    eq('route_status active', res.json?.route_status, 'active');
    signupCookie = getCookie(res);
    check('Set-Cookie kl_session', !!signupCookie);
    const sc = res.headers.getSetCookie?.()[0] ?? res.headers.get('set-cookie') ?? '';
    check(
      'cookie 属性 HttpOnly/SameSite=Lax/Max-Age=604800',
      /HttpOnly/i.test(sc) && /SameSite=Lax/i.test(sc) && /Max-Age=604800/i.test(sc),
    );
    tenant1Id = res.json?.tenant?.id;
    createdTenantIds.push(tenant1Id);

    const t1 = dbGet('SELECT * FROM tenants WHERE id = ?', tenant1Id);
    check(
      'DB tenant 落库',
      t1 &&
        t1.slug === slug1 &&
        t1.name === '烟测养生馆' &&
        t1.plan === 'pro' &&
        t1.status === 'trial' &&
        t1.period_ends_at === null &&
        t1.route_status === 'active' &&
        t1.route_error === null,
    );
    const u1 = dbGet('SELECT * FROM users WHERE tenant_id = ?', tenant1Id);
    check(
      'DB owner 落库',
      u1 &&
        u1.role === 'owner' &&
        u1.email === email1 &&
        u1.name === '烟测店长' &&
        u1.active === 1 &&
        String(u1.password_hash).startsWith('pbkdf2$'),
    );
    const z1Count = dbGet('SELECT COUNT(*) AS cnt FROM zones WHERE tenant_id = ?', tenant1Id);
    check('DB 注册不建默认分区', Number(z1Count?.cnt) === 0, JSON.stringify(z1Count));
    const sh1 = dbGet('SELECT * FROM shop_settings WHERE tenant_id = ?', tenant1Id);
    check(
      'DB shop_settings 落库',
      sh1 &&
        sh1.shop_name === '烟测养生馆' &&
        sh1.whatsapp === '60123456789' &&
        sh1.lang === 'zh,en' &&
        sh1.theme === 'dark',
    );
    const ch1 = dbAll('SELECT code, label FROM channels WHERE tenant_id = ? ORDER BY code', tenant1Id);
    eq('DB channels 落库', ch1.map((c) => [c.code, c.label]), [['S', 'WhatsApp 群'], ['X', '小红书']]);
    const au1 = dbGet("SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.signup'", tenant1Id);
    check(
      'DB audit tenant.signup',
      au1 && au1.detail.includes(slug1) && au1.detail.includes(email1) && au1.user_id === u1.id,
    );

    const mockRoutes = await fetch(`${MOCK_BASE}/_mock/routes`).then((r) => r.json());
    check(
      'mock CF 收到精确路由',
      mockRoutes.routes.some((r) => r.pattern === `${slug1}.welotg.com/*` && r.script === 'kl-album-api'),
    );
    const mockReqs = await fetch(`${MOCK_BASE}/_mock/requests`).then((r) => r.json());
    check(
      'mock CF 鉴权 Bearer + zone id',
      mockReqs.requests.some(
        (r) =>
          r.authOk &&
          r.zoneId === 'd3817b2dfc1885116930e8e6a8680450' &&
          r.pattern === `${slug1}.welotg.com/*`,
      ),
    );

    const me = await req('GET', '/api/auth/me', { cookie: signupCookie });
    eq(
      '自动登录 /me',
      [me.status, me.json?.user?.email, me.json?.user?.role, me.json?.tenant?.id, me.json?.plan?.id, me.json?.impersonated],
      [200, email1, 'owner', tenant1Id, 'pro', false],
    );
    const staff = await req('GET', '/api/app/staff', { cookie: signupCookie });
    eq('新租户 /api/app/staff', [staff.status, staff.json?.total, staff.json?.items?.length], [200, 0, 0]);
    const zones = await req('GET', '/api/app/zones', { cookie: signupCookie });
    eq('新租户 /api/app/zones', [zones.status, zones.json?.items?.map((z) => z.name)], [200, []]);
    const shop = await req('GET', '/api/app/shop', { cookie: signupCookie });
    eq('新租户 /api/app/shop', [shop.status, shop.json?.shop?.shop_name, shop.json?.shop?.whatsapp], [200, '烟测养生馆', '60123456789']);
    await unlockGate(slug1);
    const pub = await req('GET', `/api/public/${slug1}`);
    eq(
      '新租户公开相册',
      [pub.status, pub.json?.shop?.name, pub.json?.status, pub.json?.zones?.map((z) => z.name)],
      [200, '烟测养生馆', 'trial', []],
    );
    eq('新租户公开相册无分区 chip 数据', [pub.json?.has_outcall, pub.json?.shop?.wechat, pub.json?.shop?.qq], [false, null, null]);
    const pubStaff = await req('GET', `/api/public/${slug1}/staff`);
    eq('新租户公开技师为空', [pubStaff.status, pubStaff.json?.total], [200, 0]);
    eq('注册后 check-slug taken', (await req('GET', `/api/signup/check-slug?slug=${slug1}`)).json, {
      available: false,
      reason: 'taken',
    });
  }

  section('注册成功（自动生成 slug）');
  {
    clearKvRateLimits();
    const cap = await getCaptcha();
    const res = await req('POST', '/api/signup', {
      body: {
        shop_name: '自动店名',
        contact_name: '自动店长',
        whatsapp: '+86 138 0013 8000',
        email: email2,
        password: PASSWORD,
        captcha_id: cap.id,
        captcha_code: cap.code,
      },
    });
    check('自动 slug signup 201', res.status === 201, `status ${res.status} ${res.text.slice(0, 200)}`);
    autoSlug = res.json?.tenant?.slug;
    check('自动 slug 6 位小写字母数字', /^[a-z0-9]{6}$/.test(autoSlug ?? ''), `got ${autoSlug}`);
    eq('自动 slug route active', res.json?.route_status, 'active');
    tenant2Id = res.json?.tenant?.id;
    createdTenantIds.push(tenant2Id);
    signupCookie2 = getCookie(res);
    check('自动 slug Set-Cookie', !!signupCookie2);
    const t2 = dbGet('SELECT * FROM tenants WHERE id = ?', tenant2Id);
    check('DB 自动 slug 租户', t2 && t2.slug === autoSlug && t2.route_status === 'active' && t2.status === 'trial');
    const sh2 = dbGet('SELECT * FROM shop_settings WHERE tenant_id = ?', tenant2Id);
    eq('国际号码 whatsapp 归一化落库', sh2?.whatsapp, '8613800138000');
  }

  // ---------------------------------------------------------------- 跨租户 IDOR
  section('跨租户 IDOR（租户 2 不能读写租户 1 资源）');
  {
    const zoneCreate = await req('POST', '/api/app/zones', { cookie: signupCookie, body: { name: 'A区' } });
    check('租户1创建分区 201', zoneCreate.status === 201, `status ${zoneCreate.status} ${zoneCreate.text.slice(0, 160)}`);
    const z1 = { id: zoneCreate.json?.zone?.id };
    const u1 = dbGet('SELECT id FROM users WHERE tenant_id = ?', tenant1Id);
    const staffCreate = await req('POST', '/api/app/staff', {
      cookie: signupCookie,
      body: { code: 'IDOR1', name: '租户1技师', zone_id: z1.id },
    });
    check('租户1创建技师 201', staffCreate.status === 201, `status ${staffCreate.status} ${staffCreate.text.slice(0, 160)}`);
    const staff1Id = staffCreate.json?.staff?.id;
    const form = new FormData();
    form.append('file', new Blob([PNG], { type: 'image/png' }), 'idor.png');
    const up = await req('POST', `/api/app/staff/${staff1Id}/media`, { raw: form, cookie: signupCookie });
    check('租户1上传媒体 201', up.status === 201, `status ${up.status} ${up.text.slice(0, 160)}`);
    const media1Id = up.json?.media?.id;

    const listStaff = await req('GET', '/api/app/staff', { cookie: signupCookie2 });
    check('租户2 staff 列表不含租户1技师', listStaff.status === 200 && !(listStaff.json?.items ?? []).some((s) => s.id === staff1Id));
    const listZones = await req('GET', '/api/app/zones', { cookie: signupCookie2 });
    check('租户2 zones 列表不含租户1分区', listZones.status === 200 && !(listZones.json?.items ?? []).some((z) => z.id === z1.id));
    const listTeam = await req('GET', '/api/app/team', { cookie: signupCookie2 });
    check('租户2 team 列表不含租户1账号', listTeam.status === 200 && !(listTeam.json?.items ?? []).some((u) => u.id === u1.id));

    const patchZone = await req('PATCH', `/api/app/zones/${z1.id}`, { cookie: signupCookie2, body: { name: 'hacked' } });
    eq('租户2 PATCH 租户1分区 404', [patchZone.status, patchZone.json?.error], [404, 'not_found']);
    const delZone = await req('DELETE', `/api/app/zones/${z1.id}`, { cookie: signupCookie2 });
    eq('租户2 DELETE 租户1分区 404', [delZone.status, delZone.json?.error], [404, 'not_found']);
    const patchStaff = await req('PATCH', `/api/app/staff/${staff1Id}`, { cookie: signupCookie2, body: { name: 'hacked' } });
    eq('租户2 PATCH 租户1技师 404', [patchStaff.status, patchStaff.json?.error], [404, 'not_found']);
    const statusStaff = await req('POST', `/api/app/staff/${staff1Id}/status`, { cookie: signupCookie2, body: { status: 'busy', minutes: 30 } });
    eq('租户2 改租户1技师状态 404', [statusStaff.status, statusStaff.json?.error], [404, 'not_found']);
    const delStaff = await req('DELETE', `/api/app/staff/${staff1Id}`, { cookie: signupCookie2 });
    eq('租户2 DELETE 租户1技师 404', [delStaff.status, delStaff.json?.error], [404, 'not_found']);
    const uploadOther = await req('POST', `/api/app/staff/${staff1Id}/media`, { raw: form, cookie: signupCookie2 });
    eq('租户2 向租户1技师上传 404', [uploadOther.status, uploadOther.json?.error], [404, 'not_found']);
    const coverOther = await req('POST', `/api/app/media/${media1Id}/cover`, { cookie: signupCookie2 });
    eq('租户2 改租户1媒体封面 404', [coverOther.status, coverOther.json?.error], [404, 'not_found']);
    const delMediaOther = await req('DELETE', `/api/app/media/${media1Id}`, { cookie: signupCookie2 });
    eq('租户2 DELETE 租户1媒体 404', [delMediaOther.status, delMediaOther.json?.error], [404, 'not_found']);
    const patchTeam = await req('PATCH', `/api/app/team/${u1.id}`, { cookie: signupCookie2, body: { name: 'hacked' } });
    eq('租户2 PATCH 租户1账号 404', [patchTeam.status, patchTeam.json?.error], [404, 'not_found']);

    const zoneAfter = dbGet('SELECT name FROM zones WHERE id = ?', z1.id);
    const staffAfter = dbGet('SELECT name, status FROM staff WHERE id = ?', staff1Id);
    const mediaAfter = dbGet('SELECT id FROM media WHERE id = ?', media1Id);
    const userAfter = dbGet('SELECT name FROM users WHERE id = ?', u1.id);
    check('租户1分区未被篡改', zoneAfter?.name === 'A区', JSON.stringify(zoneAfter));
    check('租户1技师未被篡改', staffAfter?.name === '租户1技师' && staffAfter?.status === 'free', JSON.stringify(staffAfter));
    check('租户1媒体仍存在', mediaAfter?.id === media1Id);
    check('租户1账号未被篡改', userAfter?.name !== 'hacked', JSON.stringify(userAfter));

    const cleanupMedia = await req('DELETE', `/api/app/media/${media1Id}`, { cookie: signupCookie });
    eq('租户1清理媒体 200', [cleanupMedia.status, cleanupMedia.json?.ok], [200, true]);
    const cleanupStaff = await req('DELETE', `/api/app/staff/${staff1Id}`, { cookie: signupCookie });
    eq('租户1清理技师 200', [cleanupStaff.status, cleanupStaff.json?.ok], [200, true]);
  }

  // ---------------------------------------------------------------- 重复 409
  section('重复 slug / email');
  {
    clearKvRateLimits();
    const capSlug = await getCaptcha();
    const dupSlug = await req('POST', '/api/signup', {
      body: {
        shop_name: '重复',
        contact_name: '人',
        whatsapp: '60123456789',
        email: `dup-${RUN}@smoke.kl`,
        password: PASSWORD,
        slug: slug1,
        captcha_id: capSlug.id,
        captcha_code: capSlug.code,
      },
    });
    eq('重复 slug 409 slug_taken', [dupSlug.status, dupSlug.json?.error], [409, 'slug_taken']);
    const capEmail = await getCaptcha();
    const dupEmail = await req('POST', '/api/signup', {
      body: {
        shop_name: '重复',
        contact_name: '人',
        whatsapp: '60123456789',
        email: email1.toUpperCase(),
        password: PASSWORD,
        slug: `dup${RUN}`,
        captcha_id: capEmail.id,
        captcha_code: capEmail.code,
      },
    });
    eq('重复 email 409 email_taken', [dupEmail.status, dupEmail.json?.error], [409, 'email_taken']);
    eq('重复请求未新建租户', dbGet('SELECT id FROM tenants WHERE slug = ?', slug1)?.id, tenant1Id);
  }

  // ---------------------------------------------------------------- 限流
  section('注册限流（5 次/小时/IP）');
  {
    clearKvRateLimits();
    let last = null;
    for (let i = 0; i < 5; i++) last = await req('POST', '/api/signup', { body: {} });
    eq('前 5 次 400', last.status, 400);
    const sixth = await req('POST', '/api/signup', { body: {} });
    eq('第 6 次 429 rate_limited', [sixth.status, sixth.json?.error], [429, 'rate_limited']);
    clearKvRateLimits();

    let lastCheck = null;
    for (let i = 0; i < 20; i++) lastCheck = await req('GET', `/api/signup/check-slug?slug=abcde${i % 10}`);
    eq('check-slug 前 20 次 200', lastCheck.status, 200);
    const check21 = await req('GET', '/api/signup/check-slug?slug=abcde');
    eq('check-slug 第 21 次 429', [check21.status, check21.json?.error], [429, 'rate_limited']);
    clearKvRateLimits();
  }

  // ---------------------------------------------------------------- 路由开通失败路径
  section('注册时 CF 路由失败（不阻塞注册）');
  {
    clearKvRateLimits();
    const cap = await getCaptcha();
    const res = await req('POST', '/api/signup', {
      body: {
        shop_name: '失败路由店',
        contact_name: '店长',
        whatsapp: '60123456789',
        email: emailFail,
        password: PASSWORD,
        slug: slugFail,
        captcha_id: cap.id,
        captcha_code: cap.code,
      },
    });
    check('失败路由 signup 仍 201', res.status === 201, `status ${res.status} ${res.text.slice(0, 200)}`);
    eq('route_status failed', res.json?.route_status, 'failed');
    tenantFailId = res.json?.tenant?.id;
    createdTenantIds.push(tenantFailId);
    const tf = dbGet('SELECT * FROM tenants WHERE id = ?', tenantFailId);
    check(
      'DB route_status failed + route_error',
      tf && tf.route_status === 'failed' && String(tf.route_error).includes('mock route failure'),
      `got ${tf?.route_status} / ${tf?.route_error}`,
    );
    check('失败路由仍自动登录', !!getCookie(res));
    await unlockGate(slugFail);
    const pub = await req('GET', `/api/public/${slugFail}`);
    eq('失败路由租户相册仍可访问', pub.status, 200);
  }

  // ---------------------------------------------------------------- 总控鉴权
  section('总控后台鉴权');
  {
    const adminLogin = await login('admin@klalbum.my', 'Admin@12345');
    check('平台管理员登录 200', adminLogin.status === 200, `status ${adminLogin.status}`);
    adminCookie = adminLogin.cookie;
    adminId = adminLogin.json?.user?.id;
    const me = await req('GET', '/api/auth/me', { cookie: adminCookie });
    eq('平台 /me', [me.status, me.json?.user?.role, me.json?.impersonated], [200, 'platform', false]);
    const noAuth = await req('GET', '/api/admin/stats');
    eq('未登录 401', [noAuth.status, noAuth.json?.error], [401, 'unauthorized']);
    const ownerGet = await req('GET', '/api/admin/stats', { cookie: signupCookie });
    eq('owner 访问 admin 403', [ownerGet.status, ownerGet.json?.error], [403, 'forbidden']);
    const ownerWrite = await req('POST', `/api/admin/tenants/${tenant1Id}/suspend`, { cookie: signupCookie });
    eq('owner 写 admin 403', [ownerWrite.status, ownerWrite.json?.error], [403, 'forbidden']);
  }

  // ---------------------------------------------------------------- stats
  section('总控 stats');
  {
    const res = await req('GET', '/api/admin/stats', { cookie: adminCookie });
    check('stats 200', res.status === 200);
    check(
      'stats 计数',
      res.json?.tenants_total >= 4 &&
        res.json?.trial >= 3 &&
        res.json?.active >= 1 &&
        res.json?.suspended === 0 &&
        res.json?.cancelled === 0,
      JSON.stringify(res.json),
    );
    check('stats mrr >= 50', res.json?.mrr >= 50, `mrr=${res.json?.mrr}`);
    check('stats leads_new 数字', typeof res.json?.leads_new === 'number');
    check('stats expiring_30d >= 3', res.json?.expiring_30d >= 3, `got ${res.json?.expiring_30d}`);
    check(
      'stats recent_signups 含新租户',
      Array.isArray(res.json?.recent_signups) &&
        res.json.recent_signups.some(
          (t) => t.id === tenant1Id && t.slug === slug1 && t.name === '烟测养生馆' && typeof t.created_at === 'string',
        ),
    );
  }

  // ---------------------------------------------------------------- tenants 列表
  section('总控租户列表（搜索/筛选/分页）');
  {
    const list = await req('GET', '/api/admin/tenants', { cookie: adminCookie });
    check('列表 200', list.status === 200);
    eq('分页字段', [list.json?.page, list.json?.page_size], [1, 20]);
    check('total >= 4', list.json?.total >= 4, `total=${list.json?.total}`);
    const item = list.json?.items?.find((t) => t.id === tenant1Id);
    check(
      '列表项字段完整',
      item &&
        item.slug === slug1 &&
        item.owner_email === email1 &&
        item.staff_count === 0 &&
        item.route_status === 'active' &&
        'trial_ends_at' in item &&
        'period_ends_at' in item &&
        'created_at' in item,
    );
    const bySlug = await req('GET', `/api/admin/tenants?search=${slug1}`, { cookie: adminCookie });
    eq('搜索 slug', [bySlug.json?.total, bySlug.json?.items?.[0]?.id], [1, tenant1Id]);
    const byEmail = await req('GET', `/api/admin/tenants?search=${encodeURIComponent(email1)}`, { cookie: adminCookie });
    eq('搜索 owner email', [byEmail.json?.total, byEmail.json?.items?.[0]?.id], [1, tenant1Id]);
    const byName = await req('GET', `/api/admin/tenants?search=${encodeURIComponent('烟测')}`, { cookie: adminCookie });
    check('搜索店名', byName.json?.items?.some((t) => t.id === tenant1Id));
    const byPct = await req('GET', `/api/admin/tenants?search=${encodeURIComponent('%')}`, { cookie: adminCookie });
    eq('搜索 % 已转义', byPct.json?.total, 0);
    const byTrial = await req('GET', '/api/admin/tenants?status=trial', { cookie: adminCookie });
    check(
      '筛选 status=trial',
      byTrial.json?.items?.length >= 3 && byTrial.json.items.every((t) => t.status === 'trial'),
    );
    const byPro = await req('GET', '/api/admin/tenants?plan=pro', { cookie: adminCookie });
    check('筛选 plan=pro', byPro.json?.total >= 4 && byPro.json?.items?.every((t) => t.plan === 'pro'));
    const page2 = await req('GET', '/api/admin/tenants?page=2', { cookie: adminCookie });
    eq('分页 page=2', page2.json?.page, 2);
    const pageBad = await req('GET', '/api/admin/tenants?page=abc', { cookie: adminCookie });
    eq('非法 page 按 1', pageBad.json?.page, 1);
  }

  // ---------------------------------------------------------------- 租户详情
  section('总控租户详情');
  {
    const res = await req('GET', `/api/admin/tenants/${tenant1Id}`, { cookie: adminCookie });
    check('详情 200', res.status === 200);
    eq(
      '详情 tenant',
      [res.json?.tenant?.id, res.json?.tenant?.slug, res.json?.tenant?.route_status],
      [tenant1Id, slug1, 'active'],
    );
    eq('详情 plan', [res.json?.plan?.id, res.json?.plan?.price_month], ['pro', 50]);
    eq('详情 shop', [res.json?.shop?.shop_name, res.json?.shop?.whatsapp], ['烟测养生馆', '60123456789']);
    eq('详情 owner', [res.json?.owner?.email, res.json?.owner?.name], [email1, '烟测店长']);
    check(
      '详情 users',
      Array.isArray(res.json?.users) &&
        res.json.users.length === 1 &&
        res.json.users[0].role === 'owner' &&
        !('password_hash' in res.json.users[0]),
    );
    eq('详情 counts', res.json?.counts, { staff: 0, media: 0, zones: 1 });
    check('详情 invoices 数组', Array.isArray(res.json?.invoices) && res.json.invoices.length === 0);
    check(
      '详情 audit 含 signup',
      Array.isArray(res.json?.audit) &&
        res.json.audit.some((a) => a.action === 'tenant.signup' && a.user_email === email1),
    );
    const nf = await req('GET', '/api/admin/tenants/tn_nope', { cookie: adminCookie });
    eq('详情不存在 404', [nf.status, nf.json?.error], [404, 'not_found']);
  }

  // ---------------------------------------------------------------- PATCH 租户
  section('PATCH 租户（套餐/状态/日期/名称/域名）');
  const future = new Date(Date.now() + 60 * 86400_000).toISOString();
  const customDomain = `smoke-${RUN}.example.com`;
  {
    const res = await req('PATCH', `/api/admin/tenants/${tenant1Id}`, {
      cookie: adminCookie,
      body: {
        plan: 'premium',
        status: 'active',
        name: '烟测养生馆改',
        period_ends_at: future,
        custom_domain: customDomain,
      },
    });
    check('PATCH 200', res.status === 200, `status ${res.status} ${res.text.slice(0, 200)}`);
    eq(
      'PATCH 结果',
      [
        res.json?.tenant?.plan,
        res.json?.tenant?.status,
        res.json?.tenant?.name,
        res.json?.tenant?.period_ends_at,
        res.json?.tenant?.custom_domain,
      ],
      ['premium', 'active', '烟测养生馆改', future, customDomain],
    );
    const au = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.update' ORDER BY created_at DESC, id DESC LIMIT 1",
      tenant1Id,
    );
    check(
      'audit tenant.update 记录变更字段',
      au &&
        ['plan', 'status', 'name', 'period_ends_at', 'custom_domain'].every((k) => au.detail.includes(k)) &&
        au.user_id === adminId,
    );

    const badPlan = await req('PATCH', `/api/admin/tenants/${tenant1Id}`, { cookie: adminCookie, body: { plan: 'nope' } });
    eq('未知 plan 400', [badPlan.status, badPlan.json?.error], [400, 'invalid_request']);
    const badStatus = await req('PATCH', `/api/admin/tenants/${tenant1Id}`, { cookie: adminCookie, body: { status: 'bogus' } });
    eq('非法 status 400', [badStatus.status, badStatus.json?.error], [400, 'invalid_request']);
    const badDate = await req('PATCH', `/api/admin/tenants/${tenant1Id}`, { cookie: adminCookie, body: { trial_ends_at: 'not-a-date' } });
    eq('非法日期 400', [badDate.status, badDate.json?.error], [400, 'invalid_request']);
    const badDomain = await req('PATCH', `/api/admin/tenants/${tenant1Id}`, { cookie: adminCookie, body: { custom_domain: 'not a domain' } });
    eq('非法域名 400', [badDomain.status, badDomain.json?.error], [400, 'invalid_request']);
    const badDomainPath = await req('PATCH', `/api/admin/tenants/${tenant1Id}`, { cookie: adminCookie, body: { custom_domain: 'evil.example.com/path' } });
    eq('带路径域名 400', [badDomainPath.status, badDomainPath.json?.error], [400, 'invalid_request']);

    const clearDomain = await req('PATCH', `/api/admin/tenants/${tenant1Id}`, { cookie: adminCookie, body: { custom_domain: null } });
    eq('清空 custom_domain', [clearDomain.status, clearDomain.json?.tenant?.custom_domain], [200, null]);

    const domainRes = await req('POST', `/api/admin/tenants/${tenant1Id}/domain`, {
      cookie: adminCookie,
      body: { custom_domain: customDomain },
    });
    eq('POST domain 绑定成功', [domainRes.status, domainRes.json?.ok, domainRes.json?.custom_domain, domainRes.json?.custom_hostname_status], [200, true, customDomain, 'pending']);
    check(
      'POST domain 返回 tenant 与 hostname id',
      domainRes.json?.tenant?.custom_domain === customDomain &&
        domainRes.json?.tenant?.custom_hostname_id === 'ch_mock_1' &&
        domainRes.json?.custom_hostname_id === 'ch_mock_1',
      JSON.stringify(domainRes.json),
    );
    const chReq = mock.requests.find((r) => r.kind === 'custom_hostnames' && r.method === 'POST');
    check(
      'mock CF 收到 custom_hostnames POST（Bearer + ssl http/dv）',
      chReq && chReq.authOk && chReq.hostname === customDomain && chReq.ssl?.method === 'http' && chReq.ssl?.type === 'dv',
      JSON.stringify(chReq),
    );
    const domainAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.domain' ORDER BY created_at DESC, id DESC LIMIT 1",
      tenant1Id,
    );
    check('audit tenant.domain', domainAudit && domainAudit.detail.includes(customDomain));
    const dupDomain = await req('PATCH', `/api/admin/tenants/${tenant2Id}`, {
      cookie: adminCookie,
      body: { custom_domain: customDomain },
    });
    eq('重复域名 409', [dupDomain.status, dupDomain.json?.error], [409, 'domain_taken']);
    const chReqsBefore = mock.requests.filter((r) => r.kind === 'custom_hostnames').length;
    const changeDomain = await req('PATCH', `/api/admin/tenants/${tenant1Id}`, {
      cookie: adminCookie,
      body: { custom_domain: `smoke2-${RUN}.example.com` },
    });
    eq(
      'PATCH 改域名走统一 CF 流程（旧 hostname 删除后重新创建）',
      [changeDomain.status, changeDomain.json?.tenant?.custom_domain, changeDomain.json?.tenant?.custom_hostname_id, changeDomain.json?.tenant?.custom_hostname_status],
      [200, `smoke2-${RUN}.example.com`, 'ch_mock_1', 'pending'],
    );
    const chReqsAfter = mock.requests.filter((r) => r.kind === 'custom_hostnames').slice(chReqsBefore);
    check(
      'PATCH 改域名：CF DELETE 旧 + POST 新（Bearer + ssl http/dv）',
      chReqsAfter.length === 2 &&
        chReqsAfter[0].method === 'DELETE' &&
        chReqsAfter[0].id === 'ch_mock_1' &&
        chReqsAfter[1].method === 'POST' &&
        chReqsAfter[1].hostname === `smoke2-${RUN}.example.com` &&
        chReqsAfter[1].authOk &&
        chReqsAfter[1].ssl?.method === 'http' &&
        chReqsAfter[1].ssl?.type === 'dv',
      JSON.stringify(chReqsAfter),
    );
  }

  // ---------------------------------------------------------------- suspend / resume
  section('停用 / 恢复');
  {
    const sus = await req('POST', `/api/admin/tenants/${tenant1Id}/suspend`, { cookie: adminCookie });
    eq('suspend 200', [sus.status, sus.json?.tenant?.status], [200, 'suspended']);
    const pub = await req('GET', `/api/public/${slug1}`);
    eq('suspended 公开 403', [pub.status, pub.json?.error], [403, 'suspended']);
    const pubStaff = await req('GET', `/api/public/${slug1}/staff`);
    eq('suspended 公开 staff 403', [pubStaff.status, pubStaff.json?.error], [403, 'suspended']);
    const appRead = await req('GET', '/api/app/staff', { cookie: signupCookie });
    eq('suspended 后台 GET 可读', appRead.status, 200);
    const appWrite = await req('POST', '/api/app/zones', { cookie: signupCookie, body: { name: '停用区' } });
    eq('suspended 后台写 403', [appWrite.status, appWrite.json?.error], [403, 'tenant_suspended']);

    const res = await req('POST', `/api/admin/tenants/${tenant1Id}/resume`, { cookie: adminCookie });
    eq(
      'resume 200（保留未来 period_ends_at）',
      [res.status, res.json?.tenant?.status, res.json?.tenant?.period_ends_at],
      [200, 'active', future],
    );
    const pubAfter = await req('GET', `/api/public/${slug1}`);
    eq('resume 后公开 200', [pubAfter.status, pubAfter.json?.shop?.name], [200, '烟测养生馆']);
    const susAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.suspend' ORDER BY created_at DESC, id DESC LIMIT 1",
      tenant1Id,
    );
    const resAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.resume' ORDER BY created_at DESC, id DESC LIMIT 1",
      tenant1Id,
    );
    check('audit suspend/resume', !!susAudit && !!resAudit && resAudit.user_id === adminId);

    const sus2 = await req('POST', `/api/admin/tenants/${tenant2Id}/suspend`, { cookie: adminCookie });
    eq('suspend 试用租户', [sus2.status, sus2.json?.tenant?.status], [200, 'suspended']);
    const res2 = await req('POST', `/api/admin/tenants/${tenant2Id}/resume`, { cookie: adminCookie });
    const pe2 = Date.parse(res2.json?.tenant?.period_ends_at ?? '');
    check(
      'resume 空 period_ends_at 设为 now+30d',
      res2.status === 200 &&
        res2.json?.tenant?.status === 'active' &&
        Number.isFinite(pe2) &&
        Math.abs(pe2 - (Date.now() + 30 * 86400_000)) < 60_000,
      `got ${res2.json?.tenant?.period_ends_at}`,
    );

    const pastIso = new Date(Date.now() - 5 * 86400_000).toISOString();
    dbRun('UPDATE tenants SET period_ends_at = ? WHERE id = ?', pastIso, tenant2Id);
    await req('POST', `/api/admin/tenants/${tenant2Id}/suspend`, { cookie: adminCookie });
    const res3 = await req('POST', `/api/admin/tenants/${tenant2Id}/resume`, { cookie: adminCookie });
    const pe3 = Date.parse(res3.json?.tenant?.period_ends_at ?? '');
    check(
      'resume 已过期 period_ends_at 重设为 now+30d',
      res3.status === 200 &&
        res3.json?.tenant?.status === 'active' &&
        Number.isFinite(pe3) &&
        Math.abs(pe3 - (Date.now() + 30 * 86400_000)) < 60_000,
      `got ${res3.json?.tenant?.period_ends_at}`,
    );
  }

  // ---------------------------------------------------------------- extend-trial
  section('延长试用');
  {
    const before = dbGet('SELECT * FROM tenants WHERE id = ?', tenantFailId);
    const sus = await req('POST', `/api/admin/tenants/${tenantFailId}/suspend`, { cookie: adminCookie });
    eq('suspend 试用租户', [sus.status, sus.json?.tenant?.status], [200, 'suspended']);
    const ext = await req('POST', `/api/admin/tenants/${tenantFailId}/extend-trial`, {
      cookie: adminCookie,
      body: { days: 10 },
    });
    check('extend-trial 200', ext.status === 200, `status ${ext.status} ${ext.text.slice(0, 200)}`);
    eq('extend-trial 恢复 trial', ext.json?.tenant?.status, 'trial');
    const expected = new Date(Math.max(Date.now(), Date.parse(before.trial_ends_at)) + 10 * 86400_000).toISOString();
    check(
      'extend-trial 从 max(now, 原值) +10d',
      Math.abs(Date.parse(ext.json?.tenant?.trial_ends_at ?? '') - Date.parse(expected)) < 5000,
      `got ${ext.json?.tenant?.trial_ends_at} expected ~${expected}`,
    );
    const extAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.extend_trial' ORDER BY created_at DESC, id DESC LIMIT 1",
      tenantFailId,
    );
    check('audit tenant.extend_trial', extAudit && extAudit.user_id === adminId && extAudit.detail.includes('10'));
    const bad0 = await req('POST', `/api/admin/tenants/${tenantFailId}/extend-trial`, { cookie: adminCookie, body: { days: 0 } });
    eq('extend-trial days=0 400', [bad0.status, bad0.json?.error], [400, 'invalid_request']);
    const bad91 = await req('POST', `/api/admin/tenants/${tenantFailId}/extend-trial`, { cookie: adminCookie, body: { days: 91 } });
    eq('extend-trial days=91 400', [bad91.status, bad91.json?.error], [400, 'invalid_request']);
    const badStr = await req('POST', `/api/admin/tenants/${tenantFailId}/extend-trial`, { cookie: adminCookie, body: { days: 'x' } });
    eq('extend-trial days 非数字 400', [badStr.status, badStr.json?.error], [400, 'invalid_request']);
  }

  // ---------------------------------------------------------------- impersonate
  section('代登录（impersonate）');
  {
    const imp = await req('POST', `/api/admin/tenants/${tenant1Id}/impersonate`, { cookie: adminCookie });
    check('impersonate 200', imp.status === 200, `status ${imp.status} ${imp.text.slice(0, 200)}`);
    eq('impersonate 响应', [imp.json?.ok, imp.json?.redirect], [true, '/app/']);
    const impCookie = getCookie(imp);
    check('impersonate Set-Cookie', !!impCookie && impCookie !== adminCookie);
    const me = await req('GET', '/api/auth/me', { cookie: impCookie });
    eq(
      'impersonate /me',
      [me.status, me.json?.user?.email, me.json?.user?.role, me.json?.tenant?.id, me.json?.impersonated, me.json?.impersonated_by],
      [200, email1, 'owner', tenant1Id, true, '平台管理员'],
    );
    const staff = await req('GET', '/api/app/staff', { cookie: impCookie });
    eq('impersonate /api/app/staff 可读', staff.status, 200);
    const write = await req('POST', '/api/app/zones', { cookie: impCookie, body: { name: '代登录区' } });
    eq('impersonate 写操作可用', [write.status, write.json?.zone?.name], [201, '代登录区']);
    const adminTry = await req('GET', '/api/admin/stats', { cookie: impCookie });
    eq('impersonate 不能访问 admin', [adminTry.status, adminTry.json?.error], [403, 'forbidden']);
    const audit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.impersonate' ORDER BY created_at DESC, id DESC LIMIT 1",
      tenant1Id,
    );
    check('audit tenant.impersonate', audit && audit.user_id === adminId && audit.detail.includes(email1));
    const out = await req('POST', '/api/auth/logout', { cookie: impCookie });
    eq('impersonate logout 200', [out.status, out.json?.ok], [200, true]);
    const sc = out.headers.getSetCookie?.()[0] ?? out.headers.get('set-cookie') ?? '';
    check('impersonate logout 清 cookie', /Max-Age=0/i.test(sc));
    const meAfter = await req('GET', '/api/auth/me', { cookie: impCookie });
    eq('impersonate logout 后 /me 401', [meAfter.status, meAfter.json?.error], [401, 'unauthorized']);
    const adminStill = await req('GET', '/api/admin/stats', { cookie: adminCookie });
    eq('admin session 不受影响', adminStill.status, 200);

    const exitNotImp = await req('POST', '/api/auth/exit-impersonation', { cookie: adminCookie });
    eq('exit-impersonation 非代登录 403', [exitNotImp.status, exitNotImp.json?.error], [403, 'not_impersonating']);
    const exitNotImpSc = exitNotImp.headers.getSetCookie?.()[0] ?? exitNotImp.headers.get('set-cookie') ?? '';
    check('exit-impersonation 非代登录清 cookie', /Max-Age=0/i.test(exitNotImpSc));
    const adminStill2 = await req('GET', '/api/admin/stats', { cookie: adminCookie });
    eq('exit-impersonation 非代登录不影响 admin session', adminStill2.status, 200);

    const imp2 = await req('POST', `/api/admin/tenants/${tenant1Id}/impersonate`, { cookie: adminCookie });
    const imp2Cookie = getCookie(imp2);
    check('impersonate 再次 200', imp2.status === 200 && !!imp2Cookie);
    const exitImp = await req('POST', '/api/auth/exit-impersonation', { cookie: imp2Cookie });
    eq('exit-impersonation 200', [exitImp.status, exitImp.json?.ok, exitImp.json?.redirect], [200, true, '/admin/']);
    const backCookie = getCookie(exitImp);
    check('exit-impersonation Set-Cookie 新会话', !!backCookie && backCookie !== imp2Cookie);
    const oldMe = await req('GET', '/api/auth/me', { cookie: imp2Cookie });
    eq('exit-impersonation 旧代登录会话失效', [oldMe.status, oldMe.json?.error], [401, 'unauthorized']);
    const backMe = await req('GET', '/api/auth/me', { cookie: backCookie });
    eq(
      'exit-impersonation 后 /me 为平台管理员',
      [backMe.status, backMe.json?.user?.email, backMe.json?.user?.role, backMe.json?.tenant, backMe.json?.impersonated],
      [200, 'admin@klalbum.my', 'platform', null, false],
    );
    const backAdmin = await req('GET', '/api/admin/stats', { cookie: backCookie });
    eq('exit-impersonation 后可访问 admin', backAdmin.status, 200);
    const exitAudit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.exit_impersonate' ORDER BY created_at DESC, id DESC LIMIT 1",
      tenant1Id,
    );
    check(
      'audit tenant.exit_impersonate',
      exitAudit && exitAudit.user_id === adminId && exitAudit.detail.includes(email1),
    );

    const imp3 = await req('POST', `/api/admin/tenants/${tenant1Id}/impersonate`, { cookie: adminCookie });
    const imp3Cookie = getCookie(imp3);
    dbRun('UPDATE users SET active = 0 WHERE id = ?', adminId);
    const exitGone = await req('POST', '/api/auth/exit-impersonation', { cookie: imp3Cookie });
    dbRun('UPDATE users SET active = 1 WHERE id = ?', adminId);
    eq('exit-impersonation admin 失效 403', [exitGone.status, exitGone.json?.error], [403, 'admin_unavailable']);
    const exitGoneSc = exitGone.headers.getSetCookie?.()[0] ?? exitGone.headers.get('set-cookie') ?? '';
    check('exit-impersonation admin 失效清 cookie', /Max-Age=0/i.test(exitGoneSc));
    const goneMe = await req('GET', '/api/auth/me', { cookie: imp3Cookie });
    eq('exit-impersonation admin 失效销毁代登录会话', [goneMe.status, goneMe.json?.error], [401, 'unauthorized']);
  }

  // ---------------------------------------------------------------- provision-route
  section('provision-route（mock CF 成功 / 已存在 / 失败）');
  {
    await fetch(`${MOCK_BASE}/_mock/reset`, { method: 'POST' });
    dbRun("UPDATE tenants SET route_status = 'failed', route_error = 'manual' WHERE id = ?", tenant1Id);
    const prov1 = await req('POST', `/api/admin/tenants/${tenant1Id}/provision-route`, { cookie: adminCookie });
    eq('成功 → active', [prov1.status, prov1.json?.route_status, prov1.json?.route_error], [200, 'active', undefined]);
    const t1 = dbGet('SELECT route_status, route_error FROM tenants WHERE id = ?', tenant1Id);
    eq('DB active + route_error null', [t1.route_status, t1.route_error], ['active', null]);
    const mockRoutes = await fetch(`${MOCK_BASE}/_mock/routes`).then((r) => r.json());
    check(
      'mock 收到新路由',
      mockRoutes.routes.some((r) => r.pattern === `${slug1}.welotg.com/*` && r.script === 'kl-album-api'),
    );
    const prov2 = await req('POST', `/api/admin/tenants/${tenant1Id}/provision-route`, { cookie: adminCookie });
    eq('已存在（10020）→ active', [prov2.status, prov2.json?.route_status], [200, 'active']);
    const provFail = await req('POST', `/api/admin/tenants/${tenantFailId}/provision-route`, { cookie: adminCookie });
    eq('失败 → failed', [provFail.status, provFail.json?.route_status], [200, 'failed']);
    check(
      '失败带 route_error',
      typeof provFail.json?.route_error === 'string' && provFail.json.route_error.includes('mock route failure'),
    );
    const tf = dbGet('SELECT route_status, route_error FROM tenants WHERE id = ?', tenantFailId);
    check('DB failed + route_error', tf.route_status === 'failed' && typeof tf.route_error === 'string');
    const audit = dbGet(
      "SELECT * FROM audit_logs WHERE tenant_id = ? AND action = 'tenant.provision_route' ORDER BY created_at DESC, id DESC LIMIT 1",
      tenant1Id,
    );
    check('audit tenant.provision_route', audit && audit.user_id === adminId);
  }

  // ---------------------------------------------------------------- 无 token → pending
  section('无 CF_API_TOKEN → pending（8788 实例）');
  {
    const before = (await fetch(`${MOCK_BASE}/_mock/requests`).then((r) => r.json())).requests.length;
    clearKvRateLimits();
    const cap = await getCaptcha(BASE_NO_TOKEN);
    const res = await req('POST', '/api/signup', {
      base: BASE_NO_TOKEN,
      body: {
        shop_name: '无令牌店',
        contact_name: '店长',
        whatsapp: '60123456789',
        email: emailNoTok,
        password: PASSWORD,
        slug: slugNoTok,
        captcha_id: cap.id,
        captcha_code: cap.code,
      },
    });
    check('无 token signup 201', res.status === 201, `status ${res.status} ${res.text.slice(0, 200)}`);
    eq('route_status pending', res.json?.route_status, 'pending');
    tenantNtId = res.json?.tenant?.id;
    createdTenantIds.push(tenantNtId);
    const t = dbGet('SELECT * FROM tenants WHERE id = ?', tenantNtId);
    check('DB pending + route_error null', t && t.route_status === 'pending' && t.route_error === null);
    const after = (await fetch(`${MOCK_BASE}/_mock/requests`).then((r) => r.json())).requests.length;
    eq('无 token 未调用 mock CF', after, before);
    const adminNt = await login('admin@klalbum.my', 'Admin@12345', {}, BASE_NO_TOKEN);
    check('8788 平台管理员登录', adminNt.status === 200);
    const prov = await req('POST', `/api/admin/tenants/${tenantNtId}/provision-route`, {
      base: BASE_NO_TOKEN,
      cookie: adminNt.cookie,
    });
    eq('无 token provision-route → pending', [prov.status, prov.json?.route_status], [200, 'pending']);
  }

  // ---------------------------------------------------------------- plans
  section('套餐配置');
  {
    const list = await req('GET', '/api/admin/plans', { cookie: adminCookie });
    eq('plans 列表', [list.status, list.json?.items?.map((p) => p.id)], [200, ['basic', 'pro', 'premium']]);
    const basicBefore = list.json.items.find((p) => p.id === 'basic');
    planBackup = { ...basicBefore };
    const patch = await req('PATCH', '/api/admin/plans/basic', {
      cookie: adminCookie,
      body: { name: '基础版Plus', price_month: 109, staff_max: 16, store_max: 2, custom_domain: 1, languages: 'zh,en,ms' },
    });
    check('PATCH plan 200', patch.status === 200, `status ${patch.status} ${patch.text.slice(0, 200)}`);
    eq(
      'PATCH plan 结果',
      [
        patch.json?.plan?.name,
        patch.json?.plan?.price_month,
        patch.json?.plan?.staff_max,
        patch.json?.plan?.store_max,
        patch.json?.plan?.custom_domain,
        patch.json?.plan?.languages,
      ],
      ['基础版Plus', 109, 16, 2, 1, 'zh,en,ms'],
    );
    const audit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'plan.update' AND target = 'plan:basic' ORDER BY created_at DESC, id DESC LIMIT 1",
    );
    check(
      'audit plan.update',
      audit && audit.tenant_id === null && audit.user_id === adminId && audit.detail.includes('price_month'),
    );
    const badPrice = await req('PATCH', '/api/admin/plans/basic', { cookie: adminCookie, body: { price_month: -1 } });
    eq('非法 price_month 400', [badPrice.status, badPrice.json?.error], [400, 'invalid_request']);
    const badStore = await req('PATCH', '/api/admin/plans/basic', { cookie: adminCookie, body: { store_max: 0 } });
    eq('非法 store_max 400', [badStore.status, badStore.json?.error], [400, 'invalid_request']);
    const badLang = await req('PATCH', '/api/admin/plans/basic', { cookie: adminCookie, body: { languages: 'fr' } });
    eq('非法 languages 400', [badLang.status, badLang.json?.error], [400, 'invalid_request']);
    const nf = await req('PATCH', '/api/admin/plans/nope', { cookie: adminCookie, body: { name: 'x' } });
    eq('不存在 plan 404', [nf.status, nf.json?.error], [404, 'not_found']);
    const restore = await req('PATCH', '/api/admin/plans/basic', {
      cookie: adminCookie,
      body: {
        name: basicBefore.name,
        price_month: basicBefore.price_month,
        staff_max: basicBefore.staff_max,
        store_max: basicBefore.store_max,
        custom_domain: basicBefore.custom_domain,
        languages: basicBefore.languages,
      },
    });
    eq(
      'PATCH plan 恢复',
      [restore.status, restore.json?.plan?.price_month, restore.json?.plan?.name, restore.json?.plan?.store_max, restore.json?.plan?.languages],
      [200, 20, '基础版', 1, 'en'],
    );
  }

  // ---------------------------------------------------------------- leads
  section('线索');
  {
    const leadId = `ld_smoke_${RUN}`;
    dbRun(
      "INSERT INTO leads (id, shop_name, contact, phone, email, message, status) VALUES (?, ?, ?, ?, ?, ?, 'new')",
      leadId,
      '烟测线索店',
      'smoke-contact',
      '60123456789',
      `lead-${RUN}@smoke.kl`,
      'smoke lead message',
    );
    createdLeadIds.push(leadId);
    const list = await req('GET', '/api/admin/leads?status=new', { cookie: adminCookie });
    check('leads 列表 200', list.status === 200);
    check(
      'leads 含测试线索',
      list.json?.items?.some((l) => l.id === leadId && l.status === 'new') &&
        list.json?.page_size === 20 &&
        typeof list.json?.total === 'number',
    );
    const noAuthLeadsCount = await req('GET', '/api/admin/leads/new-count');
    eq('leads/new-count 未登录 401', [noAuthLeadsCount.status, noAuthLeadsCount.json?.error], [401, 'unauthorized']);
    const newCount1 = await req('GET', '/api/admin/leads/new-count', { cookie: adminCookie });
    check(
      'leads/new-count 200 且含本线索',
      newCount1.status === 200 && newCount1.json?.new_count >= 1,
      JSON.stringify(newCount1.json),
    );
    check(
      'leads 列表返回 new_count',
      list.json?.new_count === newCount1.json?.new_count,
      JSON.stringify({ list: list.json?.new_count, expected: newCount1.json?.new_count }),
    );
    const patch = await req('PATCH', `/api/admin/leads/${leadId}`, { cookie: adminCookie, body: { status: 'contacted' } });
    eq('PATCH lead 200', [patch.status, patch.json?.lead?.status], [200, 'contacted']);
    const newCount2 = await req('GET', '/api/admin/leads/new-count', { cookie: adminCookie });
    eq('PATCH 后 new_count 减 1', newCount2.json?.new_count, newCount1.json?.new_count - 1);
    const audit = dbGet(
      "SELECT * FROM audit_logs WHERE action = 'lead.update' AND target = ? ORDER BY created_at DESC, id DESC LIMIT 1",
      `lead:${leadId}`,
    );
    check(
      'audit lead.update',
      audit && audit.tenant_id === null && audit.user_id === adminId && audit.detail.includes('contacted'),
    );
    const bad = await req('PATCH', `/api/admin/leads/${leadId}`, { cookie: adminCookie, body: { status: 'bogus' } });
    eq('非法 lead 状态 400', [bad.status, bad.json?.error], [400, 'invalid_request']);
    const nf = await req('PATCH', '/api/admin/leads/ld_nope', { cookie: adminCookie, body: { status: 'lost' } });
    eq('不存在 lead 404', [nf.status, nf.json?.error], [404, 'not_found']);
    const contacted = await req('GET', '/api/admin/leads?status=contacted', { cookie: adminCookie });
    check('leads 筛选 contacted', contacted.json?.items?.some((l) => l.id === leadId));
  }

  // ---------------------------------------------------------------- audit
  section('审计日志');
  {
    const res = await req('GET', `/api/admin/audit?tenant_id=${tenant1Id}`, { cookie: adminCookie });
    check('audit 列表 200', res.status === 200);
    eq('audit page_size 50', res.json?.page_size, 50);
    const actions = new Set((res.json?.items ?? []).map((a) => a.action));
    for (const act of [
      'tenant.signup',
      'tenant.update',
      'tenant.suspend',
      'tenant.resume',
      'tenant.impersonate',
      'tenant.exit_impersonate',
      'tenant.provision_route',
      'tenant.domain',
    ]) {
      check(`audit 含 ${act}`, actions.has(act));
    }
    const first = res.json?.items?.[0];
    check(
      'audit 项字段',
      first &&
        'id' in first &&
        'tenant_id' in first &&
        first.tenant_name === '烟测养生馆改' &&
        'user_id' in first &&
        'user_email' in first &&
        'action' in first &&
        'target' in first &&
        'detail' in first &&
        'created_at' in first,
    );
    const planAudit = await req('GET', '/api/admin/audit?action=plan.update', { cookie: adminCookie });
    check(
      'audit 按 action=plan.update',
      planAudit.json?.items?.length >= 1 &&
        planAudit.json.items.every(
          (a) => a.action === 'plan.update' && a.tenant_id === null && a.user_email === 'admin@klalbum.my',
        ),
    );
    const signupAudit = await req('GET', '/api/admin/audit?action=tenant.signup', { cookie: adminCookie });
    check('audit 按 action=tenant.signup', signupAudit.json?.items?.some((a) => a.tenant_id === tenant1Id));
    const page2 = await req('GET', '/api/admin/audit?page=2', { cookie: adminCookie });
    eq('audit page=2', page2.json?.page, 2);
  }

  // ---------------------------------------------------------------- 系统配置（Basic Auth 后台门禁）
  section('系统配置（Basic Auth 后台门禁）');
  {
    dbRun("DELETE FROM platform_settings WHERE key LIKE 'basic_auth%'");
    const initial = await req('GET', '/api/admin/system-config', { cookie: adminCookie });
    eq(
      'system-config 默认未配置',
      [
        initial.status,
        initial.json?.basic_auth?.enabled,
        initial.json?.basic_auth?.username,
        initial.json?.basic_auth?.has_password,
        initial.json?.basic_auth?.enforced,
      ],
      [200, false, '', false, false],
    );
    const adminHtmlNoAuth = await req('GET', '/admin');
    eq('/admin 未配置不拦截', adminHtmlNoAuth.status, 200);

    const badUser = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { username: 'ab' },
    });
    eq('username 太短 400', [badUser.status, badUser.json?.error], [400, 'invalid_request']);
    const badPass = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { password: 'ab' },
    });
    eq('password 2 位太短 400', [badPass.status, badPass.json?.error], [400, 'invalid_request']);
    const enableNoPass = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { enabled: true },
    });
    eq('开启但无密码 400 password_required', [enableNoPass.status, enableNoPass.json?.error], [400, 'password_required']);
    const minPass = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { password: '123' },
    });
    eq(
      'password 3 位通过校验',
      [minPass.status, minPass.json?.basic_auth?.has_password],
      [200, true],
    );

    const saved = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { username: 'gate.admin', password: 'GatePass123' },
    });
    eq(
      '保存账号密码（未开启）',
      [
        saved.status,
        saved.json?.basic_auth?.username,
        saved.json?.basic_auth?.has_password,
        saved.json?.basic_auth?.enabled,
        saved.json?.basic_auth?.enforced,
      ],
      [200, 'gate.admin', true, false, false],
    );
    check(
      '响应不含密码/哈希',
      !JSON.stringify(saved.json).includes('GatePass123') && !JSON.stringify(saved.json).includes('pbkdf2'),
    );
    const hashRow = dbGet("SELECT value FROM platform_settings WHERE key = 'basic_auth_password_hash'");
    check(
      '密码以哈希保存',
      Boolean(hashRow?.value?.startsWith('pbkdf2$')) && !String(hashRow?.value).includes('GatePass123'),
    );

    const rename = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { username: 'gate.admin2', password: '' },
    });
    eq(
      '留空密码不覆盖旧密码',
      [rename.status, rename.json?.basic_auth?.username, rename.json?.basic_auth?.has_password],
      [200, 'gate.admin2', true],
    );
    const hashAfter = dbGet("SELECT value FROM platform_settings WHERE key = 'basic_auth_password_hash'");
    eq('密码哈希未变', hashAfter?.value, hashRow?.value);

    const enabled = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      body: { enabled: true },
    });
    eq(
      '开启 Basic Auth',
      [enabled.status, enabled.json?.basic_auth?.enabled, enabled.json?.basic_auth?.enforced],
      [200, true, true],
    );

    const noAuthApi = await req('GET', '/api/admin/stats');
    eq('无 Basic 凭据 /api/admin 401', [noAuthApi.status, noAuthApi.json?.error], [401, 'basic_auth_required']);
    check(
      '401 带 WWW-Authenticate',
      (noAuthApi.headers.get('www-authenticate') ?? '').includes('Basic realm="Sakura Album Admin"'),
      noAuthApi.headers.get('www-authenticate') ?? '',
    );
    const noAuthHtml = await req('GET', '/admin');
    eq('无 Basic 凭据 /admin 401', noAuthHtml.status, 401);
    check('/admin 401 文本', /text\/plain/.test(noAuthHtml.headers.get('content-type') ?? ''));

    const wrongPassAuth = `Basic ${Buffer.from('gate.admin2:wrongpass').toString('base64')}`;
    const wrongPass = await req('GET', '/api/admin/stats', {
      cookie: adminCookie,
      headers: { Authorization: wrongPassAuth },
    });
    eq('错误密码 Basic 凭据 401', [wrongPass.status, wrongPass.json?.error], [401, 'basic_auth_required']);
    const wrongUserAuth = `Basic ${Buffer.from('nobody:GatePass123').toString('base64')}`;
    const wrongUser = await req('GET', '/api/admin/stats', {
      cookie: adminCookie,
      headers: { Authorization: wrongUserAuth },
    });
    eq('错误用户名 Basic 凭据 401', wrongUser.status, 401);
    check('Basic 401 Cache-Control no-store', /no-store/.test(wrongUser.headers.get('cache-control') ?? ''), wrongUser.headers.get('cache-control') ?? '');

    for (let i = 0; i < 28; i++) {
      await req('GET', '/api/admin/stats', { cookie: adminCookie, headers: { Authorization: wrongPassAuth } });
    }
    const lockedBasic = await req('GET', '/api/admin/stats', { cookie: adminCookie, headers: { Authorization: wrongPassAuth } });
    eq('Basic 连续失败 30 次后 429', [lockedBasic.status, lockedBasic.json?.error], [429, 'rate_limited']);
    check('Basic 429 Retry-After', lockedBasic.headers.get('retry-after') === '60', lockedBasic.headers.get('retry-after') ?? '');
    check('Basic 429 Cache-Control no-store', /no-store/.test(lockedBasic.headers.get('cache-control') ?? ''), lockedBasic.headers.get('cache-control') ?? '');
    clearKvRateLimits();

    const goodAuth = `Basic ${Buffer.from('gate.admin2:GatePass123').toString('base64')}`;
    const okApi = await req('GET', '/api/admin/stats', {
      cookie: adminCookie,
      headers: { Authorization: goodAuth },
    });
    eq('正确 Basic 凭据 /api/admin 200', okApi.status, 200);
    const okHtml = await req('GET', '/admin', { headers: { Authorization: goodAuth } });
    eq('正确 Basic 凭据 /admin 200', [okHtml.status, /text\/html/.test(okHtml.headers.get('content-type') ?? '')], [200, true]);
    const me = await req('GET', '/api/auth/me', { cookie: adminCookie });
    eq('/api/auth/me 不受 Basic 影响', me.status, 200);
    const appHtml = await req('GET', '/app/');
    eq('/app/ 不受 Basic 影响', appHtml.status, 200);

    const audits = dbAll(
      "SELECT * FROM audit_logs WHERE action = 'system_config.update' ORDER BY created_at ASC, id ASC",
    );
    check(
      'audit system_config.update',
      audits.length >= 3 && audits.every((a) => a.tenant_id === null && a.user_id === adminId),
    );
    check(
      'audit 只记字段名',
      audits.some((a) => a.detail.includes('username')) &&
        audits.some((a) => a.detail.includes('password')) &&
        audits.some((a) => a.detail.includes('enabled')),
    );
    check(
      'audit 不含密码/哈希',
      audits.every((a) => !String(a.detail).includes('GatePass123') && !String(a.detail).includes('pbkdf2')),
    );

    const disabled = await req('PATCH', '/api/admin/system-config', {
      cookie: adminCookie,
      headers: { Authorization: goodAuth },
      body: { enabled: false },
    });
    eq(
      '关闭开关',
      [disabled.status, disabled.json?.basic_auth?.enabled, disabled.json?.basic_auth?.enforced],
      [200, false, false],
    );
    const afterDisable = await req('GET', '/api/admin/stats', { cookie: adminCookie });
    eq('非生产关闭后不拦截', afterDisable.status, 200);

    dbRun("DELETE FROM platform_settings WHERE key LIKE 'basic_auth%'");
    const cleared = await req('GET', '/api/admin/system-config', { cookie: adminCookie });
    eq(
      '清理后恢复未配置',
      [cleared.json?.basic_auth?.username, cleared.json?.basic_auth?.has_password, cleared.json?.basic_auth?.enforced],
      ['', false, false],
    );
  }

  // ---------------------------------------------------------------- SPA shell
  section('SPA shell（/admin、/signup）');
  {
    const adminHtml = await req('GET', '/admin');
    eq('/admin 200 html', [adminHtml.status, /text\/html/.test(adminHtml.headers.get('content-type') ?? '')], [200, true]);
    check('/admin 含后台挂载点', adminHtml.text.includes('id="root"'));
    const adminDeep = await req('GET', '/admin/tenants');
    eq('/admin/tenants SPA 回退', [adminDeep.status, adminDeep.text === adminHtml.text], [200, true]);
    const signupHtml = await req('GET', '/signup');
    eq('/signup 200 html', [signupHtml.status, /text\/html/.test(signupHtml.headers.get('content-type') ?? '')], [200, true]);
    check('/signup 含后台挂载点', signupHtml.text.includes('id="root"'));
    const appHtml = await req('GET', '/app/');
    eq('/app/ 仍返回同一 shell', [appHtml.status, appHtml.text === adminHtml.text], [200, true]);
  }
}

try {
  await main();
} catch (err) {
  failures.push(`未捕获异常: ${err?.stack || err}`);
  console.error('\n未捕获异常:', err);
} finally {
  cleanup();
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
