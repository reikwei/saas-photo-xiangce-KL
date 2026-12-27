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
│        ├─ routes/     # public / auth / app / media / admin(占位) / signup(占位)
│        ├─ middleware/ # auth / tenant / role / rateLimit / csrf / security
│        └─ lib/        # password / session / plans / tenant / time / validate
├─ packages/
│  └─ shared/           # 类型、zod 校验、套餐定义、常量、effectiveStatus、ULID
├─ migrations/
│  ├─ 0001_init.sql     # D1 表结构 + 索引
│  └─ seed.sql          # 演示租户 tn_demo（可重复执行）
├─ scripts/
│  ├─ assemble-dist.mjs # 合并前端产物到根 dist/（缺失时写占位页）
│  ├─ hash-password.mjs # 生成 PBKDF2 密码哈希（与 Worker 校验一致）
│  └─ smoke.mjs         # 本地接口 smoke 测试（fetch + 断言）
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

演示数据：3 个分区（A区 / S区 / T区）、10 名技师（A01–A03、S01–S04、T01–T03；状态含 free / busy / wait / off，3 名可外出）、店铺设置、渠道（S / X）、三档套餐（basic / pro / multi）。

## 脚本说明

| 命令 | 说明 |
| --- | --- |
| `npm run dev:api` | 启动本地 Worker（127.0.0.1:8787）；`predev:api` 会先执行 `assemble-dist` |
| `npm run dev:album` | 启动相册 H5 Vite dev server（5173） |
| `npm run dev:web` | 启动商家后台 Vite dev server（5174，base `/app/`） |
| `npm run build` | 构建 `apps/album` 与 `apps/web`，并合并到根 `dist/`（`dist/index.html` + `dist/app/`） |
| `npm run typecheck` | 对所有 workspace 执行 `tsc --noEmit` |
| `npm run db:migrate:local` | 对本地 D1 应用迁移（`migrations/[0-9]*.sql`） |
| `npm run db:seed:local` | 对本地 D1 执行 `migrations/seed.sql`（幂等） |
| `npm run db:migrate:remote` | 对账号 B 远程 D1 `kl-album` 应用迁移（`--profile account-b`） |
| `npm run db:seed:remote` | 对账号 B 远程 D1 执行 `migrations/seed.sql`（幂等） |
| `npm run smoke` | 对已启动的本地服务跑接口 smoke（会重置并恢复演示数据） |
| `npm run hash-password -- <密码>` | 生成 `pbkdf2$100000$<salt_b64>$<hash_b64>` |
| `npm run deploy` | `build` + `wrangler --profile account-b deploy`（部署到账号 B） |

### 本地 smoke

```bash
# 终端 1
npm run dev:api
# 终端 2
npm run smoke
```

`scripts/smoke.mjs` 覆盖：公共接口（店铺 / 技师列表 / 分页 / 筛选 / 状态缓存 / 举报 / 统计）、停用与到期宽限、登录（错密码 / 限流 / 禁用账号 / 平台账号）、`/api/auth/me`、技师 CRUD 与状态切换（busy / add_minutes / 到点回 free / reset-free / 软删除）、分区 CRUD 与配额、店铺信息、团队账号与权限、账单与续费、媒体上传 / 读取 / Range / 配额 / 删除、CSRF、停用租户只读、静态资源与 SPA 回退、登出。脚本通过 `node:sqlite` 直接读写本地 D1 来重置 seed 与构造到期/过期场景，结束时恢复 seed。

## Cloudflare 资源

`wrangler.toml` 已绑定账号 B（`account_id = 3d939a560ce8ddc37027cc40eef08fc2`）：

- D1：`kl-album` → `10da7a79-2b3d-4617-a6c5-c693f02b7886`
- KV：`kl-album-kv` → `f18d38104567490fa405fa989f802fdc`
- R2：`kl-album-media`（已建；自定义域 `pimg.welotg.com` 已连接，`[vars] MEDIA_BASE_URL = "https://pimg.welotg.com"`；本地 `wrangler dev` 使用本地模拟 R2，`MEDIA_BASE_URL` 为空时媒体走相对路径 `/media/<key>`）
- Cron：`0 18 * * *`（每天 02:00 MYT，M1 为占位 `scheduled` 处理器）
- Worker 路由（zone `welotg.com`，精确路由）：`demo.welotg.com/*`、`p.welotg.com/*` → `kl-album-api`；`[assets]` 托管根 `dist/`，`run_worker_first` 为 `/`、`/api`、`/api/*`、`/media/*`、`/app`、`/app/*`。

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

线上地址：

| 用途 | 地址 |
| --- | --- |
| 相册（子域名） | https://demo.welotg.com/ |
| 相册（路径兜底） | https://p.welotg.com/demo |
| 商家后台 | https://p.welotg.com/app/ |
| Worker 直连（workers.dev） | https://kl-album-api.welotelegram.workers.dev/ |
| API 示例 | https://kl-album-api.welotelegram.workers.dev/api/public/demo |

> 新增租户时，在 zone `welotg.com` 为 `{slug}.welotg.com/*` 添加指向 `kl-album-api` 的精确 Worker 路由（`*.welotg.com` A 记录已代理泛解析）。

### 媒体域名（pimg.welotg.com）

- R2 桶 `kl-album-media` 已连接自定义域 `pimg.welotg.com`（在 Cloudflare 控制台 R2 → 桶 → Settings → Custom Domains 连接）。
- `wrangler.toml` 的 `[vars] MEDIA_BASE_URL = "https://pimg.welotg.com"`：接口返回的媒体 url 为 `https://pimg.welotg.com/<r2_key>`（如 `https://pimg.welotg.com/t/tn_demo/s/st_a01/<ULID>.png`）。
- 本地开发或未配置时 `MEDIA_BASE_URL = ""`，媒体 url 为相对路径 `/media/<r2_key>`；Worker 的 `/media/*` 路由始终保留作为兜底（`https://p.welotg.com/media/<r2_key>` 也可读取）。
- 修改 `MEDIA_BASE_URL` 后需重新 `npm run deploy`；若 `pimg.welotg.com` 尚未连接，请保持空值，避免图片 404。

## 安全要点

- 密码：PBKDF2-SHA256 100000 次（Web Crypto），16 字节随机 salt，常量时间比较；格式 `pbkdf2$100000$<salt_b64>$<hash_b64>`。
- Session：随机 32 字节 token，KV `sess:<token>` TTL 7 天；Cookie `kl_session` 为 `HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`，仅 https 加 `Secure`。
- 所有租户数据 SQL 强制带 `tenant_id`（取自 session）。
- 写操作 CSRF Origin 校验；登录限流 5 次/分钟/IP+邮箱；举报/统计接口按 IP 限流。
- 上传校验 MIME + 大小；R2 key 使用随机 ULID，不暴露原始文件名。
- 不记录密码 / token；响应带 `X-Content-Type-Options: nosniff`、`Referrer-Policy`。
