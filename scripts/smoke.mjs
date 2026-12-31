#!/usr/bin/env node
// 本地 smoke 测试：需要先启动 `npm run dev:api`（127.0.0.1:8787），并已执行本地迁移。
// 脚本会通过 node:sqlite 直接重置本地 D1 的演示数据（migrations/seed.sql），结束时再恢复一次。

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8787';
const RUN_ID = Date.now().toString(36).toUpperCase().slice(-6);
const PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG = Buffer.from(PNG_B64, 'base64');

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
  const res = await fetch(BASE + path, { method, headers, body, redirect: 'manual' });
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


async function login(email, password, headers = {}) {
  const res = await req('POST', '/api/auth/login', { body: { email, password }, headers });
  return { ...res, cookie: getCookie(res) };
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
      return db;
    } catch {
      // try next file
    }
  }
  return null;
}

const db = findLocalDb();
if (!db) {
  console.error('找不到本地 D1 数据库。请先运行 npm run db:migrate:local && npm run db:seed:local');
  process.exit(1);
}
const seedSql = readFileSync(join(root, 'migrations/seed.sql'), 'utf8');

function resetSeed() {
  db.exec(seedSql);
}

function dbGet(sql, ...params) {
  return db.prepare(sql).get(...params);
}

function dbRun(sql, ...params) {
  db.prepare(sql).run(...params);
}

function clearKvKeys(likePattern) {
  // 限流/失败计数已迁至 D1 rate_limits（原子自增），同步清理
  try {
    db.prepare('DELETE FROM rate_limits WHERE key LIKE ?').run(likePattern);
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
      kv.prepare('DELETE FROM _mf_entries WHERE key LIKE ?').run(likePattern);
      kv.close();
    } catch {
      // ignore
    }
  }
}

function clearKvRateLimits() {
  clearKvKeys('rl:%');
}

function clearCacheEntries() {
  const dir = join(root, '.wrangler/state/v3/cache/miniflare-CacheObject');
  let files = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  } catch {
    return;
  }
  for (const f of files) {
    try {
      const cacheDb = new DatabaseSync(join(dir, f));
      cacheDb.prepare('DELETE FROM _mf_entries').run();
      cacheDb.close();
    } catch {
      // ignore
    }
  }
}

function mediaPath(url) {
  const s = String(url ?? '');
  if (s.startsWith('https://pimg.welotg.com/')) return `/media/${s.slice('https://pimg.welotg.com/'.length)}`;
  return s;
}

async function uploadMedia(staffId, blob, filename, cookie, extra = {}) {
  const form = new FormData();
  form.append('file', blob, filename);
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  return req('POST', `/api/app/staff/${staffId}/media`, { raw: form, cookie });
}

let lastStatusAt = 0;
async function getStatus() {
  lastStatusAt = Date.now();
  return req('GET', '/api/public/demo/status');
}

async function main() {
  // 确认服务可达
  try {
    const ping = await fetch(`${BASE}/api/public/demo/gate`);
    if (!ping.ok) throw new Error(`HTTP ${ping.status}`);
  } catch (err) {
    console.error(`无法连接 ${BASE}，请先启动 npm run dev:api（${err.message}）`);
    process.exit(1);
  }

  resetSeed();
  clearKvKeys('gate%');
  console.log(`smoke run ${RUN_ID} @ ${BASE}`);

  // ---------------------------------------------------------------- 相册访问密码门
  section('相册访问密码门');
  {
    const locked = await req('GET', '/api/public/demo');
    eq('未解锁 GET shop 401 locked', [locked.status, locked.json?.error], [401, 'locked']);
    const lockedStaff = await req('GET', '/api/public/demo/staff');
    eq('未解锁 GET staff 401 locked', [lockedStaff.status, lockedStaff.json?.error], [401, 'locked']);
    const lockedStatus = await req('GET', '/api/public/demo/status');
    eq('未解锁 GET status 401 locked', [lockedStatus.status, lockedStatus.json?.error], [401, 'locked']);
    const gate = await req('GET', '/api/public/demo/gate');
    eq('gate 信息', [gate.status, gate.json?.name, gate.json?.locked], [200, '康乐养生馆', true]);
    const wrong = await req('POST', '/api/public/demo/unlock', { body: { password: '0000' } });
    eq('错误密码 403', [wrong.status, wrong.json?.ok, wrong.json?.error], [403, false, '密码错误']);
    const bad = await req('POST', '/api/public/demo/unlock', { body: { password: '12' } });
    eq('非 4 位密码 403', [bad.status, bad.json?.error], [403, '密码错误']);
    const ok = await unlockGate('demo');
    eq('正确密码 200', [ok.status, ok.json?.ok], [200, true]);
    check('unlock 设置 gate cookie', !!gateCookies.demo, JSON.stringify(gateCookies));
    const after = await req('GET', '/api/public/demo');
    eq('解锁后 GET shop 200', [after.status, after.json?.shop?.name], [200, '康乐养生馆']);
    const gate2 = await req('GET', '/api/public/demo/gate');
    eq('解锁后 gate locked=false', gate2.json?.locked, false);

    // 连续 3 次错误 → 锁定 10 分钟
    await req('POST', '/api/public/demo/unlock', { body: { password: '0001' } });
    await req('POST', '/api/public/demo/unlock', { body: { password: '0002' } });
    const third = await req('POST', '/api/public/demo/unlock', { body: { password: '0003' } });
    eq('第 3 次错误 → 锁定', [third.status, third.json?.locked, third.json?.retry_after], [403, true, 600]);
    const lockedTry = await req('POST', '/api/public/demo/unlock', { body: { password: '1234' } });
    eq('锁定期间正确密码也拒绝', [lockedTry.status, lockedTry.json?.locked], [403, true]);
    const gateLocked = await req('GET', '/api/public/demo/gate', { cookie: 'x=1' });
    check('gate 返回 lock_seconds', gateLocked.json?.lock_seconds > 0, String(gateLocked.json?.lock_seconds));
    clearKvKeys('gatelock:%');
    clearKvKeys('gatefail:%');
    const ok2 = await unlockGate('demo');
    eq('清除锁定后正确密码 200', [ok2.status, ok2.json?.ok], [200, true]);
  }

  // ---------------------------------------------------------------- 聚合相册 tgall
  section('聚合相册 tgall');
  {
    clearKvKeys('tgall%');
    const gate0 = await req('GET', '/api/public/tgall/gate');
    eq('tgall gate 默认锁定', [gate0.status, gate0.json?.locked, gate0.json?.lock_seconds], [200, true, 0]);
    const locked = await req('GET', '/api/public/tgall');
    eq('未解锁 GET tgall 401 locked', [locked.status, locked.json?.error], [401, 'locked']);

    const wrong = await req('POST', '/api/public/tgall/unlock', { body: { password: '0000' } });
    eq('tgall 错误密码 403', [wrong.status, wrong.json?.ok, wrong.json?.error], [403, false, '密码错误']);
    const bad = await req('POST', '/api/public/tgall/unlock', { body: { password: '12' } });
    eq('tgall 非 4 位密码 403', [bad.status, bad.json?.error], [403, '密码错误']);

    const unlock = await req('POST', '/api/public/tgall/unlock', { body: { password: '1234' } });
    eq('tgall 默认密码 1234 解锁 200', [unlock.status, unlock.json?.ok], [200, true]);
    const setCookies =
      typeof unlock.headers.getSetCookie === 'function'
        ? unlock.headers.getSetCookie()
        : [unlock.headers.get('set-cookie')].filter(Boolean);
    const tgallCookieHeader = setCookies.find((sc) => sc.startsWith('kl_tgall=')) ?? '';
    check(
      'tgall Set-Cookie kl_tgall（HttpOnly/SameSite=Lax/Max-Age=43200）',
      /kl_tgall=[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=43200/.test(tgallCookieHeader),
      tgallCookieHeader,
    );
    const tgallCookie = tgallCookieHeader.split(';')[0];
    check('tgall cookie 格式', /^kl_tgall=[a-f0-9]{32}$/.test(tgallCookie), tgallCookie);

    const gate1 = await req('GET', '/api/public/tgall/gate', { cookie: tgallCookie });
    eq('解锁后 tgall gate locked=false', [gate1.status, gate1.json?.locked], [200, false]);

    const list = await req('GET', '/api/public/tgall', { cookie: tgallCookie });
    eq('GET tgall 200', list.status, 200);
    const demoShop = (list.json?.shops ?? []).find((s) => s.slug === 'demo');
    check('tgall 含 demo 店', !!demoShop, JSON.stringify(list.json));
    eq(
      'demo 店字段',
      demoShop && {
        name: demoShop.name,
        area: demoShop.area,
        on_duty: demoShop.on_duty,
        album_url: demoShop.album_url,
        thumbnails: demoShop.thumbnails,
      },
      {
        name: '康乐养生馆',
        area: '武吉免登',
        on_duty: 9,
        album_url: 'https://demo.welotg.com',
        thumbnails: [],
      },
    );
    eq('tgall areas', list.json?.areas, ['武吉免登']);

    // 只列 listed=1 且 active/trial 的租户；排序 on_duty 降序
    const tgTenant = `tn_tg_${RUN_ID}`;
    const tgSlug = `tg${RUN_ID.toLowerCase()}`;
    dbRun(
      `INSERT INTO tenants (id, slug, name, plan, status, trial_ends_at, period_ends_at, custom_domain, route_status) VALUES (?, ?, '聚合烟测店', 'basic', 'trial', '2027-12-31T23:59:59.000Z', NULL, NULL, 'active')`,
      tgTenant,
      tgSlug,
    );
    dbRun(
      `INSERT INTO shop_settings (tenant_id, shop_name, theme, watermark, lang, area, listed, updated_at) VALUES (?, '聚合烟测店', 'dark', 0, 'zh,en', '茨厂街', 1, datetime('now'))`,
      tgTenant,
    );
    dbRun(
      `INSERT INTO staff (id, tenant_id, code, name, zone_id, bio, status, end_time, outcall, sort, active) VALUES (?, ?, 'T01', '烟测技师', NULL, NULL, 'free', NULL, 0, 0, 1)`,
      `st_tg_${RUN_ID}`,
      tgTenant,
    );
    const tgOffTenant = `tn_tgoff_${RUN_ID}`;
    dbRun(
      `INSERT INTO tenants (id, slug, name, plan, status, trial_ends_at, period_ends_at, custom_domain, route_status) VALUES (?, ?, '未曝光店', 'basic', 'active', NULL, '2027-12-31T23:59:59.000Z', NULL, 'active')`,
      tgOffTenant,
      `tgoff${RUN_ID.toLowerCase()}`,
    );
    dbRun(
      `INSERT INTO shop_settings (tenant_id, shop_name, theme, watermark, lang, area, listed, updated_at) VALUES (?, '未曝光店', 'dark', 0, 'zh,en', '未曝光区', 0, datetime('now'))`,
      tgOffTenant,
    );
    const tgSuspTenant = `tn_tgsusp_${RUN_ID}`;
    dbRun(
      `INSERT INTO tenants (id, slug, name, plan, status, trial_ends_at, period_ends_at, custom_domain, route_status) VALUES (?, ?, '停用店', 'basic', 'suspended', NULL, '2027-12-31T23:59:59.000Z', NULL, 'active')`,
      tgSuspTenant,
      `tgsusp${RUN_ID.toLowerCase()}`,
    );
    dbRun(
      `INSERT INTO shop_settings (tenant_id, shop_name, theme, watermark, lang, area, listed, updated_at) VALUES (?, '停用店', 'dark', 0, 'zh,en', '停用区', 1, datetime('now'))`,
      tgSuspTenant,
    );
    const list2 = await req('GET', '/api/public/tgall', { cookie: tgallCookie });
    eq(
      'tgall 只列 listed=1 且 active/trial，按 on_duty 降序',
      (list2.json?.shops ?? []).map((s) => s.slug),
      ['demo', tgSlug],
    );
    eq('tgall areas 去重且不含未曝光/停用', list2.json?.areas, ['武吉免登', '茨厂街']);
    const trialShop = (list2.json?.shops ?? []).find((s) => s.slug === tgSlug);
    eq('trial 店 on_duty=1', trialShop?.on_duty, 1);
    dbRun('DELETE FROM staff WHERE tenant_id = ?', tgTenant);
    dbRun('DELETE FROM shop_settings WHERE tenant_id IN (?, ?, ?)', tgTenant, tgOffTenant, tgSuspTenant);
    dbRun('DELETE FROM tenants WHERE id IN (?, ?, ?)', tgTenant, tgOffTenant, tgSuspTenant);

    // 连续 3 次错误 → 锁定 10 分钟
    const w1 = await req('POST', '/api/public/tgall/unlock', { body: { password: '0001' } });
    const w2 = await req('POST', '/api/public/tgall/unlock', { body: { password: '0002' } });
    const w3 = await req('POST', '/api/public/tgall/unlock', { body: { password: '0003' } });
    eq(
      'tgall 前两次错误 403',
      [w1.status, w1.json?.error, w2.status, w2.json?.error],
      [403, '密码错误', 403, '密码错误'],
    );
    eq('tgall 第 3 次错误 → 锁定 600s', [w3.status, w3.json?.locked, w3.json?.retry_after], [403, true, 600]);
    const lockedTry = await req('POST', '/api/public/tgall/unlock', { body: { password: '1234' } });
    eq('tgall 锁定期间正确密码也拒绝', [lockedTry.status, lockedTry.json?.locked], [403, true]);
    const gateLocked = await req('GET', '/api/public/tgall/gate', { cookie: 'x=1' });
    check('tgall gate 返回 lock_seconds', gateLocked.json?.lock_seconds > 0, String(gateLocked.json?.lock_seconds));
    clearKvKeys('tgatellock:%');
    clearKvKeys('tgallfail:%');
    const unlock2 = await req('POST', '/api/public/tgall/unlock', { body: { password: '1234' } });
    eq('tgall 清除锁定后正确密码 200', [unlock2.status, unlock2.json?.ok], [200, true]);
  }

  // ---------------------------------------------------------------- 公共接口
  section('公共接口');
  {
    const res = await req('GET', '/api/public/demo');
    check('GET /api/public/demo 200', res.status === 200, `status ${res.status}`);
    eq('shop.name', res.json?.shop?.name, '康乐养生馆');
    eq('shop.slug', res.json?.shop?.slug, 'demo');
    eq('shop.area', res.json?.shop?.area, '武吉免登');
    eq('shop.listed', res.json?.shop?.listed, 1);
    check('shop.whatsapp 60 开头', String(res.json?.shop?.whatsapp).startsWith('60'));
    eq('shop.wechat/qq', [res.json?.shop?.wechat, res.json?.shop?.qq], ['kanglekl', '123456789']);
    eq('shop.theme', res.json?.shop?.theme, 'dark');
    eq('shop.watermark', res.json?.shop?.watermark, 0);
    eq('shop.lang', res.json?.shop?.lang, 'zh,en');
    eq('zones', res.json?.zones?.map((z) => z.name), ['A区', 'S区', 'T区']);
    eq('zones staff_count', res.json?.zones?.map((z) => [z.name, z.staff_count]), [['A区', 3], ['S区', 4], ['T区', 3]]);
    eq('has_outcall', res.json?.has_outcall, true);
    eq('plan', res.json?.plan, { id: 'pro', languages: 'zh,en', photo_max: 5, video_max: 2 });
    eq('status', res.json?.status, 'active');
    eq('header nosniff', res.headers.get('x-content-type-options'), 'nosniff');
    check('header referrer-policy', !!res.headers.get('referrer-policy'));
    const csp = res.headers.get('content-security-policy') ?? '';
    check(
      'header CSP',
      csp.includes("default-src 'self'") &&
        csp.includes("script-src 'self'") &&
        csp.includes("style-src 'self' 'unsafe-inline'") &&
        csp.includes("img-src 'self' data: blob: https://pimg.welotg.com") &&
        csp.includes("frame-ancestors 'none'") &&
        csp.includes("object-src 'none'"),
      csp,
    );
    eq('header X-Frame-Options', res.headers.get('x-frame-options'), 'DENY');
    eq('header Permissions-Policy', res.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=(), payment=()');
    eq('http 响应不带 HSTS', res.headers.get('strict-transport-security'), null);

    const nf = await req('GET', '/api/public/no-such-shop');
    eq('不存在租户 404', [nf.status, nf.json?.error], [404, 'not_found']);

    const staff = await req('GET', '/api/public/demo/staff');
    check('GET staff 200', staff.status === 200);
    eq('staff total', staff.json?.total, 9);
    eq('staff page', [staff.json?.page, staff.json?.page_size, staff.json?.has_more], [1, 20, false]);
    eq('staff items length', staff.json?.items?.length, 9);
    check('off 技师不出现', !staff.json?.items?.some((s) => s.code === 'S04'));
    const statusCounts = {};
    for (const s of staff.json?.items ?? []) statusCounts[s.status] = (statusCounts[s.status] ?? 0) + 1;
    eq('状态分布', statusCounts, { free: 4, busy: 3, wait: 2 });
    check(
      'busy 有未来 end_time',
      (staff.json?.items ?? [])
        .filter((s) => s.status === 'busy')
        .every((s) => s.end_time && Date.parse(s.end_time) > Date.now()),
    );
    check(
      '非 busy end_time 为 null',
      (staff.json?.items ?? []).filter((s) => s.status !== 'busy').every((s) => s.end_time === null),
    );
    check('zone_name 存在', (staff.json?.items ?? []).every((s) => typeof s.zone_name === 'string'));
    check('media 数组存在', (staff.json?.items ?? []).every((s) => Array.isArray(s.media)));
    const sorts = (staff.json?.items ?? []).map((s) => s.sort);
    eq('按 sort 排序', sorts, [...sorts].sort((a, b) => a - b));

    const zoneA = await req('GET', '/api/public/demo/staff?zone=zn_a');
    eq('zone=zn_a', [zoneA.json?.total, zoneA.json?.items?.map((s) => s.code)], [3, ['A01', 'A02', 'A03']]);
    const outcall = await req('GET', '/api/public/demo/staff?outcall=1');
    eq('outcall=1', [outcall.json?.total, outcall.json?.items?.map((s) => s.code)], [3, ['S01', 'T01', 'T03']]);
    const combo = await req('GET', '/api/public/demo/staff?zone=zn_a&outcall=1');
    eq('zone+outcall 组合', [combo.json?.total, combo.json?.items?.length], [0, 0]);
    const page2 = await req('GET', '/api/public/demo/staff?page=2');
    eq('page=2', [page2.json?.page, page2.json?.items?.length, page2.json?.has_more], [2, 0, false]);

    const st1 = await getStatus();
    check('GET status 200', st1.status === 200);
    check('status Cache-Control max-age=12', /max-age=12/.test(st1.headers.get('cache-control') ?? ''));
    eq('status items length', st1.json?.items?.length, 9);
    check('status ts 为数字', typeof st1.json?.ts === 'number');
    const busyStatus = (st1.json?.items ?? []).find((i) => i.id === 'st_a02');
    check('status busy 含 end_time', busyStatus?.status === 'busy' && !!busyStatus?.end_time);
    const st2 = await getStatus();
    check('status 缓存命中（ts 相同）', st2.json?.ts === st1.json?.ts, `ts1=${st1.json?.ts} ts2=${st2.json?.ts}`);

    const rep = await req('POST', '/api/public/demo/report', {
      body: { reason: '虚假信息', detail: '测试详情', contact: '@smoke_tg', staff_id: 'st_a01' },
    });
    eq('report 200', [rep.status, rep.json?.ok], [200, true]);
    const lead = dbGet("SELECT * FROM leads WHERE contact = '@smoke_tg' ORDER BY created_at DESC, id DESC LIMIT 1");
    check(
      'report 写入 leads',
      !!lead &&
        lead.shop_name === '康乐养生馆' &&
        lead.message.includes('投诉对象：技师 st_a01') &&
        lead.message.includes('原因：虚假信息') &&
        lead.message.includes('详细情况：测试详情'),
      JSON.stringify(lead),
    );
    const rep2 = await req('POST', '/api/public/demo/report', {
      body: { reason: '其他', detail: '相册投诉', contact: '60123456789' },
    });
    eq('report 无 staff_id 200', [rep2.status, rep2.json?.ok], [200, true]);
    const lead2 = dbGet("SELECT * FROM leads WHERE contact = '60123456789' ORDER BY created_at DESC, id DESC LIMIT 1");
    check(
      'report album 写入 leads',
      !!lead2 && lead2.message.includes('投诉对象：相册') && lead2.message.includes('详细情况：相册投诉'),
      JSON.stringify(lead2),
    );
    const repNoDetail = await req('POST', '/api/public/demo/report', { body: { reason: '其他', contact: '@x' } });
    eq('report 缺 detail 400', [repNoDetail.status, repNoDetail.json?.error], [400, 'invalid_request']);
    const repNoContact = await req('POST', '/api/public/demo/report', { body: { reason: '其他', detail: 'x' } });
    eq('report 缺 contact 400', [repNoContact.status, repNoContact.json?.error], [400, 'invalid_request']);
    const repBad = await req('POST', '/api/public/demo/report', { body: {} });
    eq('report 缺 reason 400', [repBad.status, repBad.json?.error], [400, 'invalid_request']);

    const trk = await req('POST', '/api/public/demo/track', { body: { event: 'view', chan: 'S' } });
    eq('track 200', [trk.status, trk.json?.ok], [200, true]);
    const trkBad = await req('POST', '/api/public/demo/track', { body: {} });
    eq('track 缺 event 400', [trkBad.status, trkBad.json?.error], [400, 'invalid_request']);
    const trkBadEvent = await req('POST', '/api/public/demo/track', { body: { event: 'view<script>' } });
    eq('track 非法 event 400', [trkBadEvent.status, trkBadEvent.json?.error], [400, 'invalid_request']);
    const trkBadChan = await req('POST', '/api/public/demo/track', { body: { event: 'view', chan: 'S!' } });
    eq('track 非法 chan 400', [trkBadChan.status, trkBadChan.json?.error], [400, 'invalid_request']);
  }

  // ---------------------------------------------------------------- 租户停用 / 到期
  section('租户停用与到期宽限');
  {
    dbRun("UPDATE tenants SET status = 'suspended' WHERE id = 'tn_demo'");
    const p1 = await req('GET', '/api/public/demo');
    eq('suspended → shop 403', [p1.status, p1.json?.error], [403, 'suspended']);
    const p2 = await req('GET', '/api/public/demo/staff');
    eq('suspended → staff 403', [p2.status, p2.json?.error], [403, 'suspended']);
    const p3 = await req('GET', '/api/public/demo/status');
    eq('suspended → status 403', [p3.status, p3.json?.error], [403, 'suspended']);
    const p4 = await req('POST', '/api/public/demo/report', { body: { reason: 'x' } });
    eq('suspended → report 403', [p4.status, p4.json?.error], [403, 'suspended']);
    dbRun("UPDATE tenants SET status = 'active' WHERE id = 'tn_demo'");

    const fourDaysAgo = new Date(Date.now() - 4 * 86400_000).toISOString();
    const twoDaysAgo = new Date(Date.now() - 2 * 86400_000).toISOString();
    dbRun("UPDATE tenants SET status = 'active', period_ends_at = ? WHERE id = 'tn_demo'", fourDaysAgo);
    const e1 = await req('GET', '/api/public/demo');
    eq('到期超过 3 天宽限 → 403', [e1.status, e1.json?.error], [403, 'suspended']);
    dbRun("UPDATE tenants SET period_ends_at = ? WHERE id = 'tn_demo'", twoDaysAgo);
    const e2 = await req('GET', '/api/public/demo');
    eq('到期 2 天（宽限内）→ 200', e2.status, 200);
    dbRun("UPDATE tenants SET status = 'trial', trial_ends_at = ?, period_ends_at = NULL WHERE id = 'tn_demo'", fourDaysAgo);
    const e3 = await req('GET', '/api/public/demo');
    eq('trial 到期超过宽限 → 403', [e3.status, e3.json?.error], [403, 'suspended']);
    dbRun("UPDATE tenants SET status = 'active', trial_ends_at = NULL, period_ends_at = '2027-12-31T23:59:59.000Z' WHERE id = 'tn_demo'");
    const e4 = await req('GET', '/api/public/demo');
    eq('恢复 active → 200', e4.status, 200);
  }

  // ---------------------------------------------------------------- 认证
  section('认证');
  let ownerCookie = null;
  {
    const bad = await login('owner@demo.kl', 'wrong-password');
    eq('错密码 401', [bad.status, bad.json?.error], [401, 'invalid_credentials']);
    const unknown = await login('nobody@demo.kl', 'whatever');
    eq('不存在邮箱 401', [unknown.status, unknown.json?.error], [401, 'invalid_credentials']);
    const invalid = await req('POST', '/api/auth/login', { body: { email: 'not-an-email' } });
    eq('非法请求体 400', [invalid.status, invalid.json?.error], [400, 'invalid_request']);

    const ok = await login('owner@demo.kl', 'Demo@12345');
    ownerCookie = ok.cookie;
    check('owner 登录 200', ok.status === 200, `status ${ok.status}`);
    const setCookie = ok.headers.getSetCookie?.()[0] ?? ok.headers.get('set-cookie') ?? '';
    check('Set-Cookie 含 HttpOnly', /HttpOnly/i.test(setCookie));
    check('Set-Cookie 含 Path=/', /Path=\//i.test(setCookie));
    check('Set-Cookie 含 SameSite=Lax', /SameSite=Lax/i.test(setCookie));
    check('Set-Cookie 含 Max-Age=604800', /Max-Age=604800/i.test(setCookie));
    check('http 下不带 Secure', !/;\s*Secure/i.test(setCookie));
    eq('登录 user', [ok.json?.user?.email, ok.json?.user?.role, ok.json?.user?.tenant_id], ['owner@demo.kl', 'owner', 'tn_demo']);
    eq('登录 tenant', [ok.json?.tenant?.slug, ok.json?.tenant?.plan, ok.json?.tenant?.status, ok.json?.tenant?.period_ends_at], ['demo', 'pro', 'active', '2027-12-31T23:59:59.000Z']);
    eq('登录 plan', [ok.json?.plan?.id, ok.json?.plan?.staff_max, ok.json?.plan?.photo_max, ok.json?.plan?.video_max, ok.json?.plan?.zone_max], ['pro', 30, 5, 2, 5]);
    check('登录响应不含 password_hash', !ok.text.includes('password_hash') && !ok.text.includes('pbkdf2'));

    const me = await req('GET', '/api/auth/me', { cookie: ownerCookie });
    eq('GET /me 200', [me.status, me.json?.user?.email, me.json?.tenant?.id, me.json?.plan?.id], [200, 'owner@demo.kl', 'tn_demo', 'pro']);
    const meNo = await req('GET', '/api/auth/me');
    eq('无 cookie /me 401', [meNo.status, meNo.json?.error], [401, 'unauthorized']);
    const meBad = await req('GET', '/api/auth/me', { cookie: 'kl_session=bogus' });
    eq('伪造 cookie /me 401', [meBad.status, meBad.json?.error], [401, 'unauthorized']);

    const admin = await login('admin@klalbum.my', 'Admin@12345');
    check('platform 登录 200', admin.status === 200);
    eq('platform user', [admin.json?.user?.role, admin.json?.tenant, admin.json?.plan], ['platform', null, null]);
    const adminApp = await req('GET', '/api/app/staff', { cookie: admin.cookie });
    eq('platform 访问 /api/app 403', [adminApp.status, adminApp.json?.error], [403, 'forbidden']);
    const adminMe = await req('GET', '/api/auth/me', { cookie: admin.cookie });
    eq('platform /me', [adminMe.status, adminMe.json?.user?.role, adminMe.json?.tenant], [200, 'platform', null]);

    const rlEmail = `ratelimit-${RUN_ID}@demo.kl`;
    let lastRl = null;
    for (let i = 0; i < 5; i++) lastRl = await login(rlEmail, 'wrong');
    eq('限流前 5 次 401', lastRl.status, 401);
    const rl6 = await login(rlEmail, 'wrong');
    eq('第 6 次 429', [rl6.status, rl6.json?.error], [429, 'rate_limited']);

    clearKvKeys('rl:login-ip:%');
    let lastIpRl = null;
    for (let i = 0; i < 30; i++) {
      lastIpRl = await login(`iprl-${RUN_ID}-${i}@demo.kl`, 'wrong');
    }
    eq('每 IP 前 30 次 401', lastIpRl.status, 401);
    const ipRl31 = await login(`iprl-${RUN_ID}-31@demo.kl`, 'wrong');
    eq('每 IP 第 31 次 429', [ipRl31.status, ipRl31.json?.error], [429, 'rate_limited']);
    clearKvRateLimits();
  }

  // ---------------------------------------------------------------- 访问统计
  section('访问统计');
  {
    dbRun("DELETE FROM visits WHERE tenant_id = 'tn_demo'");
    dbRun("DELETE FROM visit_daily WHERE tenant_id = 'tn_demo'");
    clearKvKeys('rl:visit:%');
    clearCacheEntries();

    const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const shiftDay = (date, days) =>
      new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
    const ipA = '203.0.113.10';
    const ipB = '203.0.113.11';
    const ipC = '203.0.113.12';

    const loginRes = await login('owner@demo.kl', 'Demo@12345');
    const loginCookies =
      typeof loginRes.headers.getSetCookie === 'function'
        ? loginRes.headers.getSetCookie()
        : [loginRes.headers.get('set-cookie') ?? ''];
    check(
      '登录写 kl_staff=1 标记 cookie',
      loginCookies.some((sc) => /kl_staff=1/.test(sc)),
      JSON.stringify(loginCookies),
    );
    check(
      '本地 dev kl_staff 不带 Domain',
      loginCookies.filter((sc) => /kl_staff=1/.test(sc)).every((sc) => !/Domain=/i.test(sc)),
      JSON.stringify(loginCookies),
    );

    const v1 = await req('POST', '/api/public/demo/visit', {
      body: { event: 'home_view', chan: 'S', sid: 'sess-01' },
      headers: { 'CF-Connecting-IP': ipA },
    });
    eq('home_view 上报 200', [v1.status, v1.json?.ok], [200, true]);
    const row1 = dbGet(
      "SELECT * FROM visits WHERE tenant_id = 'tn_demo' AND event_type = 'home_view'",
    );
    check(
      'visits 字段（event_type/staff_id NULL/ip_hash SHA-256/chan/sid/hour_bucket MYT）',
      row1 &&
        row1.staff_id === null &&
        /^[0-9a-f]{64}$/.test(row1.ip_hash) &&
        row1.chan === 'S' &&
        row1.sid === 'sess-01' &&
        /^\d{4}-\d{2}-\d{2}-\d{2}$/.test(row1.hour_bucket) &&
        row1.hour_bucket.startsWith(today),
      JSON.stringify(row1),
    );
    check('ip_hash 不是明文 IP', row1 && !row1.ip_hash.includes(ipA));

    const v2 = await req('POST', '/api/public/demo/visit', {
      body: { event: 'home_view' },
      headers: { 'CF-Connecting-IP': ipA },
    });
    eq('同 IP 同小时 home_view 去重（仍 200）', [v2.status, v2.json?.ok], [200, true]);
    eq(
      '同 IP 同小时 home_view 只记 1 条',
      dbGet("SELECT COUNT(*) AS c FROM visits WHERE tenant_id = 'tn_demo' AND event_type = 'home_view'").c,
      1,
    );
    await req('POST', '/api/public/demo/visit', {
      body: { event: 'home_view' },
      headers: { 'CF-Connecting-IP': ipB },
    });
    eq(
      '不同 IP home_view 累加',
      dbGet("SELECT COUNT(*) AS c FROM visits WHERE tenant_id = 'tn_demo' AND event_type = 'home_view'").c,
      2,
    );

    const d1 = await req('POST', '/api/public/demo/visit', {
      body: { event: 'detail_view', staff_id: 'st_a01' },
      headers: { 'CF-Connecting-IP': ipA },
    });
    eq('detail_view 上报 200', [d1.status, d1.json?.ok], [200, true]);
    await req('POST', '/api/public/demo/visit', {
      body: { event: 'detail_view', staff_id: 'st_a01' },
      headers: { 'CF-Connecting-IP': ipA },
    });
    eq(
      '同 IP 同小时同技师 detail_view 去重',
      dbGet(
        "SELECT COUNT(*) AS c FROM visits WHERE tenant_id = 'tn_demo' AND event_type = 'detail_view' AND staff_id = 'st_a01'",
      ).c,
      1,
    );
    await req('POST', '/api/public/demo/visit', {
      body: { event: 'detail_view', staff_id: 'st_a02' },
      headers: { 'CF-Connecting-IP': ipA },
    });
    await req('POST', '/api/public/demo/visit', {
      body: { event: 'detail_view', staff_id: 'st_a01' },
      headers: { 'CF-Connecting-IP': ipB },
    });
    eq(
      'detail_view 不同技师/不同 IP 累加',
      dbGet("SELECT COUNT(*) AS c FROM visits WHERE tenant_id = 'tn_demo' AND event_type = 'detail_view'").c,
      3,
    );

    const badEvent = await req('POST', '/api/public/demo/visit', {
      body: { event: 'wa_click' },
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq('非法事件 400', [badEvent.status, badEvent.json?.error], [400, 'invalid_request']);
    const badChan = await req('POST', '/api/public/demo/visit', {
      body: { event: 'home_view', chan: 'bad chan!' },
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq('非法 chan 400', [badChan.status, badChan.json?.error], [400, 'invalid_request']);
    const badSid = await req('POST', '/api/public/demo/visit', {
      body: { event: 'home_view', sid: 'x'.repeat(65) },
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq('超长 sid 400', [badSid.status, badSid.json?.error], [400, 'invalid_request']);
    const noStaff = await req('POST', '/api/public/demo/visit', {
      body: { event: 'detail_view' },
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq(
      'detail_view 缺 staff_id 400',
      [noStaff.status, noStaff.json?.error, noStaff.json?.issues?.[0]?.path],
      [400, 'invalid_request', 'staff_id'],
    );
    const badStaff = await req('POST', '/api/public/demo/visit', {
      body: { event: 'detail_view', staff_id: 'st_nope' },
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq('detail_view 未知技师 400', [badStaff.status, badStaff.json?.error], [400, 'invalid_request']);

    const otherTenant = `tn_other_${RUN_ID}`;
    const otherStaff = `st_other_${RUN_ID}`;
    dbRun(
      "INSERT OR REPLACE INTO tenants (id, slug, name, plan, status) VALUES (?, ?, '跨租户测试', 'pro', 'active')",
      otherTenant,
      `other${RUN_ID.toLowerCase()}`,
    );
    dbRun(
      "INSERT OR REPLACE INTO staff (id, tenant_id, code, name, active) VALUES (?, ?, 'X01', '别家技师', 1)",
      otherStaff,
      otherTenant,
    );
    const crossTenant = await req('POST', '/api/public/demo/visit', {
      body: { event: 'detail_view', staff_id: otherStaff },
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq('跨租户 staff_id 400', [crossTenant.status, crossTenant.json?.error], [400, 'invalid_request']);
    dbRun('DELETE FROM staff WHERE id = ?', otherStaff);
    dbRun('DELETE FROM tenants WHERE id = ?', otherTenant);

    const inactiveStaff = `st_inactive_${RUN_ID}`;
    dbRun(
      "INSERT OR REPLACE INTO staff (id, tenant_id, code, name, active) VALUES (?, 'tn_demo', ?, '下架技师', 0)",
      inactiveStaff,
      `Z${RUN_ID}`,
    );
    const inactiveRes = await req('POST', '/api/public/demo/visit', {
      body: { event: 'detail_view', staff_id: inactiveStaff },
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq('inactive 技师 400', [inactiveRes.status, inactiveRes.json?.error], [400, 'invalid_request']);
    dbRun('DELETE FROM staff WHERE id = ?', inactiveStaff);

    const beforeMerchant = dbGet("SELECT COUNT(*) AS c FROM visits WHERE tenant_id = 'tn_demo'").c;
    const merchantCookie = await req('POST', '/api/public/demo/visit', {
      body: { event: 'home_view' },
      cookie: 'kl_staff=1',
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq(
      'kl_staff cookie 排除（skipped）',
      [merchantCookie.status, merchantCookie.json?.ok, merchantCookie.json?.skipped],
      [200, true, true],
    );
    const merchantSession = await req('POST', '/api/public/demo/visit', {
      body: { event: 'home_view' },
      cookie: ownerCookie,
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq(
      '商家 session cookie 排除（skipped）',
      [merchantSession.status, merchantSession.json?.ok, merchantSession.json?.skipped],
      [200, true, true],
    );
    eq(
      '商家 cookie 不写入 visits',
      dbGet("SELECT COUNT(*) AS c FROM visits WHERE tenant_id = 'tn_demo'").c,
      beforeMerchant,
    );

    dbRun("UPDATE tenants SET status = 'suspended' WHERE id = 'tn_demo'");
    const suspendedRes = await req('POST', '/api/public/demo/visit', {
      body: { event: 'home_view' },
      headers: { 'CF-Connecting-IP': ipC },
    });
    eq('停用租户不记录（403 suspended）', [suspendedRes.status, suspendedRes.json?.error], [403, 'suspended']);
    eq(
      '停用租户 visits 不增加',
      dbGet("SELECT COUNT(*) AS c FROM visits WHERE tenant_id = 'tn_demo'").c,
      beforeMerchant,
    );
    dbRun("UPDATE tenants SET status = 'active' WHERE id = 'tn_demo'");

    const noAuth = await req('GET', '/api/app/visits');
    eq('未登录 /api/app/visits 401', [noAuth.status, noAuth.json?.error], [401, 'unauthorized']);
    const visitsRes = await req('GET', '/api/app/visits', { cookie: ownerCookie });
    eq('/api/app/visits 200', visitsRes.status, 200);
    eq(
      '今日访问/今日详情/今日 UV',
      [
        visitsRes.json?.today?.date,
        visitsRes.json?.today?.home_view,
        visitsRes.json?.today?.detail_view,
        visitsRes.json?.today?.uv,
      ],
      [today, 2, 3, 2],
    );
    eq(
      '累计访问（首页 + 详情合计）',
      [
        visitsRes.json?.total?.home_view,
        visitsRes.json?.total?.detail_view,
        visitsRes.json?.total?.all,
      ],
      [2, 3, 5],
    );
    eq(
      '趋势 15 天且最后一天为今日',
      [
        visitsRes.json?.trend?.length,
        visitsRes.json?.trend?.[14]?.date,
        visitsRes.json?.trend?.[14]?.home_view,
        visitsRes.json?.trend?.[14]?.detail_view,
      ],
      [15, today, 2, 3],
    );
    eq(
      '技师 Top10 排序与字段',
      [
        visitsRes.json?.top_staff?.length,
        visitsRes.json?.top_staff?.[0]?.staff_id,
        visitsRes.json?.top_staff?.[0]?.code,
        visitsRes.json?.top_staff?.[0]?.name,
        visitsRes.json?.top_staff?.[0]?.views,
        visitsRes.json?.top_staff?.[1]?.staff_id,
        visitsRes.json?.top_staff?.[1]?.views,
      ],
      [2, 'st_a01', 'A01', '林小雨', 2, 'st_a02', 1],
    );

    const yesterday = shiftDay(today, -1);
    const day3 = shiftDay(today, -3);
    const day20 = shiftDay(today, -20);
    dbRun(
      "INSERT OR REPLACE INTO visit_daily (tenant_id, date, home_pv, detail_pv, uv) VALUES ('tn_demo', ?, 10, 7, 6)",
      yesterday,
    );
    dbRun(
      "INSERT OR REPLACE INTO visit_daily (tenant_id, date, home_pv, detail_pv, uv) VALUES ('tn_demo', ?, 100, 50, 40)",
      day20,
    );
    for (let i = 0; i < 2; i++) {
      dbRun(
        "INSERT INTO visits (id, tenant_id, event_type, staff_id, ip_hash, hour_bucket) VALUES (?, 'tn_demo', 'detail_view', 'st_s01', ?, ?)",
        `v_test_s01_3_${i}`,
        `hash_s01_3_${i}`,
        `${day3}-0${i}`,
      );
    }
    for (let i = 0; i < 5; i++) {
      dbRun(
        "INSERT INTO visits (id, tenant_id, event_type, staff_id, ip_hash, hour_bucket) VALUES (?, 'tn_demo', 'detail_view', 'st_s01', ?, ?)",
        `v_test_s01_20_${i}`,
        `hash_s01_20_${i}`,
        `${day20}-0${i}`,
      );
    }
    clearCacheEntries();
    const visitsHist = await req('GET', '/api/app/visits', { cookie: ownerCookie });
    eq(
      '历史聚合合并累计（含 20 天前 visit_daily）',
      [
        visitsHist.json?.total?.home_view,
        visitsHist.json?.total?.detail_view,
        visitsHist.json?.total?.all,
      ],
      [112, 60, 172],
    );
    eq(
      '历史聚合合并趋势（昨日）',
      [
        visitsHist.json?.trend?.[13]?.date,
        visitsHist.json?.trend?.[13]?.home_view,
        visitsHist.json?.trend?.[13]?.detail_view,
        visitsHist.json?.trend?.[13]?.uv,
      ],
      [yesterday, 10, 7, 6],
    );
    eq(
      '趋势最早一天为 14 天前且 20 天前不进入趋势',
      [visitsHist.json?.trend?.[0]?.date, visitsHist.json?.trend?.[0]?.home_view],
      [shiftDay(today, -14), 0],
    );
    eq(
      '技师 Top10 仅统计近 15 天（st_s01=2，不含 20 天前 5 条）',
      [
        visitsHist.json?.top_staff?.length,
        visitsHist.json?.top_staff?.[0]?.staff_id,
        visitsHist.json?.top_staff?.[0]?.views,
        visitsHist.json?.top_staff?.[1]?.staff_id,
        visitsHist.json?.top_staff?.[1]?.views,
        visitsHist.json?.top_staff?.[2]?.staff_id,
        visitsHist.json?.top_staff?.[2]?.views,
      ],
      [3, 'st_a01', 2, 'st_s01', 2, 'st_a02', 1],
    );

    dbRun(
      "UPDATE visit_daily SET home_pv = 20 WHERE tenant_id = 'tn_demo' AND date = ?",
      yesterday,
    );
    const cachedRes = await req('GET', '/api/app/visits', { cookie: ownerCookie });
    eq(
      '1 小时缓存生效（修改 visit_daily 后仍返回缓存值）',
      [cachedRes.json?.total?.home_view, cachedRes.json?.trend?.[13]?.home_view],
      [112, 10],
    );
    clearCacheEntries();
    const freshRes = await req('GET', '/api/app/visits', { cookie: ownerCookie });
    eq(
      '缓存失效后重算（读取最新 visit_daily）',
      [freshRes.json?.total?.home_view, freshRes.json?.trend?.[13]?.home_view],
      [122, 20],
    );

    dbRun("DELETE FROM visits WHERE tenant_id = 'tn_demo'");
    dbRun("DELETE FROM visit_daily WHERE tenant_id = 'tn_demo'");
    clearCacheEntries();
    clearKvKeys('rl:visit:%');
  }

  // ---------------------------------------------------------------- 技师管理
  section('技师管理');
  let testStaffId = null;
  {
    const list = await req('GET', '/api/app/staff', { cookie: ownerCookie });
    check('GET /api/app/staff 200', list.status === 200);
    eq('app staff total', list.json?.total, 10);
    check('包含 off 技师 S04', list.json?.items?.some((s) => s.code === 'S04' && s.status === 'off'));
    eq('quota', list.json?.quota, { staff_max: 30, staff_count: 10, photo_max: 5, video_max: 2, zone_max: 5, zone_count: 3 });
    check('app staff 含 active/created_at/media', list.json?.items?.every((s) => typeof s.active === 'number' && typeof s.created_at === 'string' && Array.isArray(s.media)));

    // 配额：临时把 staff_max 调成 10，新增应 403
    dbRun("UPDATE plans SET staff_max = 10 WHERE id = 'pro'");
    const over = await req('POST', '/api/app/staff', { cookie: ownerCookie, body: { code: `Q${RUN_ID}` } });
    eq('staff 超配额 403', [over.status, over.json?.error, over.json?.resource], [403, 'quota_exceeded', 'staff']);
    dbRun("UPDATE plans SET staff_max = 30 WHERE id = 'pro'");

    const code = `Z${RUN_ID}`;
    const created = await req('POST', '/api/app/staff', {
      cookie: ownerCookie,
      body: { code, name: '测试技师', zone_id: 'zn_a', bio: 'smoke 测试简介', outcall: 1 },
    });
    testStaffId = created.json?.staff?.id;
    check('新增技师 201', created.status === 201, `status ${created.status}`);
    check('新技师 id 前缀 st_', String(testStaffId).startsWith('st_'));
    eq('新技师字段', [created.json?.staff?.code, created.json?.staff?.name, created.json?.staff?.zone_name, created.json?.staff?.status, created.json?.staff?.end_time, created.json?.staff?.outcall, created.json?.staff?.active], [code, '测试技师', 'A区', 'free', null, 1, 1]);
    eq('新技师默认 sort 追加', created.json?.staff?.sort, 10);

    const dup = await req('POST', '/api/app/staff', { cookie: ownerCookie, body: { code } });
    eq('重复 code 409', [dup.status, dup.json?.error], [409, 'code_exists']);
    const badZone = await req('POST', '/api/app/staff', { cookie: ownerCookie, body: { code: `Y${RUN_ID}`, zone_id: 'zn_nope' } });
    eq('非法 zone 400', [badZone.status, badZone.json?.error], [400, 'invalid_zone']);

    const patched = await req('PATCH', `/api/app/staff/${testStaffId}`, {
      cookie: ownerCookie,
      body: { name: '测试技师改', bio: '更新简介', sort: 99, outcall: 0 },
    });
    eq('PATCH 技师 200', [patched.status, patched.json?.staff?.name, patched.json?.staff?.bio, patched.json?.staff?.sort, patched.json?.staff?.outcall], [200, '测试技师改', '更新简介', 99, 0]);
    const dupCode = await req('PATCH', `/api/app/staff/${testStaffId}`, { cookie: ownerCookie, body: { code: 'A01' } });
    eq('PATCH 重复 code 409', [dupCode.status, dupCode.json?.error], [409, 'code_exists']);

    // 状态切换
    const t0 = Date.now();
    const busy = await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'busy', minutes: 30 } });
    const end1 = Date.parse(busy.json?.staff?.end_time ?? '');
    eq('busy 状态', [busy.status, busy.json?.staff?.status], [200, 'busy']);
    check('busy end_time ≈ now+30min', Math.abs(end1 - (t0 + 30 * 60_000)) < 5000, `diff=${end1 - (t0 + 30 * 60_000)}ms`);

    // 等状态缓存过期后检查 /status
    const waitMs = Math.max(0, 13000 - (Date.now() - lastStatusAt));
    if (waitMs > 0) {
      console.log(`  ... 等待状态缓存过期 ${Math.ceil(waitMs / 1000)}s`);
      await sleep(waitMs);
    }
    const st = await getStatus();
    const stItem = (st.json?.items ?? []).find((i) => i.id === testStaffId);
    eq('status 接口返回 busy', stItem?.status, 'busy');
    eq('status 接口 end_time 一致', stItem?.end_time, busy.json?.staff?.end_time);

    const add = await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'busy', add_minutes: 15 } });
    const end2 = Date.parse(add.json?.staff?.end_time ?? '');
    check('add_minutes 在现有 end_time 上加 15 分钟', Math.abs(end2 - (end1 + 15 * 60_000)) < 3000, `diff=${end2 - (end1 + 15 * 60_000)}ms`);

    const noMinutes = await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'busy' } });
    eq('busy 缺 minutes 400', [noMinutes.status, noMinutes.json?.error], [400, 'invalid_request']);
    const badStatus = await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'lunch' } });
    eq('非法状态 400', [badStatus.status, badStatus.json?.error], [400, 'invalid_request']);

    const free = await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'free' } });
    eq('free 清空 end_time', [free.status, free.json?.staff?.status, free.json?.staff?.end_time], [200, 'free', null]);
    const wait = await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'wait' } });
    eq('wait 状态', [wait.status, wait.json?.staff?.status, wait.json?.staff?.end_time], [200, 'wait', null]);
    const off = await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'off' } });
    eq('off 状态', [off.status, off.json?.staff?.status], [200, 'off']);
    const pubOff = await req('GET', '/api/public/demo/staff');
    check('off 后公开列表不含该技师', !(pubOff.json?.items ?? []).some((s) => s.id === testStaffId));
    await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'free' } });

    // 到点回 free：直接改 end_time 为过去（ISO 与 SQLite 两种格式）
    dbRun("UPDATE staff SET status = 'busy', end_time = ? WHERE id = ?", new Date(Date.now() - 60_000).toISOString(), testStaffId);
    const expired = await req('GET', '/api/app/staff', { cookie: ownerCookie });
    const expItem = (expired.json?.items ?? []).find((s) => s.id === testStaffId);
    eq('end_time 已到 → 读时 free', [expItem?.status, expItem?.end_time], ['free', null]);
    dbRun("UPDATE staff SET status = 'busy', end_time = datetime('now', '-1 minute') WHERE id = ?", testStaffId);
    const expiredSqlite = await req('GET', '/api/public/demo/staff');
    const expPub = (expiredSqlite.json?.items ?? []).find((s) => s.id === testStaffId);
    eq('SQLite 时间格式也能判过期', [expPub?.status, expPub?.end_time], ['free', null]);
    dbRun("UPDATE staff SET status = 'busy', end_time = datetime('now', '+10 minutes') WHERE id = ?", testStaffId);
    const futureSqlite = await req('GET', '/api/public/demo/staff');
    const futPub = (futureSqlite.json?.items ?? []).find((s) => s.id === testStaffId);
    check('SQLite 时间格式未来 → busy', futPub?.status === 'busy' && !!futPub?.end_time);

    // reset-free
    await req('POST', `/api/app/staff/${testStaffId}/status`, { cookie: ownerCookie, body: { status: 'busy', minutes: 30 } });
    const reset = await req('POST', '/api/app/staff/reset-free', { cookie: ownerCookie });
    check('reset-free 200', reset.status === 200 && reset.json?.ok === true);
    check('reset-free updated >= 2', (reset.json?.updated ?? 0) >= 2, `updated=${reset.json?.updated}`);
    const afterReset = await req('GET', '/api/app/staff', { cookie: ownerCookie });
    check(
      'reset-free 后无 busy/wait',
      (afterReset.json?.items ?? []).filter((s) => s.active === 1).every((s) => s.status === 'free' || s.status === 'off'),
    );

    // 软删除
    const del = await req('DELETE', `/api/app/staff/${testStaffId}`, { cookie: ownerCookie });
    eq('软删除 200', [del.status, del.json?.ok], [200, true]);
    const afterDel = await req('GET', '/api/app/staff', { cookie: ownerCookie });
    const delItem = (afterDel.json?.items ?? []).find((s) => s.id === testStaffId);
    eq('软删除后 active=0', delItem?.active, 0);
    const pubAfterDel = await req('GET', '/api/public/demo/staff');
    check('软删除后公开列表不含', !(pubAfterDel.json?.items ?? []).some((s) => s.id === testStaffId));
    const delNope = await req('DELETE', '/api/app/staff/st_nope', { cookie: ownerCookie });
    eq('删除不存在技师 404', [delNope.status, delNope.json?.error], [404, 'not_found']);
  }

  // ---------------------------------------------------------------- 分区
  section('分区管理');
  {
    const zones = await req('GET', '/api/app/zones', { cookie: ownerCookie });
    check('GET zones 200', zones.status === 200);
    eq('zones 数量与 staff_count', zones.json?.items?.map((z) => [z.name, z.staff_count]), [['A区', 3], ['S区', 4], ['T区', 3]]);
    eq('zones quota', zones.json?.quota, { zone_max: 5, zone_count: 3 });

    const created = await req('POST', '/api/app/zones', { cookie: ownerCookie, body: { name: `测试区${RUN_ID}` } });
    const zoneId = created.json?.zone?.id;
    check('新增分区 201', created.status === 201 && String(zoneId).startsWith('zn_'));
    eq('新分区 sort 追加', created.json?.zone?.sort, 3);
    const patched = await req('PATCH', `/api/app/zones/${zoneId}`, { cookie: ownerCookie, body: { name: `测试区改${RUN_ID}`, sort: 5 } });
    eq('PATCH 分区', [patched.status, patched.json?.zone?.name, patched.json?.zone?.sort], [200, `测试区改${RUN_ID}`, 5]);
    const del = await req('DELETE', `/api/app/zones/${zoneId}`, { cookie: ownerCookie });
    eq('DELETE 分区', [del.status, del.json?.ok], [200, true]);

    // 删除分区时技师 zone_id 置 NULL
    const z2 = await req('POST', '/api/app/zones', { cookie: ownerCookie, body: { name: `测试区删${RUN_ID}` } });
    const z2Id = z2.json?.zone?.id;
    const s2 = await req('POST', '/api/app/staff', { cookie: ownerCookie, body: { code: `W${RUN_ID}`, name: '分区测试', zone_id: z2Id } });
    const s2Id = s2.json?.staff?.id;
    eq('技师挂到新分区', s2.json?.staff?.zone_name, `测试区删${RUN_ID}`);
    await req('DELETE', `/api/app/zones/${z2Id}`, { cookie: ownerCookie });
    const listAfter = await req('GET', '/api/app/staff', { cookie: ownerCookie });
    const s2After = (listAfter.json?.items ?? []).find((s) => s.id === s2Id);
    eq('删除分区后技师 zone_id 为 null', [s2After?.zone_id, s2After?.zone_name], [null, null]);
    await req('DELETE', `/api/app/staff/${s2Id}`, { cookie: ownerCookie });

    // 分区配额：补到 5 个，第 6 个 403
    const createdIds = [];
    for (let i = 0; i < 2; i++) {
      const z = await req('POST', '/api/app/zones', { cookie: ownerCookie, body: { name: `配额区${RUN_ID}-${i}` } });
      if (z.status === 201) createdIds.push(z.json.zone.id);
    }
    eq('补到 5 个分区', createdIds.length, 2);
    const over = await req('POST', '/api/app/zones', { cookie: ownerCookie, body: { name: `超配额${RUN_ID}` } });
    eq('分区超配额 403', [over.status, over.json?.error, over.json?.resource], [403, 'quota_exceeded', 'zone']);
    for (const id of createdIds) await req('DELETE', `/api/app/zones/${id}`, { cookie: ownerCookie });
    const back = await req('GET', '/api/app/zones', { cookie: ownerCookie });
    eq('清理后分区回到 3', back.json?.quota?.zone_count, 3);
  }

  // ---------------------------------------------------------------- 店铺信息
  section('店铺信息');
  {
    const shop = await req('GET', '/api/app/shop', { cookie: ownerCookie });
    eq('GET shop', [shop.status, shop.json?.shop?.shop_name, shop.json?.tenant?.id], [200, '康乐养生馆', 'tn_demo']);
    const domainNoAuth = await req('GET', '/api/app/domain');
    eq('GET /api/app/domain 未登录 401', [domainNoAuth.status, domainNoAuth.json?.error], [401, 'unauthorized']);
    const domainGet = await req('GET', '/api/app/domain', { cookie: ownerCookie });
    eq(
      'GET /api/app/domain 非旗舰版 allowed=false',
      [domainGet.status, domainGet.json?.allowed, domainGet.json?.custom_domain, domainGet.json?.custom_hostname_status, domainGet.json?.cname_target],
      [200, false, null, null, 'p.welotg.com'],
    );
    const domainPost = await req('POST', '/api/app/domain', { cookie: ownerCookie, body: { custom_domain: 'album.example.com' } });
    eq('POST /api/app/domain 非旗舰版 403 plan_not_allowed', [domainPost.status, domainPost.json?.error], [403, 'plan_not_allowed']);
    const domainDel = await req('DELETE', '/api/app/domain', { cookie: ownerCookie });
    eq('DELETE /api/app/domain 非旗舰版 403 plan_not_allowed', [domainDel.status, domainDel.json?.error], [403, 'plan_not_allowed']);
    const patched = await req('PATCH', '/api/app/shop', {
      cookie: ownerCookie,
      body: { hours: '11:00 - 03:00', watermark: 1, theme: 'light', address: '测试地址 123' },
    });
    eq('PATCH shop', [patched.status, patched.json?.shop?.hours, patched.json?.shop?.watermark, patched.json?.shop?.theme, patched.json?.shop?.address], [200, '11:00 - 03:00', 1, 'light', '测试地址 123']);
    check('shop updated_at 已更新', !!patched.json?.shop?.updated_at);
    const pub = await req('GET', '/api/public/demo');
    eq('公开接口反映修改', [pub.json?.shop?.hours, pub.json?.shop?.watermark, pub.json?.shop?.theme, pub.json?.shop?.address], ['11:00 - 03:00', 1, 'light', '测试地址 123']);
    const bad = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { whatsapp: '12345' } });
    eq('非法 whatsapp 400', [bad.status, bad.json?.error], [400, 'invalid_request']);
    const badZero = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { whatsapp: '0123456789' } });
    eq('0 开头 whatsapp 400', [badZero.status, badZero.json?.error], [400, 'invalid_request']);
    const badMap = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { map_url: 'javascript:alert(1)' } });
    eq('map_url javascript 400', [badMap.status, badMap.json?.error], [400, 'invalid_request']);
    const okMap = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { map_url: 'https://maps.example.com/place' } });
    eq('map_url https 200', [okMap.status, okMap.json?.shop?.map_url], [200, 'https://maps.example.com/place']);
    const clearMap = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { map_url: null } });
    eq('map_url 清空 200', [clearMap.status, clearMap.json?.shop?.map_url], [200, null]);
    const intlWa = await req('PATCH', '/api/app/shop', {
      cookie: ownerCookie,
      body: { whatsapp: '+86 138 0013 8000' },
    });
    eq('国际号码 whatsapp 归一化', [intlWa.status, intlWa.json?.shop?.whatsapp], [200, '8613800138000']);
    const restoreWa = await req('PATCH', '/api/app/shop', {
      cookie: ownerCookie,
      body: { whatsapp: '60123456789' },
    });
    eq('恢复 whatsapp', [restoreWa.status, restoreWa.json?.shop?.whatsapp], [200, '60123456789']);
    const looseWechat = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { wechat: '1abcde 微信' } });
    eq('任意格式 wechat 200', [looseWechat.status, looseWechat.json?.shop?.wechat], [200, '1abcde 微信']);
    const phoneWechat = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { wechat: '60123456789' } });
    eq('纯数字微信号 200', [phoneWechat.status, phoneWechat.json?.shop?.wechat], [200, '60123456789']);
    const longWechat = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { wechat: 'a'.repeat(65) } });
    eq('超 64 位 wechat 400', [longWechat.status, longWechat.json?.error], [400, 'invalid_request']);
    const badQQ = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { qq: 'abc' } });
    eq('非法 qq 400', [badQQ.status, badQQ.json?.error], [400, 'invalid_request']);
    const zeroQQ = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { qq: '012345' } });
    eq('0 开头 qq 400', [zeroQQ.status, zeroQQ.json?.error], [400, 'invalid_request']);
    const longQQ = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { qq: '123456789012' } });
    eq('超 11 位 qq 400', [longQQ.status, longQQ.json?.error], [400, 'invalid_request']);
    const okContact = await req('PATCH', '/api/app/shop', {
      cookie: ownerCookie,
      body: { wechat: 'kangle_kl', qq: '987654321' },
    });
    eq('PATCH wechat/qq', [okContact.status, okContact.json?.shop?.wechat, okContact.json?.shop?.qq], [200, 'kangle_kl', '987654321']);
    const pubContact = await req('GET', '/api/public/demo');
    eq('公开接口返回 wechat/qq', [pubContact.json?.shop?.wechat, pubContact.json?.shop?.qq], ['kangle_kl', '987654321']);
    const clearContact = await req('PATCH', '/api/app/shop', {
      cookie: ownerCookie,
      body: { wechat: '', qq: '' },
    });
    eq('清空 wechat/qq 归一化为 null', [clearContact.status, clearContact.json?.shop?.wechat, clearContact.json?.shop?.qq], [200, null, null]);
    const restoreContact = await req('PATCH', '/api/app/shop', {
      cookie: ownerCookie,
      body: { wechat: 'kanglekl', qq: '123456789' },
    });
    eq('恢复 wechat/qq', [restoreContact.status, restoreContact.json?.shop?.wechat, restoreContact.json?.shop?.qq], [200, 'kanglekl', '123456789']);
    const restored = await req('PATCH', '/api/app/shop', {
      cookie: ownerCookie,
      body: { hours: '10:00 - 02:00', watermark: 0, theme: 'dark', address: 'No. 88, Jalan Bukit Bintang, 55100 Kuala Lumpur' },
    });
    eq('恢复店铺信息', [restored.status, restored.json?.shop?.hours, restored.json?.shop?.watermark, restored.json?.shop?.theme], [200, '10:00 - 02:00', 0, 'dark']);

    const areaPatch = await req('PATCH', '/api/app/shop', {
      cookie: ownerCookie,
      body: { area: '  茨厂街  ', listed: 0 },
    });
    eq('PATCH shop area/listed', [areaPatch.status, areaPatch.json?.shop?.area, areaPatch.json?.shop?.listed], [200, '茨厂街', 0]);
    const areaPub = await req('GET', '/api/public/demo');
    eq('公开接口反映 area/listed', [areaPub.json?.shop?.area, areaPub.json?.shop?.listed], ['茨厂街', 0]);
    const areaClear = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { area: '   ', listed: 1 } });
    eq('PATCH shop area 空串归一化 null', [areaClear.status, areaClear.json?.shop?.area, areaClear.json?.shop?.listed], [200, null, 1]);
    const areaRestore = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { area: '武吉免登' } });
    eq('恢复 area', [areaRestore.status, areaRestore.json?.shop?.area], [200, '武吉免登']);
    const areaTooLong = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { area: 'a'.repeat(31) } });
    eq('area 超 30 字 400', [areaTooLong.status, areaTooLong.json?.error], [400, 'invalid_request']);

    // 修改相册访问密码后旧 gate 解锁令牌失效
    const gateBefore = await req('GET', '/api/public/demo');
    eq('改密码前旧 gate cookie 有效', gateBefore.status, 200);
    const gateChange = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { gate_password: '5678' } });
    eq('修改相册访问密码 200', [gateChange.status, gateChange.json?.shop?.gate_password], [200, '5678']);
    const gateAfter = await req('GET', '/api/public/demo');
    eq('改密码后旧 gate cookie 失效 401', [gateAfter.status, gateAfter.json?.error], [401, 'locked']);
    const oldGatePw = await req('POST', '/api/public/demo/unlock', { body: { password: '1234' } });
    eq('旧访问密码 403', [oldGatePw.status, oldGatePw.json?.ok], [403, false]);
    const newGateOk = await unlockGate('demo', '5678');
    eq('新访问密码解锁 200', [newGateOk.status, newGateOk.json?.ok], [200, true]);
    const gateRestore = await req('PATCH', '/api/app/shop', { cookie: ownerCookie, body: { gate_password: '1234' } });
    eq('恢复相册访问密码 200', [gateRestore.status, gateRestore.json?.shop?.gate_password], [200, '1234']);
    const gateRestored = await unlockGate('demo', '1234');
    eq('恢复后原密码解锁 200', [gateRestored.status, gateRestored.json?.ok], [200, true]);
  }

  // ---------------------------------------------------------------- 团队账号
  section('团队账号');
  {
    const team = await req('GET', '/api/app/team', { cookie: ownerCookie });
    check('GET team 200', team.status === 200);
    check('team 含 owner 且无 password_hash', team.json?.items?.some((u) => u.email === 'owner@demo.kl' && u.role === 'owner') && !team.text.includes('password_hash'));

    const fdEmail = `frontdesk+${RUN_ID}@demo.kl`;
    const created = await req('POST', '/api/app/team', {
      cookie: ownerCookie,
      body: { email: fdEmail, name: '前台测试', password: 'Front@12345', role: 'frontdesk' },
    });
    const fdId = created.json?.user?.id;
    check('新增前台 201', created.status === 201 && String(fdId).startsWith('us_'));
    eq('新前台字段', [created.json?.user?.email, created.json?.user?.role, created.json?.user?.active], [fdEmail.toLowerCase(), 'frontdesk', 1]);
    check('新增用户响应不含密码哈希', !created.text.includes('password_hash') && !created.text.includes('pbkdf2'));
    const dup = await req('POST', '/api/app/team', { cookie: ownerCookie, body: { email: fdEmail, name: '重复', password: 'Front@12345', role: 'frontdesk' } });
    eq('重复邮箱 409', [dup.status, dup.json?.error], [409, 'email_exists']);
    const badStaff = await req('POST', '/api/app/team', { cookie: ownerCookie, body: { email: `bad+${RUN_ID}@demo.kl`, name: 'x', password: 'Front@12345', role: 'staff', staff_id: 'st_nope' } });
    eq('非法 staff_id 400', [badStaff.status, badStaff.json?.error], [400, 'invalid_staff']);

    const patched = await req('PATCH', `/api/app/team/${fdId}`, { cookie: ownerCookie, body: { name: '前台测试改' } });
    eq('PATCH 团队用户', [patched.status, patched.json?.user?.name], [200, '前台测试改']);

    const fdLogin = await login(fdEmail, 'Front@12345');
    check('前台登录 200', fdLogin.status === 200 && fdLogin.json?.user?.role === 'frontdesk');
    const fdStaff = await req('GET', '/api/app/staff', { cookie: fdLogin.cookie });
    eq('前台可读 staff', fdStaff.status, 200);
    const fdTeam = await req('POST', '/api/app/team', { cookie: fdLogin.cookie, body: { email: `x+${RUN_ID}@demo.kl`, name: 'x', password: 'Front@12345', role: 'frontdesk' } });
    eq('前台不能建团队 403', [fdTeam.status, fdTeam.json?.error], [403, 'forbidden']);
    const fdBilling = await req('POST', '/api/app/billing/renew', { cookie: fdLogin.cookie, body: { cycle: 'month' } });
    eq('前台不能续费 403', [fdBilling.status, fdBilling.json?.error], [403, 'forbidden']);
    const fdCreate = await req('POST', '/api/app/staff', { cookie: fdLogin.cookie, body: { code: `F${RUN_ID}`, name: '前台建的技师' } });
    check('前台可新增技师 201', fdCreate.status === 201);
    await req('DELETE', `/api/app/staff/${fdCreate.json?.staff?.id}`, { cookie: fdLogin.cookie });

    // staff 角色：403
    const stEmail = `staff+${RUN_ID}@demo.kl`;
    const stUser = await req('POST', '/api/app/team', { cookie: ownerCookie, body: { email: stEmail, name: '技师账号', password: 'Staff@12345', role: 'staff', staff_id: 'st_a01' } });
    const stUserId = stUser.json?.user?.id;
    eq('新增 staff 账号', [stUser.status, stUser.json?.user?.role, stUser.json?.user?.staff_id], [201, 'staff', 'st_a01']);
    const stLogin = await login(stEmail, 'Staff@12345');
    check('staff 登录 200', stLogin.status === 200);
    const stApp = await req('GET', '/api/app/staff', { cookie: stLogin.cookie });
    eq('staff 访问 /api/app 403', [stApp.status, stApp.json?.error], [403, 'forbidden']);
    const stMe = await req('GET', '/api/auth/me', { cookie: stLogin.cookie });
    eq('staff /me', [stMe.status, stMe.json?.user?.role, stMe.json?.user?.staff_id], [200, 'staff', 'st_a01']);

    // 禁用账号
    const disabled = await req('PATCH', `/api/app/team/${fdId}`, { cookie: ownerCookie, body: { active: 0 } });
    eq('禁用账号 200', [disabled.status, disabled.json?.user?.active], [200, 0]);
    const disLogin = await login(fdEmail, 'Front@12345');
    eq('禁用账号登录 403', [disLogin.status, disLogin.json?.error], [403, 'account_disabled']);
    await req('PATCH', `/api/app/team/${fdId}`, { cookie: ownerCookie, body: { active: 1 } });

    // 改密码
    const pw = await req('PATCH', `/api/app/team/${fdId}`, { cookie: ownerCookie, body: { password: 'Front@67890' } });
    eq('改密码 200', pw.status, 200);
    const fdOldSession = await req('GET', '/api/auth/me', { cookie: fdLogin.cookie });
    eq('改密码后旧会话失效 401', [fdOldSession.status, fdOldSession.json?.error], [401, 'unauthorized']);
    const ownerStill = await req('GET', '/api/auth/me', { cookie: ownerCookie });
    eq('店长会话不受影响', ownerStill.status, 200);
    const oldPw = await login(fdEmail, 'Front@12345');
    eq('旧密码失效 401', oldPw.status, 401);
    const newPw = await login(fdEmail, 'Front@67890');
    eq('新密码登录 200', newPw.status, 200);

    // 改角色
    const role = await req('PATCH', `/api/app/team/${stUserId}`, { cookie: ownerCookie, body: { role: 'frontdesk' } });
    eq('改角色 200', [role.status, role.json?.user?.role], [200, 'frontdesk']);
    const stNow = await req('GET', '/api/app/staff', { cookie: stLogin.cookie });
    eq('改角色后权限生效', stNow.status, 200);
  }

  // ---------------------------------------------------------------- 账单
  section('账单');
  {
    const billing = await req('GET', '/api/app/billing', { cookie: ownerCookie });
    check('GET billing 200', billing.status === 200);
    eq('billing plan', [billing.json?.plan?.id, billing.json?.tenant?.plan, billing.json?.tenant?.status, billing.json?.tenant?.period_ends_at], ['pro', 'pro', 'active', '2027-12-31T23:59:59.000Z']);
    eq('plans 三档', billing.json?.plans?.map((p) => [p.id, p.price_month, p.price_year, p.staff_max, p.photo_max, p.video_max, p.zone_max, p.custom_domain, p.staff_portal, p.languages, p.store_max]), [
      ['basic', 20, 200, 10, 3, 0, 1, 0, 0, 'en', 1],
      ['pro', 50, 500, 30, 5, 2, 5, 0, 0, 'zh,en', 1],
      ['premium', 99, 990, 100, 10, 5, 10, 1, 0, 'zh,en,ms', 3],
    ]);
    check('invoices 为数组', Array.isArray(billing.json?.invoices));

    const month = await req('POST', '/api/app/billing/renew', { cookie: ownerCookie, body: { cycle: 'month' } });
    check('月付续费 201', month.status === 201 && /^photo_[A-Z0-9]{10}$/.test(String(month.json?.invoice?.id)));
    eq('月付 invoice', [month.json?.invoice?.plan_id, month.json?.invoice?.amount, month.json?.invoice?.status, month.json?.invoice?.period_start, month.json?.invoice?.period_end], ['pro', 50, 'unpaid', '2027-12-31T23:59:59.000Z', '2028-01-31T23:59:59.000Z']);
    const year = await req('POST', '/api/app/billing/renew', { cookie: ownerCookie, body: { cycle: 'year' } });
    eq('年付 invoice', [year.status, year.json?.invoice?.amount, year.json?.invoice?.period_end], [201, 500, '2028-12-31T23:59:59.000Z']);
    const bad = await req('POST', '/api/app/billing/renew', { cookie: ownerCookie, body: { cycle: 'week' } });
    eq('非法 cycle 400', [bad.status, bad.json?.error], [400, 'invalid_request']);
    const after = await req('GET', '/api/app/billing', { cookie: ownerCookie });
    check('billing 含新 invoice', (after.json?.invoices ?? []).some((i) => i.id === month.json?.invoice?.id) && (after.json?.invoices ?? []).some((i) => i.id === year.json?.invoice?.id));
  }

  // ---------------------------------------------------------------- 媒体上传与读取
  section('媒体上传与读取');
  {
    const pngBlob = new Blob([PNG], { type: 'image/png' });
    const up = await uploadMedia('st_a01', pngBlob, 'test.png', ownerCookie);
    const media = up.json?.media;
    check('上传 PNG 201', up.status === 201, `status ${up.status} body ${up.text.slice(0, 120)}`);
    check('media id 前缀 md_', String(media?.id).startsWith('md_'));
    eq('media type', media?.type, 'image');
    check('media url 格式', /^(\/media\/|https:\/\/pimg\.welotg\.com\/)t\/tn_demo\/s\/st_a01\/[0-9A-Z]{26}\.png$/.test(media?.url ?? ''), media?.url);

    const get = await fetch(BASE + mediaPath(media.url));
    const bytes = Buffer.from(await get.arrayBuffer());
    eq('GET media 200', get.status, 200);
    eq('media content-type', get.headers.get('content-type'), 'image/png');
    eq('media cache-control', get.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    eq('media accept-ranges', get.headers.get('accept-ranges'), 'bytes');
    check('media 内容一致', bytes.equals(PNG));

    const range = await fetch(BASE + mediaPath(media.url), { headers: { Range: 'bytes=0-3' } });
    const rangeBytes = Buffer.from(await range.arrayBuffer());
    eq('Range 206', range.status, 206);
    eq('Range content-range', range.headers.get('content-range'), `bytes 0-3/${PNG.length}`);
    eq('Range content-length', range.headers.get('content-length'), '4');
    check('Range 内容一致', rangeBytes.equals(PNG.subarray(0, 4)));

    const openRange = await fetch(BASE + mediaPath(media.url), { headers: { Range: 'bytes=10-' } });
    eq('开放 Range 206', [openRange.status, openRange.headers.get('content-range'), openRange.headers.get('content-length')], [206, `bytes 10-${PNG.length - 1}/${PNG.length}`, String(PNG.length - 10)]);
    const badRange = await fetch(BASE + mediaPath(media.url), { headers: { Range: 'bytes=999-' } });
    eq('越界 Range 416', [badRange.status, badRange.headers.get('content-range')], [416, `bytes */${PNG.length}`]);

    const pub = await req('GET', '/api/public/demo/staff');
    const a01 = (pub.json?.items ?? []).find((s) => s.id === 'st_a01');
    check('公开 staff 含 media url', (a01?.media ?? []).some((m) => m.url === media.url && m.type === 'image'));

    const nf = await req('GET', '/media/t/tn_demo/s/st_a01/NOPE.png');
    eq('不存在媒体 404', [nf.status, nf.json?.error], [404, 'not_found']);

    const badType = await uploadMedia('st_a01', new Blob(['hello'], { type: 'text/plain' }), 'a.txt', ownerCookie);
    eq('不支持类型 415', [badType.status, badType.json?.error], [415, 'unsupported_type']);
    const fakePng = await uploadMedia('st_a01', new Blob(['<html>not a png</html>'], { type: 'image/png' }), 'fake.png', ownerCookie);
    eq('伪造 PNG 魔数 415', [fakePng.status, fakePng.json?.error], [415, 'unsupported_type']);
    const fakeMp4 = await uploadMedia('st_a01', new Blob(['not a video'], { type: 'video/mp4' }), 'fake.mp4', ownerCookie);
    eq('伪造 MP4 魔数 415', [fakeMp4.status, fakeMp4.json?.error], [415, 'unsupported_type']);
    const backupKey = await req('GET', '/media/backups/kl-album-2026-12-29.json');
    eq('media 拒绝 backups 路径 404', [backupKey.status, backupKey.json?.error], [404, 'not_found']);
    const badExt = await req('GET', '/media/t/tn_demo/s/st_a01/evil.txt');
    eq('media 拒绝非媒体扩展名 404', [badExt.status, badExt.json?.error], [404, 'not_found']);
    const badPrefix = await req('GET', '/media/other/tn_demo/s/st_a01/x.png');
    eq('media 拒绝非 t/ 前缀 404', [badPrefix.status, badPrefix.json?.error], [404, 'not_found']);
    const mismatch = await uploadMedia('st_a01', pngBlob, 'test.png', ownerCookie, { type: 'video' });
    eq('type 与 MIME 不符 415', [mismatch.status, mismatch.json?.error], [415, 'unsupported_type']);
    const tooBig = await uploadMedia('st_a01', new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }), 'big.png', ownerCookie);
    eq('图片超 5MB 413', [tooBig.status, tooBig.json?.error], [413, 'file_too_large']);

    // 视频
    const mp4 = new Blob([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109])], { type: 'video/mp4' });
    const v1 = await uploadMedia('st_a01', mp4, 'v1.mp4', ownerCookie);
    check('上传视频 201', v1.status === 201 && v1.json?.media?.type === 'video' && /\.mp4$/.test(v1.json?.media?.url ?? ''));
    const vGet = await fetch(BASE + mediaPath(v1.json.media.url));
    eq('视频 content-type', [vGet.status, vGet.headers.get('content-type')], [200, 'video/mp4']);
    const v2 = await uploadMedia('st_a01', mp4, 'v2.mp4', ownerCookie);
    check('视频 2/2 201', v2.status === 201);
    const v3 = await uploadMedia('st_a01', mp4, 'v3.mp4', ownerCookie);
    eq('视频超配额 403', [v3.status, v3.json?.error, v3.json?.resource], [403, 'quota_exceeded', 'video']);
    const vCover = await req('POST', `/api/app/media/${v1.json.media.id}/cover`, { cookie: ownerCookie });
    eq('视频设为封面 400', [vCover.status, vCover.json?.error], [400, 'invalid_request']);
    for (const v of [v1, v2]) {
      const d = await req('DELETE', `/api/app/media/${v.json.media.id}`, { cookie: ownerCookie });
      eq('删除视频 200', [d.status, d.json?.ok], [200, true]);
    }

    // 图片配额：已有 1 张，再传 4 张到 5 张，第 6 张 403
    const imageIds = [media.id];
    for (let i = 0; i < 4; i++) {
      const r = await uploadMedia('st_a01', pngBlob, `p${i}.png`, ownerCookie);
      if (r.status === 201) imageIds.push(r.json.media.id);
      else check(`第 ${i + 2} 张图片上传 201`, false, `status ${r.status}`);
    }
    eq('图片达到 5 张', imageIds.length, 5);
    const coverNope = await req('POST', '/api/app/media/md_nope/cover', { cookie: ownerCookie });
    eq('设为封面不存在媒体 404', [coverNope.status, coverNope.json?.error], [404, 'not_found']);
    const setCover = await req('POST', `/api/app/media/${imageIds[1]}/cover`, { cookie: ownerCookie });
    eq('设为封面 200 且返回最新 staff', [setCover.status, setCover.json?.staff?.media?.[0]?.id], [200, imageIds[1]]);
    const pubCover = await req('GET', '/api/public/demo/staff');
    const a01Cover = (pubCover.json?.items ?? []).find((s) => s.id === 'st_a01');
    eq('公开列表封面变为所选图片', a01Cover?.media?.[0]?.id, imageIds[1]);
    const p6 = await uploadMedia('st_a01', pngBlob, 'p6.png', ownerCookie);
    eq('图片超配额 403', [p6.status, p6.json?.error, p6.json?.resource], [403, 'quota_exceeded', 'photo']);
    for (const id of imageIds) {
      const d = await req('DELETE', `/api/app/media/${id}`, { cookie: ownerCookie });
      if (d.status !== 200) check('删除图片 200', false, `id=${id} status=${d.status}`);
    }
    const gone = await fetch(BASE + mediaPath(media.url));
    eq('删除后媒体 404', gone.status, 404);
    const delNope = await req('DELETE', '/api/app/media/md_nope', { cookie: ownerCookie });
    eq('删除不存在媒体 404', [delNope.status, delNope.json?.error], [404, 'not_found']);
    const pubAfter = await req('GET', '/api/public/demo/staff');
    const a01After = (pubAfter.json?.items ?? []).find((s) => s.id === 'st_a01');
    eq('清理后 st_a01 无媒体', a01After?.media?.length, 0);
  }

  // ---------------------------------------------------------------- CSRF 与安全头
  section('CSRF 与安全头');
  {
    const evil = await req('POST', '/api/app/zones', { cookie: ownerCookie, headers: { Origin: 'http://evil.example' }, body: { name: 'evil' } });
    eq('跨站 Origin 写操作 403', [evil.status, evil.json?.error], [403, 'csrf_failed']);
    const evilLogin = await req('POST', '/api/auth/login', { headers: { Origin: 'http://evil.example' }, body: { email: 'owner@demo.kl', password: 'Demo@12345' } });
    eq('跨站 Origin 登录 403', [evilLogin.status, evilLogin.json?.error], [403, 'csrf_failed']);
    const same = await req('POST', '/api/app/zones', { cookie: ownerCookie, headers: { Origin: 'http://127.0.0.1:8787' }, body: { name: `同源区${RUN_ID}` } });
    eq('同源 Origin 放行', same.status, 201);
    if (same.json?.zone?.id) await req('DELETE', `/api/app/zones/${same.json.zone.id}`, { cookie: ownerCookie });
    const local = await req('POST', '/api/app/zones', { cookie: ownerCookie, headers: { Origin: 'http://localhost:5173' }, body: { name: `本地开发源区${RUN_ID}` } });
    eq('开发环境 localhost Origin 放行', local.status, 201);
    if (local.json?.zone?.id) await req('DELETE', `/api/app/zones/${local.json.zone.id}`, { cookie: ownerCookie });
    const noOrigin = await req('POST', '/api/app/zones', { cookie: ownerCookie, body: { name: `无Origin区${RUN_ID}` } });
    eq('无 Origin（curl）放行', noOrigin.status, 201);
    if (noOrigin.json?.zone?.id) await req('DELETE', `/api/app/zones/${noOrigin.json.zone.id}`, { cookie: ownerCookie });
    const meNoStore = await req('GET', '/api/auth/me', { cookie: ownerCookie });
    check('/api/auth/me Cache-Control no-store', /no-store/.test(meNoStore.headers.get('cache-control') ?? ''), meNoStore.headers.get('cache-control') ?? '');
    const appNoStore = await req('GET', '/api/app/staff', { cookie: ownerCookie });
    check('/api/app/* Cache-Control no-store', /no-store/.test(appNoStore.headers.get('cache-control') ?? ''), appNoStore.headers.get('cache-control') ?? '');
    const statusPrivate = await getStatus();
    check('status Cache-Control private', /private/.test(statusPrivate.headers.get('cache-control') ?? ''), statusPrivate.headers.get('cache-control') ?? '');
  }

  // ---------------------------------------------------------------- 停用租户后台只读
  section('停用租户后台只读');
  {
    dbRun("UPDATE tenants SET status = 'suspended' WHERE id = 'tn_demo'");
    const loginSuspended = await login('owner@demo.kl', 'Demo@12345');
    eq('停用租户仍可登录', loginSuspended.status, 200);
    const cookie = loginSuspended.cookie;
    const read = await req('GET', '/api/app/staff', { cookie });
    eq('停用租户 GET 可读', read.status, 200);
    const writeZone = await req('POST', '/api/app/zones', { cookie, body: { name: `停用区${RUN_ID}` } });
    eq('停用租户写操作 403', [writeZone.status, writeZone.json?.error], [403, 'tenant_suspended']);
    const writeShop = await req('PATCH', '/api/app/shop', { cookie, body: { hours: '00:00 - 01:00' } });
    eq('停用租户 PATCH 403', [writeShop.status, writeShop.json?.error], [403, 'tenant_suspended']);
    dbRun("UPDATE tenants SET status = 'active' WHERE id = 'tn_demo'");

    const fourDaysAgo = new Date(Date.now() - 4 * 86400_000).toISOString();
    dbRun("UPDATE tenants SET period_ends_at = ? WHERE id = 'tn_demo'", fourDaysAgo);
    const expiredWrite = await req('POST', '/api/app/zones', { cookie, body: { name: `过期区${RUN_ID}` } });
    eq('到期超宽限写操作 403', [expiredWrite.status, expiredWrite.json?.error], [403, 'tenant_suspended']);
    const expiredRead = await req('GET', '/api/app/staff', { cookie });
    eq('到期超宽限 GET 可读', expiredRead.status, 200);
    dbRun("UPDATE tenants SET period_ends_at = '2027-12-31T23:59:59.000Z' WHERE id = 'tn_demo'");
  }

  // ---------------------------------------------------------------- 静态资源与未知路由
  section('静态资源与未知路由');
  {
    const rootRes = await req('GET', '/');
    eq('GET / 200 html', [rootRes.status, /text\/html/.test(rootRes.headers.get('content-type') ?? '')], [200, true]);
    check('/ 含相册挂载点', rootRes.text.includes('id="app"'));
    const slugRes = await req('GET', '/demo');
    eq('GET /demo SPA 回退 200', [slugRes.status, slugRes.text.includes('id="app"')], [200, true]);
    const appRes = await req('GET', '/app');
    eq('GET /app 200 html', [appRes.status, /text\/html/.test(appRes.headers.get('content-type') ?? '')], [200, true]);
    check('/app 含后台挂载点', appRes.text.includes('id="root"'));
    const appDeep = await req('GET', '/app/staff');
    eq('GET /app/staff SPA 回退', [appDeep.status, appDeep.text === appRes.text], [200, true]);
    const assetMatch = /\/app\/assets\/[^"']+\.js/.exec(appRes.text);
    if (assetMatch) {
      const asset = await req('GET', assetMatch[0]);
      check('GET /app/assets/*.js 200', asset.status === 200 && /javascript/.test(asset.headers.get('content-type') ?? ''), `status ${asset.status} type ${asset.headers.get('content-type')}`);
    } else {
      console.log('  skip /app/assets（当前为占位 dist，未构建前端）');
    }
    const unknownApi = await req('GET', '/api/unknown');
    eq('未知 /api/* JSON 404', [unknownApi.status, unknownApi.json?.error], [404, 'not_found']);
    const apiRoot = await req('GET', '/api');
    eq('/api JSON 404', [apiRoot.status, apiRoot.json?.error], [404, 'not_found']);
    clearKvRateLimits();
    const admin = await req('GET', '/api/admin/stats');
    eq('admin 未登录 401', [admin.status, admin.json?.error], [401, 'unauthorized']);
    const signup = await req('POST', '/api/signup', { body: {} });
    eq('signup 校验失败 400', [signup.status, signup.json?.error], [400, 'validation_failed']);
    const checkSlug = await req('GET', '/api/signup/check-slug?slug=admin');
    eq('check-slug admin reserved', [checkSlug.status, checkSlug.json], [200, { available: false, reason: 'reserved' }]);
  }

  // ---------------------------------------------------------------- 登出
  section('登出');
  {
    const out = await req('POST', '/api/auth/logout', { cookie: ownerCookie });
    eq('logout 200', [out.status, out.json?.ok], [200, true]);
    const sc = out.headers.getSetCookie?.()[0] ?? out.headers.get('set-cookie') ?? '';
    check('logout 清 cookie（Max-Age=0）', /Max-Age=0/i.test(sc));
    const me = await req('GET', '/api/auth/me', { cookie: ownerCookie });
    eq('logout 后 /me 401', [me.status, me.json?.error], [401, 'unauthorized']);
    const out2 = await req('POST', '/api/auth/logout');
    eq('无 cookie logout 200', [out2.status, out2.json?.ok], [200, true]);
  }
}

try {
  await main();
} catch (err) {
  failures.push(`未捕获异常: ${err?.stack || err}`);
  console.error('\n未捕获异常:', err);
} finally {
  try {
    resetSeed();
    console.log('\n已重新执行 seed.sql，恢复演示数据。');
  } catch (err) {
    console.error('恢复 seed 失败:', err);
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
