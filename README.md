# 吉隆坡商家相册 SaaS（kl-album）

给吉隆坡养生 / 按摩 / 足浴店用的「今日在岗相册」SaaS：手机打开即用，后台 3 分钟录完技师，客人实时看到谁空闲，WhatsApp 一键联系，中英双语。

- 产品与架构依据：[docs/saas-dev-handbook.md](docs/saas-dev-handbook.md)
- API 契约（前端对接以此为准）：[docs/api.md](docs/api.md)
- 技术栈：Cloudflare Workers（Hono）+ D1 + KV + R2 + Workers Static Assets；前端 `apps/album`（Preact + Vite）、`apps/web`（React + Vite + Tailwind）；npm workspaces。

## 目录结构

```
.
├─ apps/
│  ├─ album/            # 相册 H5（Preact + Vite，base "/"，dev 5173）
│  └─ web/              # 商家后台（React + Vite + Tailwind，base "/app/"，dev 5174）
├─ workers/
│  └─ api/              # Hono API（Workers）
│     └─ src/
│        ├─ routes/     # public / auth / app / media / admin(M2) / signup(M2) / telegram(M2) / leads(M3)
│        ├─ middleware/ # auth / tenant / role / rateLimit / csrf / security
│        └─ lib/        # password / session / plans / tenant / time / validate / audit / cf / email / telegram / http / cron(M3)
├─ packages/
│  └─ shared/           # 类型、zod 校验、套餐定义、常量、RESERVED_SLUGS、slug 校验、effectiveStatus、ULID
├─ migrations/
│  ├─ 0001_init.sql     # D1 表结构 + 索引
│  ├─ 0002_m2.sql       # M2：tenants.route_status / route_error
│  ├─ 0003_telegram.sql # M2 追加：telegram_chats
│  ├─ 0004_m3.sql       # M3：invoices.cycle、tenants.custom_hostname_id / custom_hostname_status
│  ├─ 0005_telegram_bindings.sql # M3 追加：telegram_bindings（平台 + 商家绑定）
│  ├─ 0009_platform_settings.sql # 平台级配置（总控 Basic Auth 门禁）
│  ├─ 0011_tgall.sql    # 聚合相册 tgall：shop_settings.area / listed
│  ├─ 0012_visits.sql   # 访问统计：visits 明细（30 天）+ visit_daily 按日聚合
│  ├─ 0013_shop_wechat_qq.sql # 店铺联系方式：shop_settings.wechat / qq
│  └─ seed.sql          # 演示租户 tn_demo（可重复执行；area=武吉免登、listed=1、wechat/qq）
├─ scripts/
│  ├─ assemble-dist.mjs # 合并前端产物到根 dist/（缺失时写占位页）
│  ├─ hash-password.mjs # 生成 PBKDF2 密码哈希（与 Worker 校验一致）
│  ├─ smoke.mjs         # M1 本地接口 smoke 测试（fetch + 断言）
│  ├─ smoke-m2.mjs      # M2 注册开通 + 总控后台 + mock CF API smoke 测试
│  ├─ smoke-telegram.mjs # Telegram 通知机器人 smoke 测试（mock Telegram API）
│  └─ smoke-m3.mjs      # M3 后端 smoke（Cron / 备份 / 发票 / 线索 / 自定义域名 / Telegram 绑定 / 账号）
├─ docs/
│  ├─ saas-dev-handbook.md
│  └─ api.md
├─ wrangler.toml        # Worker + D1/KV/R2/Assets/Cron 配置
├─ tsconfig.base.json
└─ package.json         # npm workspaces 根
```

## 本地启动

环境：Node.js ≥ 22（本机 v26）、npm（不需要 pnpm）。首次：

```bash
npm install
npm run db:migrate:local   # 建表（只应用 migrations/[0-9]*.sql）
npm run db:seed:local      # 写入演示数据（可重复执行）
```

启动后端（`127.0.0.1:8787`，本地模拟 D1/KV/R2，无需 Cloudflare 凭据）：

```bash
npm run dev:api            # 自动先执行 assemble-dist，再 wrangler dev --port 8787 --ip 127.0.0.1
```

另开终端启动前端（可选，Vite 已代理 `/api`、`/media` 到 8787）：

```bash
npm run dev:album          # http://localhost:5173/       相册 H5
npm run dev:web            # http://localhost:5174/app/   商家后台
```

> 本地 D1 数据在 `.wrangler/state/v3/d1/`；重置演示数据只需再跑一次 `npm run db:seed:local`。

## 种子账号（演示租户 `demo` / 康乐养生馆 / pro 套餐）

| 角色 | 邮箱 | 密码 |
| --- | --- | --- |
| 店长 owner | `owner@demo.kl` | `Demo@12345` |
| 平台管理员 platform | `admin@klalbum.my` | `Admin@12345` |

演示数据：3 个分类（A区 / S区 / T区）、10 名技师（A01–A03、S01–S04、T01–T03；状态含 free / busy / wait / off，3 名可外出）、店铺设置（WhatsApp / 微信 `kanglekl` / QQ `123456789`、`area = '武吉免登'`、`listed = 1`，会出现在聚合页 tgall）、渠道（S / X）、三档套餐（basic / pro / premium）。

## 脚本说明

| 命令 | 说明 |
| --- | --- |
| `npm run dev:api` | 启动本地 Worker（127.0.0.1:8787）；`predev:api` 会先执行 `assemble-dist` |
| `npm run dev:api:m2` | 启动本地 Worker（8787），注入 `CF_API_BASE=http://127.0.0.1:8799`、`CF_API_TOKEN=smoke-token`，配合 `smoke:m2` 的 mock CF API |
| `npm run dev:api:notoken` | 启动本地 Worker（8788），不配置 `CF_API_TOKEN`，用于验证注册 `route_status=pending` 路径 |
| `npm run dev:api:telegram` | 启动本地 Worker（18895，`--persist-to .wrangler/state-tg`），注入 mock Telegram 变量（`TELEGRAM_API_BASE=http://127.0.0.1:18798`、`TELEGRAM_TZ_BOT_KEY=test-token`、`TELEGRAM_WEBHOOK_SECRET=smoke-secret`） |
| `npm run dev:api:telegram-notoken` | 启动本地 Worker（18896，`--persist-to .wrangler/state-tg`），不配置 `TELEGRAM_TZ_BOT_KEY`，验证无 token no-op |
| `npm run dev:api:m3` | 手动启动 M3 本地 Worker（18895，`--persist-to .wrangler/state-tg`，`--test-scheduled`，mock CF/Telegram 变量）；`smoke:m3` 会自行启动，无需手动 |
| `npm run db:migrate:tg` | 对 `.wrangler/state-tg` 本地 D1 应用迁移（0001–0012） |
| `npm run db:seed:tg` | 对 `.wrangler/state-tg` 本地 D1 执行 seed |
| `npm run dev:album` | 启动相册 H5 Vite dev server（5173） |
| `npm run dev:web` | 启动商家后台 Vite dev server（5174，base `/app/`） |
| `npm run build` | 构建 `apps/album` 与 `apps/web`，并合并到根 `dist/`（`dist/index.html` + `dist/app/`） |
| `npm run typecheck` | 对所有 workspace 执行 `tsc --noEmit` |
| `npm run db:migrate:local` | 对本地 D1 应用迁移（`migrations/[0-9]*.sql`） |
| `npm run db:seed:local` | 对本地 D1 执行 `migrations/seed.sql`（幂等） |
| `npm run db:migrate:remote` | 对账号 B 远程 D1 `kl-album` 应用迁移（`--profile account-b`） |
| `npm run db:seed:remote` | 对账号 B 远程 D1 执行 `migrations/seed.sql`（幂等） |
| `npm run smoke` | 对已启动的本地服务跑 M1 接口 smoke（会重置并恢复演示数据） |
| `npm run smoke:m2` | 对已启动的 8787（带 mock CF 变量）与 8788（无 token）跑 M2 smoke（自动起 mock CF API 并清理测试数据） |
| `npm run smoke:telegram` | 对已启动的 18895（带 mock token）与 18896（无 token）跑 Telegram smoke（自动起 mock Telegram API 并清理测试数据） |
| `npm run smoke:m3` | 自包含 M3 smoke：自动应用本地迁移、启动 mock Telegram / mock CF / `wrangler dev --test-scheduled`（18895），跑完清理测试数据、备份对象并停止 dev/workerd 与 mock 进程 |
| `npm run hash-password -- <密码>` | 生成 `pbkdf2$100000$<salt_b64>$<hash_b64>` |
| `npm run deploy` | `build` + `wrangler --profile account-b deploy`（部署到账号 B） |

### 本地 smoke

```bash
# 终端 1
npm run dev:api
# 终端 2
npm run smoke
```

`scripts/smoke.mjs` 覆盖：公共接口（店铺 / 技师列表 / 分页 / 筛选 / 状态缓存 / 举报 / 统计）、相册访问密码门、**聚合相册 tgall**（默认 1234 解锁、未解锁 401、只列 `listed=1` 且 active/trial、按 on_duty 排序、错 3 次锁 10 分钟、商家 `area`/`listed`）、**访问统计**（`/visit` 上报字段、同 IP 同小时去重、不同 IP 累加、chan/sid 校验、跨租户/inactive 技师拒绝、`kl_staff=1` 与 session cookie 排除、停用租户不记录、`/api/app/visits` 今日/累计/15 天趋势/近 15 天 Top10、Cache API 1 小时缓存命中与失效重算）、停用与到期宽限、登录（错密码 / 限流 / 禁用账号 / 平台账号）、`/api/auth/me`、技师 CRUD 与状态切换（busy / add_minutes / 到点回 free / reset-free / 软删除）、分类 CRUD 与配额、店铺信息（含微信 / QQ 联系方式）、团队账号与权限、账单与续费、媒体上传 / 读取 / Range / 配额 / 删除、CSRF、停用租户只读、静态资源与 SPA 回退、登出。脚本通过 `node:sqlite` 直接读写本地 D1 来重置 seed 与构造到期/过期场景，结束时恢复 seed。

### M2 smoke（注册开通 + 总控后台）

```bash
# 终端 1：带 mock CF 变量（CF_API_BASE 指向 smoke:m2 启动的本地 mock）
npm run dev:api:m2
# 终端 2：不带 CF_API_TOKEN（验证 pending 路径）
npm run dev:api:notoken
# 终端 3
npm run smoke:m2
```

`scripts/smoke-m2.mjs` 会在 `127.0.0.1:8799` 启动本地 mock Cloudflare API（校验 `Authorization: Bearer smoke-token`、zone id、pattern/script；pattern 含 `fail` 返回 403；重复 pattern 返回错误码 10020），覆盖：`check-slug`（合法 / 保留词 / 太短 / 太长 / 非法字符 / 连字符 / 已占用 / 限流）、注册校验失败（字段错误码）、注册成功（tenant / owner / 不建默认分类 / shop_settings / channels / audit 落库、自动登录 Cookie、`/api/auth/me`、`/api/app/*`、公开相册、mock CF 路由）、自动生成 slug、重复 slug/email 409、注册限流（5 次/小时）、CF 路由失败不阻塞注册、平台管理员登录与权限（非 platform 403）、stats、租户列表搜索/筛选/分页、详情、PATCH 套餐/状态/日期/名称/域名、suspend → 公开 403 suspended → resume → 200、extend-trial（含 suspended 试用恢复 trial）、impersonate → Cookie → `/me impersonated:true` → `/api/app/*` 读写 → logout、provision-route（mock 成功→active / 已存在 10020→active / 失败→failed / 无 token→pending）、plans GET/PATCH、leads GET/PATCH、audit 列表与筛选、系统配置（Basic Auth 默认未配置不拦截、校验、保存账号密码、留空密码不覆盖、开启后无凭据/错误凭据 401 且带 `WWW-Authenticate`、正确凭据 200、`/api/auth/me` 与 `/app/` 不受影响、审计不含密码、非生产关闭开关不拦截、清理恢复）、`/admin` `/admin/*` `/signup` SPA shell。结束时自动清理测试租户/线索/审计/平台配置并恢复套餐配置。

### Telegram 通知 smoke（独立端口 18895/18896 + `.wrangler/state-tg`）

```bash
# 首次初始化独立 state
npm run db:migrate:tg
npm run db:seed:tg
# 终端 1：带 mock Telegram 变量（18895）
npm run dev:api:telegram
# 终端 2：不带 TELEGRAM_TZ_BOT_KEY（18896）
npm run dev:api:telegram-notoken
# 终端 3
npm run smoke:telegram
```

`scripts/smoke-telegram.mjs` 会在 `127.0.0.1:18798` 启动本地 mock Telegram API（记录 `sendMessage` / `setWebhook` / `getWebhookInfo` 请求并校验 bot token），覆盖：webhook secret 校验（错误/缺少 secret 忽略更新）、`/start`（回复「✅ 相册通知机器人正常运转」+ chat id + 私聊带「今日在岗」web_app 按钮、群聊不带按钮）、`/start@botname`、`/status`（平台概况）、其他文本帮助、注册成功 → 新店注册通知（所有 chat）、公开举报 → 新举报通知（含无 detail 显示「详情：无」）、总控鉴权（未登录 401 / owner 403）、`GET /api/admin/telegram`（configured / webhook / chats）、`POST /api/admin/telegram/setup`（mock 收到 `setWebhook`，url 为 `https://p.welotg.com/api/telegram/webhook`、`allowed_updates:["message"]`、`secret_token`）、`POST /api/admin/telegram/test`（`{sent:2}`）、`DELETE /api/admin/telegram/chats/:chatId`、无 token 实例（webhook 仍 200 且不调用 Telegram、`configured:false`、`webhook:null`、setup 400、test `{sent:0}`）、`telegram.*` 审计日志。结束时自动清理测试数据。

### M3 smoke（Cron / 备份 / 发票 / 线索 / 自定义域名 / Telegram 绑定 / 账号）

```bash
npm run smoke:m3
```

`scripts/smoke-m3.mjs` 是自包含脚本：会先对 `.wrangler/state-tg` 应用迁移，清理测试数据与旧备份对象，在 `127.0.0.1:18798` 启动 mock Telegram API、在 `127.0.0.1:18799` 启动 mock Cloudflare API，然后启动 `wrangler dev --test-scheduled`（18895，注入 mock 变量），通过 `GET /__scheduled?cron=0+18+*+*+*` 触发 Cron；结束时清理测试数据、备份对象并停止 dev/workerd 与 mock 进程。覆盖：

- **Telegram 绑定**：平台 `/start`、`bind-link` → `/start <token>` 绑定成功（回复文案 + 入库）、过期 token 回复、`/unbind`（有/无绑定）、手动绑定成功/失败（`telegram_send_failed`）、非法 chat_id、测试消息、**失败 3 次自动 `unbound` 且第 4 次不再调用 API**、成功发送重置 `fail_count`、`GET /api/app/telegram` 显示 `unbound`、举报同时通知平台与租户绑定、总控 Telegram 接口回归。
- **官网线索**：`POST /api/leads` 创建 + 平台通知文案、缺省字段显示 `-`、校验失败、5 次/小时限流。
- **总控发票**：`renew` 写入 `cycle`、列表筛选/分页字段、`mark-paid`（月付 `duitnow` / 年付空 body 默认 `bank_transfer`）延长租户 `period_ends_at` 并置 `active`、重复 `mark-paid` 409、`void`、非法 method、月末收敛（1/31 + 1 月 → 2/28）、审计。
- **自定义域名**：mock CF 成功创建（Bearer / zone / ssl http+dv）、状态刷新为 active、`GET /api/public/resolve`、重复域名 409、非法/保留域名 400、CF 失败降级 `manual_required` + `guidance`、删除清空字段与审计；商家自助端点 `GET/POST/DELETE /api/app/domain`（非旗舰版 `allowed:false` + `403 plan_not_allowed`、前台 `403 forbidden`、旗舰版绑定成功 / 同域名刷新 / 更换域名 / CF 失败降级 / 刷新状态 / 移除、每租户 10 次/小时限流、审计 `user_id` 为商家 owner）。
- **Cron**：构造 7/3/1 天到期、过期超宽限、宽限期内租户 → 触发 scheduled → 平台与租户绑定收到提醒/自动停用文案、KV 去重（二次触发不重复发）、租户置 `suspended`、审计 `reminder.sent` / `tenant.auto_suspend`；私有备份 bucket `kl-album-backup` 今日备份对象（`application/json`）、8 个旧对象清理后保留 7 个、备份 JSON 含全部表且 `users` 无 `password_hash`、`system.backup` 审计、媒体 bucket `kl-album-media` 无 `backups/` 对象。
- **账号自助修改**：`PATCH /api/auth/account` 改名称、改邮箱（旧邮箱 401 / 新邮箱 200 / 重复 409）、改密码（旧密码 401 / 新密码 200 / 当前 session 仍有效）、错误/缺失 `current_password`、弱密码、platform 与 owner 均可用、审计不含密码。
- **聚合相册 tgall**：`GET /api/admin/system-config` 默认 `tgall { enabled:true, has_password:false }` / `telegram_channel { channel_id:'' }`（不回传明文密码）；`PATCH` 校验 `tgall_password`（4 位，留空表示不修改）与 `tg_channel_id`（`@username` / 数字 ID）；改密后旧密码 403 / 新密码解锁 200；`tgall_enabled=false` 时公开 `GET /api/public/tgall` 403 `disabled`；未配置频道测试 400 `channel_not_configured`；频道测试成功/失败（mock Telegram API）与 `setChatMenuButton` 菜单按钮 payload；审计 `system_config.update`（只记字段名）、`telegram.channel_test`、`telegram.menu`。

---

## 注册开通与总控后台（M2）

### 注册流程

1. 官网 `/signup`（SPA shell，由 Worker 返回 `/app/index.html`）填写店名、联系人、WhatsApp、邮箱、密码，可选 slug；输入 slug 时实时调 `GET /api/signup/check-slug?slug=`。
2. `POST /api/signup` 校验（失败 `400 validation_failed` + `fields`；邮箱/slug 冲突 `409 email_taken` / `slug_taken`；同 IP 5 次/小时限流）。
3. 单事务创建：`tenant`（`plan=pro`、`status=trial`、14 天试用、`route_status=pending`）+ `owner` 账号 + `shop_settings`（店名、WhatsApp、`lang=zh,en`、`theme=dark`；不创建默认分类）+ 默认渠道（`S`=WhatsApp 群、`X`=小红书）+ 审计 `tenant.signup`。
4. 自动登录（KV session + `kl_session` Cookie）。
5. 子域名路由开通：有 `CF_API_TOKEN` 时调用 Cloudflare API 添加精确路由 `{slug}.welotg.com/*` → `kl-album-api`（成功或已存在 → `route_status=active`；失败 → `failed` + `route_error`，不阻塞注册）；无 token 保持 `pending`。
6. 通知：通过 Telegram 机器人给平台绑定（`telegram_bindings.tenant_id = ''` 且 `status = 'active'`）发送「🎉 新店注册」通知（`waitUntil`，失败只记日志）；有 `RESEND_API_KEY` 时仍会异步发送欢迎邮件（可选）。
7. 响应 `201 { tenant, album_url, admin_url, route_status }`，前端跳转 `/app/`。

### 总控后台入口

- 页面：`https://p.welotg.com/admin`（`/admin`、`/admin/*` 与 `/signup` 由 Worker 返回后台 SPA shell；页面由 SAAS-8 前端实现）。
- 登录：与商家后台共用 `POST /api/auth/login`（平台管理员 `admin@klalbum.my`，`role=platform`，`tenant/plan` 为 `null`）。
- API：`/api/admin/*`（需 platform 角色，非 platform `403 forbidden`，所有写操作写 `audit_logs`）：`stats`、`tenants`（列表/详情/PATCH/suspend/resume/extend-trial/impersonate/provision-route/domain）、`plans`、`leads`、`audit`。详见 [docs/api.md](docs/api.md) §6。
- 代登录：`POST /api/admin/tenants/:id/impersonate` 为租户 owner 创建带 `impersonatedBy` 的 session 并写 Cookie；`GET /api/auth/me` 返回 `impersonated: true` 与 `impersonated_by`；`POST /api/auth/logout` 清 KV + Cookie。

### 总控「系统配置」与 Basic Auth 后台门禁

- 页面：总控后台「审计日志」下方「系统配置」（`/admin/system`），配置 `GET/PATCH /api/admin/system-config`。
- 规则：先配置访问账号（3–32 位字母数字 `._-`）和访问密码（3–64 位）并保存，再开启「开启 Basic Auth」；密码留空表示不修改已保存密码；首次开启前必须先设密码（否则 `400 password_required`）。
- 生效：配置存于 `platform_settings`（`basic_auth_username` / `basic_auth_password_hash` / `basic_auth_enabled`）。**生产环境强制开启（fail-closed）**：即使未配置账号密码或读取配置失败也会拦截（忽略开关关闭）；本地 `wrangler dev` 由开关控制。生效时 `/admin`、`/admin/*`、`/api/admin`、`/api/admin/*` 需 `Authorization: Basic`，否则 401 + `WWW-Authenticate: Basic realm="Sakura Album Admin", charset="UTF-8"`；`/api/auth/*`、`/api/telegram/webhook`、`/app/*` 不受影响。用于阻断蜘蛛等对 `/admin/` 的访问。
- **忘记 Basic Auth 密码时恢复**：生产环境 fail-closed，删除配置不能解除拦截。任选其一：
  1. 临时在 `wrangler.toml` `[vars]` 增加 `ENVIRONMENT = "development"` 重新部署 → 进入总控「系统配置」页设置账号密码 → 移除该变量重新部署。
  2. 用 `node scripts/hash-password.mjs '<新密码>'` 生成哈希，写入 `platform_settings`：
     ```bash
     npx wrangler --profile account-b d1 execute kl-album --remote --command "INSERT INTO platform_settings (key, value, updated_at) VALUES ('basic_auth_username','<用户名>',datetime('now')),('basic_auth_password_hash','<哈希>',datetime('now')),('basic_auth_enabled','1',datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
     ```
  本地（非生产环境）仍可删除配置解除：`npx wrangler d1 execute kl-album --local --command "DELETE FROM platform_settings WHERE key LIKE 'basic_auth%'"`。

### 聚合相册 tgall（第一期）

- **页面**：`https://photo.welotg.com/tgall`（`apps/web/src/site/TgallPage.tsx`，H5 手机优先、官网红色系）。未解锁显示密码门（「樱花相册 · 今日在岗」+ 4 位密码 + 数字键盘 + 错误提示 + 锁定倒计时）；解锁后显示区域筛选胶囊（全部 + 各区域）与店铺卡片（店名、区域、在岗人数、最多 3 张缩略图、红色「查看相册」按钮 → `https://{slug}.welotg.com`）；空态「暂无店铺」；`document.title = "今日在岗 · 樱花相册"`。
- **访问密码**：默认 `1234`，存于 `platform_settings.tgall_password`（总控「系统配置 → 聚合相册 tgall」可改；接口只返回 `has_password`，不回显明文，总控页输入框留空保存表示不修改）；`tgall_enabled = '0'` 关闭聚合页（公开接口 403 `disabled`，页面显示「聚合页已关闭」）。Cookie `kl_tgall` + KV `tgall:<token>` TTL 12 小时；同 IP 错 3 次锁 10 分钟（失败计数 D1 `rate_limits` 键 `tgallfail:<ip>`，锁定时间戳 KV `tgatellock:<ip>`）。
- **公开接口**：`GET /api/public/tgall/gate`、`POST /api/public/tgall/unlock`、`GET /api/public/tgall`（注册在 `/:slug` 路由之前；`tgall` 已加入 `RESERVED_SLUGS`）。只列 `status IN ('active','trial')` 且 `shop_settings.listed = 1` 的店铺；`on_duty` 为 `active = 1 AND status != 'off'` 的技师数；`thumbnails` 取前 3 个有图/视频封面的在岗技师首个 `mediaUrl`；排序 `on_duty` 降序再按店名。
- **商家后台**：店铺信息页新增「区域 / 商圈」（`area`，≤30 字，可空）与「加入聚合曝光」开关（`listed` 0/1，所有套餐可开启）；`GET/PATCH /api/app/shop` 与 `GET /api/public/:slug` 同步返回 `area` / `listed`。
- **总控「系统配置」**：Basic Auth 卡片下新增「聚合相册 tgall」（启用聚合页开关 + 4 位访问密码（已设置时显示「已设置」徽标，留空保存只改开关）+ 保存）与「Telegram 频道」（频道 ID `@yourchannel` 或 `-100...`、保存、发送测试消息、设置机器人菜单按钮（今日在岗））。对应 `POST /api/admin/telegram/channel/test`（未配置频道 400 `channel_not_configured`；返回 `{ ok, description }`）与 `POST /api/admin/telegram/menu`（`setChatMenuButton` web_app `https://photo.welotg.com/tgall`）；审计 `telegram.channel_test` / `telegram.menu`。使用前先把机器人设为频道管理员。
- **机器人**：私聊 `/start` 回复带 inline_keyboard 按钮「今日在岗」（web_app 打开 `https://photo.welotg.com/tgall`）；群聊不带按钮。
- **迁移**：`migrations/0011_tgall.sql`（`shop_settings.area TEXT`、`shop_settings.listed INTEGER NOT NULL DEFAULT 0`）；`seed.sql` 的 demo 店铺设置 `area = '武吉免登'`、`listed = 1`。线上 demo 需执行 `UPDATE shop_settings SET area='武吉免登', listed=1 WHERE tenant_id='tn_demo'`。

## M3 后端功能（Cron / 计费 / 线索 / 自定义域名 / Telegram 绑定 / 账号）

### Cron 定时任务（`0 * * * *` 每小时访问聚合 + `0 18 * * *` = 每天 02:00 MYT）

实现位于 `workers/api/src/lib/cron.ts`，由 `workers/api/src/index.ts` 的 `scheduled` 按 `controller.cron` 分流：

- **每小时（`0 * * * *`）**：`runHourly` 按日期从 `visits` 重算 `visit_daily`（`home_pv` / `detail_pv` / `uv`，`INSERT OR REPLACE`，幂等），并删除 30 天前（保留含今日 30 天）的 `visits` 明细；输出 `[cron] hourly summary: ...`。
- **每日（`0 18 * * *`）**：`runScheduled` 执行以下任务，输出 `[cron] scheduled summary: ...`：

1. **到期提醒（7 / 3 / 1 天）**：`status IN ('trial','active')` 的租户，按 MYT 日历日计算距到期天数（trial 取 `trial_ends_at ?? period_ends_at`，active 取 `period_ends_at`）；`daysLeft ∈ {7,3,1}` 时给平台绑定发送 `⏰ 到期提醒：{name}（{slug}）将于 {YYYY-MM-DD} 到期（剩余 N 天，当前套餐 {plan}）`，给该租户绑定发送商家文案 `⏰ 到期提醒：您的相册「{name}」将于 {YYYY-MM-DD} 到期（剩余 N 天），请及时续费以免影响展示。`（平台/商家文案分开，不混发）；KV 去重 key `remind:{tenantId}:{YYYY-MM-DD}:{days}`（TTL 30 天）；写审计 `reminder.sent`。
2. **宽限期后自动停用**：`到期时间 + 3 天宽限 < now` 且 `status IN ('trial','active')` → `status = 'suspended'`，写审计 `tenant.auto_suspend`，通知平台绑定 `⛔ 已自动停用：{name}（{slug}），到期日 {YYYY-MM-DD}，宽限期已过`，通知租户绑定 `⛔ 相册已暂停：您的相册「{name}」已于 {YYYY-MM-DD} 到期且宽限期已过，已自动暂停展示。续费后请联系平台恢复。`。
3. **每日备份到私有 R2 bucket**：导出全部表（`tenants`、`users`（不含 `password_hash`）、`zones`、`staff`、`media`、`shop_settings`、`channels`、`plans`、`invoices`、`leads`、`audit_logs`、`telegram_chats`、`telegram_bindings`）到独立私有 bucket `kl-album-backup`（绑定 `BACKUP_BUCKET`，未连接自定义域、r2.dev 关闭）的 `backups/kl-album-YYYY-MM-DD.json`（`Content-Type: application/json`，`Cache-Control: private, no-store`，每表 `LIMIT/OFFSET` 分批；配置 `BACKUP_ENCRYPTION_KEY` 时内容为 AES-256-GCM 密文）；保留最近 7 个日期对象，删除更早的；写审计 `system.backup`（`tenant_id = NULL`，detail 含 key / size / counts / deleted）。媒体 bucket `kl-album-media`（`pimg.welotg.com`）不再存放备份。

本地验证：`npm run smoke:m3`（自动启动 `wrangler dev --test-scheduled` 并触发 `/__scheduled`）。生产环境由 Cloudflare Cron Trigger 自动触发，无需手动操作。

### 总控发票

- `GET /api/admin/invoices?status=&tenant_id=&page=`：分页 20，列表项含 `tenant_name` / `tenant_slug` / `cycle`，并返回全站未付款数量 `unpaid_count`（总控导航「发票管理」红点用）。
- `GET /api/admin/invoices/unpaid-count`：轻量返回 `{ unpaid_count }`。
- `POST /api/admin/invoices/:id/mark-paid`：body `{ method?: "bank_transfer"|"duitnow"|"stripe"|"cash" }`（默认 `bank_transfer`）；仅 `unpaid` 可标记（否则 409 `invalid_state`）；设 `paid` / `paid_at` / `method`，按 `cycle` 从 `max(tenant.period_ends_at, now)` 延长租户 `period_ends_at` 并置 `status = 'active'`（月末收敛）；写审计 `invoice.mark_paid`；返回 `{ invoice, tenant }`。
- `POST /api/admin/invoices/:id/void`：仅 `unpaid` 可作废 → `void`；写审计 `invoice.void`；返回 `{ invoice }`。
- 商家 `POST /api/app/billing/renew` 现在会把 `cycle`（`month` / `year`）写入发票，并给平台绑定推送新订单通知（`🧾 新订单：{租户名}（{slug}）续费{月付|年付} {金额} USDT，账单编号 {id}，请到总控确认收款`），不推给商家绑定。

### 官网线索

`POST /api/leads`（公开）：`{ shop_name, contact, phone?, email?, message? }`；校验必填与长度；同 IP 5 次/小时限流；写入 `leads`（`status = 'new'`）；通过 `waitUntil` 给平台绑定发送 `📩 新线索：{shop_name}｜{contact}｜{phone||'-'}｜{message||'-'}`；返回 `201 { ok: true }`。

### 自定义域名（Cloudflare for SaaS）

- **商家后台自助（旗舰版，`plans.custom_domain = 1`）**：商家后台「店铺信息」→「自定义域名」卡片。非旗舰版显示锁定态「旗舰版可用」；旗舰版输入自己的域名（如 `album.yourshop.com`）点「绑定」即可自动创建 Cloudflare Custom Hostname，页面展示 CNAME 指引（`<自定义域名>` → `p.welotg.com`）与状态（`pending` 待解析 / `active` 已生效 / `manual_required` 需人工处理），支持「刷新状态」与「移除」。对应接口 `GET/POST/DELETE /api/app/domain`（详见 [docs/api.md](docs/api.md) §3.7）：`GET` 返回 `{ allowed, custom_domain, custom_hostname_status, ssl_status?, cname_target, guidance? }` 并在有 `custom_hostname_id` 时刷新 CF 状态；`POST` 仅 owner、非旗舰版 `403 plan_not_allowed`、校验域名（小写、含点、非 `*.welotg.com`、非通配符、唯一）、每租户限流 10 次/小时（KV `rl:domain:<tenantId>`）、CF 失败仍保存域名并返回 `{ ok: false, manual_required: true, error, guidance }`；`DELETE` 仅 owner，尽力删除 CF custom hostname 并清空字段。绑定/移除写审计 `tenant.domain` / `tenant.domain_remove`（`user_id` 为商家账号）。
- `POST /api/admin/tenants/:id/domain`（总控）：校验域名（小写、含点、非 `*.welotg.com`、非通配符、唯一）；调用 CF API `POST /zones/{CF_ZONE_ID}/custom_hostnames`（`ssl: { method: "http", type: "dv" }`）；成功保存 `custom_domain` / `custom_hostname_id` / `custom_hostname_status`；失败（token 无权限 / 未开通 SaaS / 网络错误）仍保存 `custom_domain`，`custom_hostname_status = 'manual_required'`，返回 200 `{ ok: false, manual_required: true, error, guidance }`；写审计 `tenant.domain`。与商家端点共用 `workers/api/src/lib/domain.ts`。
- `GET /api/admin/tenants/:id/domain/status`：有 `custom_hostname_id` 时调 CF API 刷新状态并返回 `{ custom_domain, custom_hostname_status, ssl_status?, verification? }`；失败返回已存状态。
- `DELETE /api/admin/tenants/:id/domain`：尽力调 CF API 删除 custom hostname（失败忽略）→ 清空字段；写审计 `tenant.domain_remove`。
- `GET /api/public/resolve?host=<hostname>`：按 `custom_domain` 查租户 → `{ slug }` 或 `404 { error: "not_found" }`（供相册前端在自定义域名下解析 slug；`*.welotg.com` 子域名不需要）。

#### Cloudflare for SaaS 手动前置步骤（一次性，需在 Cloudflare 控制台操作）

1. **开通 Cloudflare for SaaS**：账号 B → 域名 `welotg.com` → **SSL/TLS → Custom Hostnames**（或 Edge Certificates → Cloudflare for SaaS），按提示启用（前 100 个 custom hostname 免费；可能需要绑定付款方式）。
2. **设置 Fallback Origin**：在 Custom Hostnames 页面把 Fallback Origin 设为指向本 Worker 的回退源主机名（例如 `p.welotg.com` 或专门的 `custom-origin.welotg.com`，需为已代理的 DNS 记录并路由到 `kl-album-api` Worker；推荐在 zone 里加一条已代理的 `custom-origin.welotg.com` 记录 + 精确 Worker 路由 `custom-origin.welotg.com/*` → `kl-album-api`，再把 Fallback Origin 设为 `custom-origin.welotg.com`）。**不要加 `*.welotg.com/*` 泛路由**。
3. **API Token 权限**：`CF_API_TOKEN` 除现有的 Zone → Workers Routes → Edit 外，还需 `Zone → SSL and Certificates → Edit`（或 Custom Hostnames 编辑权限，范围 `welotg.com`），否则 `POST domain` 会降级为 `manual_required`。
4. **商家侧 DNS**：商家在自己的域名商处为自定义域名添加 CNAME 指向 Fallback Origin `p.welotg.com`（商家后台卡片会显示 `<自定义域名> → p.welotg.com` 指引），等待 Cloudflare 自动签发证书（状态从 `pending` → `active`）。
5. **验证**：商家后台「店铺信息 → 自定义域名」绑定（或总控 `POST /api/admin/tenants/:id/domain`）→ 点「刷新状态」（或 `GET .../domain/status`）查看 `custom_hostname_status` / `ssl_status`；相册前端在自定义域名下调用 `GET /api/public/resolve?host=<hostname>` 取 slug。若返回 `manual_required`，按 `guidance` 完成上述 1–3 步后重试。

### 商家 Telegram 绑定（M3 追加）

- 绑定表 `telegram_bindings`（`migrations/0005_telegram_bindings.sql`）：`tenant_id = ''` 为平台管理员订阅（旧 `telegram_chats` 行已迁入），其他值为商家租户绑定；`UNIQUE(tenant_id, chat_id)`。
- 商家后台接口（详见 docs/api.md §3.6）：`GET /api/app/telegram`（`configured` / `bot_username`（getMe 缓存 KV 1 天）/ `bindings`）、`POST /api/app/telegram/bind-link`（生成 24 字节 hex token 存 KV `tg:bind:<token>` TTL 600s，返回 `https://t.me/<bot>?start=<token>`）、`POST /api/app/telegram/bind`（手动 chat id，先发测试消息成功才绑定，失败 `400 telegram_send_failed`）、`DELETE /api/app/telegram/bindings/:chatId`、`POST /api/app/telegram/test`（`{ sent }`）。写操作仅 owner。
- Webhook：`/start`（无参数）→ 平台绑定 + 回复「✅ 相册通知机器人正常运转」；`/start <token>` → 校验 KV token 并绑定租户，回复「✅ 已绑定「{tenant.name}」相册通知：到期提醒、新举报会推送到这里。发送 /unbind 可解除绑定。」；无效/过期 → 「绑定链接已过期，请回到商家后台重新获取。」；`/unbind` → 删除该 chat 的所有租户绑定，回复「已解除相册通知绑定。」/「当前没有绑定。」；`/status` 平台概况。
- 通知路由：平台通知（新注册、官网新线索、新举报、到期提醒、自动停用）→ 平台绑定；租户通知（本店到期提醒、自动停用、本店相册新举报、商家测试消息）→ 该租户绑定；举报同时通知平台与租户。
- 失败计数：发送成功 → `fail_count = 0`、`last_ok_at = now`；失败 → `fail_count + 1`、`last_error = description`，**`fail_count >= 3` → `status = 'unbound'`、`unbound_at = now`，之后不再发送**（商家后台显示「未绑定」）；未配置 token 时不计失败次数。
- 总控 `GET /api/admin/telegram` 的 `chats` 改为平台绑定（含 `status` / `fail_count` / `last_error` / `last_ok_at` / `unbound_at`）；`setup` / `test` / `DELETE chats/:chatId` 逻辑不变（只操作平台绑定）。

### 账号自助修改

`PATCH /api/auth/account`（任何已登录用户，platform 与商家通用）：`{ name?, email?, current_password, new_password? }`；`current_password` 必填并校验（错误 `400 wrong_password`）；改邮箱校验格式与唯一（重复 `409 email_taken`）；`new_password` ≥ 8 位含字母和数字；更新 `users` 并写审计 `user.account_update`（detail 只记录改了哪些字段，不含密码）；改密码后当前 session 保持有效；返回 `{ user }`。

---

## 环境变量与 Secrets

`wrangler.toml` 的 `[vars]`（非敏感，已提交）：

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `MEDIA_BASE_URL` | `https://pimg.welotg.com` | 媒体 URL 基址（空则用相对 `/media/`） |
| `CF_ZONE_ID` | `d3817b2dfc1885116930e8e6a8680450` | zone `welotg.com` |
| `CF_ACCOUNT_ID` | `3d939a560ce8ddc37027cc40eef08fc2` | 账号 B |
| `CF_WORKER_NAME` | `kl-album-api` | 路由指向的 Worker 脚本名 |
| `CF_API_BASE` | `https://api.cloudflare.com/client/v4` | Cloudflare API 基址（本地 smoke 可覆盖为 mock） |
| `APP_BASE_URL` | `https://p.welotg.com` | 商家后台/总控基址（欢迎邮件与注册响应） |
| `ALBUM_BASE_DOMAIN` | `welotg.com` | 相册子域名根域（`{slug}.welotg.com`） |
| `MAIL_FROM` | `KL Album <noreply@welotg.com>` | Resend 发件人 |
| `TELEGRAM_API_BASE` | `https://api.telegram.org` | Telegram Bot API 基址（本地 smoke 可覆盖为 mock） |

Secrets（**不写进仓库**，用 `wrangler secret put` 写入账号 B；本地开发放 `.dev.vars`，已被 `.gitignore` 忽略）：

```bash
# 生产（账号 B）
wrangler --profile account-b secret put CF_API_TOKEN   # 权限：Zone → Workers Routes → Edit + Zone → SSL and Certificates → Edit（自定义域名 Custom Hostnames，范围 welotg.com）；缺少后者时域名绑定降级为 manual_required
wrangler --profile account-b secret put TELEGRAM_TZ_BOT_KEY   # @BotFather 的 bot token（用户已在 Cloudflare 控制台添加，不要覆盖）
wrangler --profile account-b secret put TELEGRAM_WEBHOOK_SECRET # 可选；设置后 webhook 校验 X-Telegram-Bot-Api-Secret-Token
wrangler --profile account-b secret put RESEND_API_KEY # 可选；不配则不发欢迎邮件（通知走 Telegram）

# 本地（可选，创建 .dev.vars，不要提交）
# CF_API_TOKEN=...
# TELEGRAM_TZ_BOT_KEY=...
# TELEGRAM_WEBHOOK_SECRET=...
# RESEND_API_KEY=...
```

- `CF_API_TOKEN` 缺失时：注册保持 `route_status=pending`，可在总控调用 `POST /api/admin/tenants/:id/provision-route` 重试（无 token 时仍为 `pending`）。
- `TELEGRAM_TZ_BOT_KEY` 缺失时：webhook 仍返回 200 但不发消息，总控 `GET /api/admin/telegram` 返回 `configured:false`，`setup` 返回 `400 telegram_not_configured`。
- `RESEND_API_KEY` 缺失或发送失败：只记日志，不影响注册。
- 本地 smoke 用命令行 `--var` 注入 `CF_API_BASE` / `CF_API_TOKEN` / `TELEGRAM_API_BASE` / `TELEGRAM_TZ_BOT_KEY`（见 `npm run dev:api:m2`、`npm run dev:api:telegram`），不需要真实凭据。

## Cloudflare 资源

`wrangler.toml` 已绑定账号 B（`account_id = 3d939a560ce8ddc37027cc40eef08fc2`）：

- D1：`kl-album` → `10da7a79-2b3d-4617-a6c5-c693f02b7886`
- KV：`kl-album-kv` → `f18d38104567490fa405fa989f802fdc`
- R2：`kl-album-media`（已建；自定义域 `pimg.welotg.com` 已连接，`[vars] MEDIA_BASE_URL = "https://pimg.welotg.com"`；本地 `wrangler dev` 使用本地模拟 R2，`MEDIA_BASE_URL` 为空时媒体走相对路径 `/media/<key>`）
- R2（备份，私有）：`kl-album-backup`（绑定 `BACKUP_BUCKET`；无自定义域、r2.dev 公开访问关闭，仅 Worker 的 Cron 读写；每日备份写入 `backups/kl-album-YYYY-MM-DD.json`）
- Cron：`0 * * * *`（每小时访问统计聚合 + 30 天明细清理）、`0 18 * * *`（每天 02:00 MYT 到期提醒 / 自动停用 / 每日备份到 R2，见上文「Cron 定时任务」）
- Worker 路由（zone `welotg.com`，精确路由）：`demo.welotg.com/*`、`p.welotg.com/*` → `kl-album-api`；`[assets]` 托管根 `dist/`，`run_worker_first` 为 `/`、`/api`、`/api/*`、`/media/*`、`/app`、`/app/*`、`/admin`、`/admin/*`、`/signup`、`/__scheduled`（最后一项用于本地 `wrangler dev --test-scheduled`，生产环境该路径仍回退到 SPA shell）。
- M2 起注册新租户时自动调用 Cloudflare API 添加精确路由 `{slug}.welotg.com/*` → `kl-album-api`（`route_status` 记录在 `tenants` 表；失败可在总控 `provision-route` 重试）。

> 本机 wrangler 当前激活 profile 为 `account-b`；如需显式指定：`wrangler --profile account-b <命令>`。不要使用账号 A 的资源。

## 部署（Cloudflare 账号 B）

首次部署或迁移后：

```bash
npm run db:migrate:remote   # 远程 D1 建表（migrations/[0-9]*.sql）
npm run db:seed:remote      # 写入演示租户 demo（幂等）
npm run deploy              # 构建前端 + wrangler --profile account-b deploy
```

Worker 路由（zone `welotg.com`，精确路由，**不要加 `*.welotg.com/*` 泛路由**）：

- `demo.welotg.com/*` → `kl-album-api`（相册，按 Host 解析 slug）
- `p.welotg.com/*` → `kl-album-api`（`/` 302 到 `/app/`；`/app/*` 商家后台；`/{slug}` 相册路径兜底）
- `photo.welotg.com/*` → `kl-album-api`（官网静态预渲染页 `/site/*`、`/robots.txt`、`/sitemap.xml`、`/tgall` 聚合页）

线上地址：

| 用途 | 地址 |
| --- | --- |
| 相册（子域名） | https://demo.welotg.com/ |
| 相册（路径兜底） | https://p.welotg.com/demo |
| 商家后台 | https://p.welotg.com/app/ |
| 总控后台 | https://p.welotg.com/admin |
| 注册页 | https://p.welotg.com/signup |
| 聚合页 tgall | https://photo.welotg.com/tgall |
| API 示例 | https://p.welotg.com/api/public/demo |

> `wrangler.toml` 已设置 `workers_dev = false` 与 `preview_urls = false`：不使用 `*.workers.dev` 域名与预览 URL，只通过自定义域名（`p.welotg.com` / `{slug}.welotg.com`）访问。Telegram webhook 与 `APP_BASE_URL` 均使用 `https://p.welotg.com`。

> 新增租户时，Worker 在注册流程中通过 Cloudflare API 为 `{slug}.welotg.com/*` 添加指向 `kl-album-api` 的精确 Worker 路由（`*.welotg.com` A 记录已代理泛解析）；若自动开通失败，可在总控租户详情点「重新开通路由」或调用 `POST /api/admin/tenants/:id/provision-route`。**不要添加 `*.welotg.com/*` 泛路由**（会劫持现有子域名）。

### 官网 SEO 与静态预渲染（photo.welotg.com）

官网（`apps/web/src/site/*`）在 `npm run build` 时做静态预渲染，不再只返回空 SPA shell：

- `vite build` 生成客户端资源；`vite build --ssr src/site/entry-server.tsx --outDir dist-ssr` 生成 SSR 入口；`scripts/prerender-site.mjs` 渲染 12 个静态页面（中文 + 英文）+ `404.html` + `robots.txt` + `sitemap.xml` 到 `apps/web/dist/pages/`。
- `scripts/assemble-dist.mjs` 把 `apps/web/dist/pages/` 复制到 `dist/site/`，把 `robots.txt` / `sitemap.xml` 复制到 `dist/` 根目录；`apps/web/dist/site/` 仍是公开图片（`/app/site/*.jpg`），两者不要混淆。
- Worker 对 `photo.welotg.com` 的官网路由从 `dist/site/` 返回预渲染 HTML：`/`、`/pricing`、`/cases`、`/faq`、`/privacy`、`/terms`，以及英文 `/en`、`/en/pricing`、`/en/cases`、`/en/faq`、`/en/privacy`、`/en/terms`；`/robots.txt`、`/sitemap.xml` 分别返回 `dist/site/robots.txt`、`dist/site/sitemap.xml`；未知路径返回 `404.html`（HTTP 404）。
- 尾斜杠 301：`photo.welotg.com` 上除 `/` 与 `/app`、`/admin`、`/signup`、`/api`、`/media` 保留路径外，带尾斜杠的 GET/HEAD（如 `/pricing/`、`/en/`、`/tgall/`）301 到无斜杠地址并保留查询串。
- 缓存：带 hash 的静态资源（`/app/assets/*`、`/assets/*`）返回 `Cache-Control: public, max-age=31536000, immutable`；官网图片（`/app/site/*`、`/app/logo.webp`、`/app/logo.png`、`/app/og-image.png`、`/app/favicon.ico` 等）缓存 7 天；`robots.txt` / `sitemap.xml` 缓存 1 小时；HTML 保持 `public, max-age=0, must-revalidate`。
- 性能：首页首屏主图 `/app/site/staff-1.jpg` 在 `<head>` 中唯一 `<link rel="preload" as="image" fetchpriority="high">`，对应 `<img>` 带 `fetchpriority="high"`；其余图片（logo、staff-2/3、案例图、页脚 logo）均 `loading="lazy"`，其余页面不 preload；React 19 SSR 自动注入的图片 preload 已在 `entry-server.tsx` 中剥离。官网页头/页脚用 `/app/logo.webp`（256×256，约 10 KB），`/app/logo.png`（256×256，约 22 KB）保留给 favicon / apple-touch-icon / PWA manifest / 二维码海报；`og-image.png`（1200×630，约 93 KB，调色板 PNG）小于 100 KB。
- 营销页 JS 拆分：`main.tsx` 按官网/后台模式动态 import，官网访客只加载官网 chunk（React + 路由 + site 页面），商家后台/总控页面在独立 chunk 中按需加载。
- 标题/描述长度：`prerender-site.mjs` 构建时校验全部 12 个页面实际输出的字符数，超限直接构建失败——中文 `title` 10–30 字、`description` 40–78 字；英文 `title` 15–60 字符、`description` 70–155 字符。
- `robots.txt` 在 `Disallow: /app/` 之外显式 `Allow: /app/assets/`、`/app/site/`、`/app/logo.webp`、`/app/logo.png`、`/app/og-image.png`、`/app/favicon.ico`（长路径优先，放行官网渲染所需静态资源）；`sitemap.xml` 的 `lastmod` 取各页面相关源码文件的最近一次 git 提交日期，不再输出 `priority` / `changefreq`。
- `/app/index.html`（商家后台 / 总控 / 注册 / tgall 的 shell）带 `noindex,nofollow`；`/tgall` 仍走 app shell，不参与官网收录。
- 每个预渲染页面包含独立的 `<title>`、`description`、`keywords`、`canonical`、`hreflang`（`zh-CN` / `en` / `x-default`）、Open Graph / Twitter 卡片，以及 JSON-LD（`Organization`、`WebSite`、`SoftwareApplication`、`FAQPage`、`BreadcrumbList`）。客户端路由切换时由 `apps/web/src/site/seo.ts` 的 `applySeo()` 同步更新 head。
- 英文页面使用独立 URL（`/en/...`），语言切换直接跳转对应 URL，不再只依赖 `localStorage`。
- 本地验证：`npm run build` 后 `npx wrangler dev --port 8787 --ip 127.0.0.1`，用 `curl -H "Host: photo.welotg.com" http://127.0.0.1:8787/pricing` 查看预渲染 HTML。
- Cloudflare 的 Managed robots.txt 会在源站 robots.txt 前追加 Content Signals 内容；我们的 `Sitemap: https://photo.welotg.com/sitemap.xml` 会出现在后面。若需去掉托管段，可在 Cloudflare 控制台 `welotg.com` → Security → Settings →「Manage your robots.txt」关闭。
- Google Sites 版本物料包在 `../googlewebsite/`（`README.md` 有逐步操作说明、`pages/` 文案、`embed/` 嵌入代码、`assets/` 图片）。主站 `frame-ancestors 'none'`，Google Sites 不要用 iframe 直接嵌主站，使用物料包里的自包含 HTML 嵌入代码。

### Telegram 通知机器人

平台通知与商家通知统一通过 Telegram 机器人发送，绑定存 `telegram_bindings`（`migrations/0005_telegram_bindings.sql`；`tenant_id = ''` 为平台订阅，旧 `telegram_chats` 行已迁入，旧表保留但不再使用）。商家可在自己后台绑定本店 Telegram（见上文「商家 Telegram 绑定」）。

- **Bot Token**：Worker 机密 `TELEGRAM_TZ_BOT_KEY`（用户已在 Cloudflare 控制台添加，不要覆盖；本地用 `--var` / `.dev.vars`）。
- **Webhook 地址**：`https://p.welotg.com/api/telegram/webhook`（`POST /api/telegram/webhook`，公开；若配置 `TELEGRAM_WEBHOOK_SECRET` 则校验 `X-Telegram-Bot-Api-Secret-Token`；始终快速返回 `200 {ok:true}`，发送用 `waitUntil`）。
- **平台订阅**：在 Telegram 里给机器人发送 `/start` → 回复 `✅ 相册通知机器人正常运转` + chat id 与手动绑定说明（私聊附带「今日在岗」web_app 按钮，打开 `https://photo.welotg.com/tgall`）；`/status` 查看平台概况（租户总数/活跃/试用中/新线索数）；其他文本回复帮助。
- **商家绑定**：`/start <token>`（token 由商家后台 `POST /api/app/telegram/bind-link` 生成，KV TTL 10 分钟）→ 绑定该租户并回复「✅ 已绑定「{tenant.name}」相册通知：到期提醒、新举报会推送到这里。发送 /unbind 可解除绑定。」；无效/过期回复「绑定链接已过期，请回到商家后台重新获取。」；`/unbind` 解除该 chat 的所有租户绑定。
- **设置 Webhook**：部署后由平台管理员调用 `POST /api/admin/telegram/setup`（或总控页面按钮），会调 Telegram `setWebhook`（`url = {APP_BASE_URL}/api/telegram/webhook`、`allowed_updates:["message"]`、有 secret 时带 `secret_token`）。
- **总控接口**（仅 platform，写操作写审计）：`GET /api/admin/telegram`（configured / webhook 信息 / 平台绑定 chats，含 status/fail_count/last_error）、`POST /api/admin/telegram/setup`、`POST /api/admin/telegram/test`（给平台 active 绑定发测试消息，返回 `{sent}`）、`POST /api/admin/telegram/channel/test`（向配置的频道发测试消息，返回 `{ok, description}`；未配置频道 400 `channel_not_configured`）、`POST /api/admin/telegram/menu`（设置机器人菜单按钮「今日在岗」web_app，返回 `{ok, description}`）、`DELETE /api/admin/telegram/chats/:chatId`（只删平台绑定）。详见 [docs/api.md](docs/api.md) §7。
- **通知内容**：注册成功 → `🎉 新店注册`（店名/相册地址/联系人/套餐，平台）；官网线索 → `📩 新线索：...`（平台）；公开举报 → `🚩 新举报`（平台 + 该租户）；Cron 到期提醒 → `⏰ 到期提醒：...`（平台 + 该租户）；自动停用 → `⛔ 已自动停用：...`（平台 + 该租户）。无 token 或发送失败只记日志，不影响主流程。
- **发送失败自动解绑**：通过绑定发送失败累计 3 次 → `status = 'unbound'`、`unbound_at = now`，之后不再发送；商家后台 `GET /api/app/telegram` 显示 `unbound`（「未绑定」）。

### 媒体域名（pimg.welotg.com）

- R2 桶 `kl-album-media` 已连接自定义域 `pimg.welotg.com`（在 Cloudflare 控制台 R2 → 桶 → Settings → Custom Domains 连接）。
- `wrangler.toml` 的 `[vars] MEDIA_BASE_URL = "https://pimg.welotg.com"`：接口返回的媒体 url 为 `https://pimg.welotg.com/<r2_key>`（如 `https://pimg.welotg.com/t/tn_demo/s/st_a01/<ULID>.png`）。
- 本地开发或未配置时 `MEDIA_BASE_URL = ""`，媒体 url 为相对路径 `/media/<r2_key>`；Worker 的 `/media/*` 路由始终保留作为兜底（`https://p.welotg.com/media/<r2_key>` 也可读取）。
- 修改 `MEDIA_BASE_URL` 后需重新 `npm run deploy`；若 `pimg.welotg.com` 尚未连接，请保持空值，避免图片 404。
- 备份不在 `kl-album-media` 中：每日备份写入独立私有 bucket `kl-album-backup`（`BACKUP_BUCKET`），`pimg.welotg.com/backups/*` 与 `/media/backups/*` 均返回 404。

## 安全要点

- 密码：PBKDF2-SHA256 100000 次（Web Crypto），16 字节随机 salt，常量时间比较；格式 `pbkdf2$100000$<salt_b64>$<hash_b64>`。
- Session：随机 32 字节 token，KV `sess:<token>` TTL 7 天；Cookie `kl_session` 为 `HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`，仅 https 加 `Secure`。
- 所有租户数据 SQL 强制带 `tenant_id`（取自 session）。
- 写操作 CSRF Origin 校验；登录限流 5 次/分钟/IP+邮箱；注册 5 次/小时/IP；`check-slug` 20 次/分钟/IP；举报/统计接口按 IP 限流。
- 总控 `/api/admin/*` 仅 `platform` 角色可访问；所有写操作写 `audit_logs`（操作人、租户、动作、变更字段）；代登录 session 在 KV 中记录 `impersonatedBy`，`/api/auth/me` 返回 `impersonated: true`，退出即清 KV + Cookie。
- 注册/总控的 `CF_API_TOKEN`、`TELEGRAM_TZ_BOT_KEY`、`TELEGRAM_WEBHOOK_SECRET`、`RESEND_API_KEY` 只通过 `wrangler secret` / `.dev.vars` 注入，不写入仓库。
- Telegram webhook 可选校验 `X-Telegram-Bot-Api-Secret-Token`；bot token 只出现在发往 Telegram API 的 URL 中，不写日志、不返回给前端（`GET /api/admin/telegram` 只返回 `configured` 布尔值）。
- 上传校验 MIME + 大小；R2 key 使用随机 ULID，不暴露原始文件名。
- 不记录密码 / token；响应带 `X-Content-Type-Options: nosniff`、`Referrer-Policy`。
