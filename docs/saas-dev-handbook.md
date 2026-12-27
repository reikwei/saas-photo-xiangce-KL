# 吉隆坡商家相册 SaaS 开发手册

> 版本 v1 · 2026-12 · 面向：独立开发者（1 人）· 技术栈：Cloudflare（Workers + D1 + KV + R2 + Pages）
> 目标市场：吉隆坡华人养生 / 按摩 / 足浴店（1–3 家店，10–30 名技师）

---

## 1. 产品定位

**一句话**：给吉隆坡养生按摩店用的「今日在岗相册」SaaS——手机打开即用，后台 3 分钟录完技师，客人实时看到谁空闲，WhatsApp 一键联系，中英双语。

**为什么做 SaaS 而不是继续接定制**
- 独立定制报价 RM 3,500–5,800，客户决策重、交付重、不能复用。
- SaaS 基础版 RM 99/月（RM 990/年），客户首年支出只有定制的 1/4–1/6，决策门槛低。
- 一套代码服务 N 家店，边际成本≈0；标杆客户跑通后可直接拿案例去谈下一家。

**核心卖点（对外话术）**
1. 3 分钟上线：注册 → 录技师 → 发链接，不用等开发。
2. 实时在岗：空闲 / 上钟 / 等待一目了然，到点自动回空闲。
3. 客人不用装 App：微信 / WhatsApp 里点开就能看。
4. 中英双语 + WhatsApp 一键联系，本地客人也看得懂。
5. 月付无压力，随时可停。

**不做的事（v1 范围外）**
- 不做在线支付 / 预约排钟 / 会员系统（v2 再考虑）。
- 不做 App，不做小程序。
- 不做成人内容，文案与图片按正规养生按摩规范。

---

## 2. 四个端（产品矩阵）

```mermaid
flowchart LR
    subgraph 平台方
      A[官网<br/>www.yourdomain.com]
      B[总控后台<br/>admin.yourdomain.com]
    end
    subgraph 商家
      C[商家后台<br/>app.yourdomain.com]
      D[商家相册<br/>slug.yourdomain.com]
    end
    A -->|注册试用| C
    B -->|开通/停用/套餐| C
    C -->|发布| D
    D -->|客人浏览/WhatsApp| E((客人))
```

| 端 | 地址 | 使用者 | 核心职责 |
| --- | --- | --- | --- |
| 官网 | `www.yourdomain.com` | 潜在客户 | 介绍、价格、案例、FAQ、注册试用、登录入口 |
| 总控后台 | `admin.yourdomain.com` | 你（平台管理员） | 租户管理、套餐/到期、审核下架、线索、平台数据 |
| 商家后台 | `app.yourdomain.com` | 店长 / 前台 / 技师 | 技师管理、状态切换、分区、店铺信息、账号、账单 |
| 商家相册 | `slug.yourdomain.com` 或自定义域名 | 客人（只读） | 分区导航、技师卡片、状态徽章、详情、WhatsApp 联系 |

---

## 3. 角色与权限

| 角色 | 归属 | 能做什么 |
| --- | --- | --- |
| 平台管理员 `platform` | 平台 | 所有租户、套餐、停用/恢复、代登录、审核、线索、审计日志 |
| 店长 `owner` | 租户 | 本店全部功能 + 团队账号 + 账单 + 店铺设置 |
| 前台 `frontdesk` | 租户 | 技师增删改、状态切换、分区、查看用量；不能改账单/团队 |
| 技师 `staff` | 租户 | 仅自己的「开工 / 下钟 / 加钟」（专业版起） |
| 访客 | 公开 | 只读相册 |

**隔离原则**：所有租户数据查询必须带 `tenant_id`；平台管理员走独立路由 `/api/admin/*` 并写审计日志。

---

## 4. 页面清单与路由

### 4.1 官网（静态，Pages）
- `/` 首页：Hero（"3 分钟上线你的技师相册"）+ 功能 3 列 + 价格表 + 案例 + FAQ + CTA
- `/pricing` 价格
- `/cases` 案例（标杆店截图 + 一句话评价）
- `/faq` 常见问题
- `/signup` 免费试用注册（14 天，无需信用卡）
- `/login` 登录（跳商家后台）
- `/privacy`、`/terms` 隐私政策、服务条款

### 4.2 总控后台
- `/admin` 登录
- `/admin` 概览：租户数、试用中、活跃、本月到期、收入
- `/admin/tenants` 租户列表（搜索、状态筛选、到期日、用量）
- `/admin/tenants/:id` 租户详情：套餐、用量、账号、相册预览、停用/恢复、延长试用、代登录
- `/admin/plans` 套餐配置
- `/admin/leads` 官网线索
- `/admin/audit` 审计日志

### 4.3 商家后台
- `/app/login`
- `/app` 今日概览：在岗 / 上钟 / 空闲人数、快捷状态切换、资料完善度、到期提醒
- `/app/staff` 技师列表（卡片 + 状态切换 + 排序）
- `/app/staff/new`、`/app/staff/:id` 技师编辑（编号、姓名、分区、简介、照片/视频、可外出）
- `/app/zones` 分区管理
- `/app/shop` 店铺信息（店名、地址、地图链接、WhatsApp、营业时间、主题、水印）
- `/app/team` 团队账号（店长 / 前台 / 技师）
- `/app/billing` 套餐与账单（当前套餐、到期日、续费方式、发票记录）
- `/app/settings` 相册设置（渠道码、双语开关、举报入口）

### 4.4 商家相册（公开 H5）
- `/{slug}` 或 `{slug}.yourdomain.com`，支持 `?chan=S` 渠道参数
- 顶部 sticky：店名 + 分区 tabs（全部 / A区 / S区 / T区…）+「可外出」筛选
- 2 列卡片网格：4:5 封面（图/视频封面）+ 编号 + 状态徽章
- 点击卡片 → 底部抽屉：大图轮播 / 视频、简介、WhatsApp 按钮
- 底部：「已看完全部今日在岗技师」
- 状态徽章：空闲（绿）、上钟（红，可显示剩余分钟）、等待（黄）、休息（灰）
- 轮询：60 秒一次，页面切后台暂停，切回立即刷新
- 停用/到期：显示「该相册暂停服务」页

---

## 5. 数据模型（D1 / SQLite）

```sql
CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,          -- 相册地址
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'basic', -- basic | pro | multi
  status TEXT NOT NULL DEFAULT 'trial', -- trial | active | suspended | cancelled
  trial_ends_at TEXT,
  period_ends_at TEXT,
  custom_domain TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,                     -- NULL = 平台管理员
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT,
  role TEXT NOT NULL,                 -- platform | owner | frontdesk | staff
  staff_id TEXT,                      -- role=staff 时关联 staff.id
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE zones (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE staff (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  code TEXT NOT NULL,                 -- S08
  name TEXT,
  zone_id TEXT,
  bio TEXT,
  status TEXT NOT NULL DEFAULT 'free', -- free | busy | wait | off
  end_time TEXT,                      -- ISO8601，busy 时有效
  outcall INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(tenant_id, code)
);

CREATE TABLE media (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  type TEXT NOT NULL,                 -- image | video
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE shop_settings (
  tenant_id TEXT PRIMARY KEY,
  shop_name TEXT NOT NULL,
  address TEXT,
  map_url TEXT,
  whatsapp TEXT,                      -- 60xxxxxxxxx
  hours TEXT,
  theme TEXT DEFAULT 'dark',
  watermark INTEGER DEFAULT 0,
  lang TEXT DEFAULT 'zh,en',
  updated_at TEXT
);

CREATE TABLE channels (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  UNIQUE(tenant_id, code)
);

CREATE TABLE plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_month INTEGER NOT NULL,       -- RM
  price_year INTEGER NOT NULL,
  staff_max INTEGER NOT NULL,
  photo_max INTEGER NOT NULL,
  video_max INTEGER NOT NULL,
  zone_max INTEGER NOT NULL,
  custom_domain INTEGER NOT NULL DEFAULT 0,
  staff_portal INTEGER NOT NULL DEFAULT 0,
  languages TEXT NOT NULL DEFAULT 'zh,en'
);

CREATE TABLE invoices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid', -- unpaid | paid | void
  method TEXT,                        -- bank_transfer | duitnow | stripe
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE leads (
  id TEXT PRIMARY KEY,
  shop_name TEXT NOT NULL,
  contact TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'new', -- new | contacted | converted | lost
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  user_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

**索引**：`staff(tenant_id, active, sort)`、`media(tenant_id, staff_id, sort)`、`users(tenant_id)`、`invoices(tenant_id, status)`。

---

## 6. 技术架构

```mermaid
flowchart TB
    U[浏览器 / WhatsApp 内置浏览器] --> CF[Cloudflare 边缘]
    CF --> P[Pages<br/>官网 + 商家后台 SPA]
    CF --> W[Workers API<br/>Hono]
    W --> D1[(D1 主库)]
    W --> KV[(KV 会话/缓存)]
    W --> R2[(R2 图片视频)]
    W --> C[Cache API<br/>状态接口 10–15s]
    CRON[Cron Trigger<br/>到期检查/备份] --> W
    R[Resend 邮件] --- W
```

**选型**
- 后端：**Hono**（Workers 上最顺手的框架）+ D1 + R2 + KV
- 前端：React + Vite + Tailwind（官网与商家后台同一 SPA，部署 Pages）；相册页用轻量 Preact / 原生，首屏 < 2s
- 路由：主域 + `*.yourdomain.com` 泛解析 → Workers；按 `Host` 解析 slug；自定义域名用 **Cloudflare for SaaS**（Custom Hostnames，前 100 个免费）
- 鉴权：邮箱 + 密码（PBKDF2 via Web Crypto），session 存 KV + HttpOnly Secure Cookie，7 天过期
- 上传：前端压缩（图片 ≤ 5MB、视频 ≤ 20MB / 30 秒）→ Worker 签发上传 → R2；读取走 Worker + Cache API
- 定时：Cron Trigger 每天 02:00 检查到期、发提醒、导出 D1 备份到 R2
- 邮件：Resend 免费 100 封/天（注册验证、到期提醒）
- 监控：Cloudflare Analytics + 自建 `audit_logs` / error 表；UptimeRobot 免费监控

**状态自动回空闲（核心逻辑）**
```ts
function effectiveStatus(s: Staff, now = Date.now()) {
  if (s.status === 'busy' && s.end_time && now >= Date.parse(s.end_time)) return 'free';
  return s.status;
}
```
- 读时计算即可，无需定时任务；Cron 可选用于统计。
- 上钟时写 `end_time = now + 分钟数`；加钟改 `end_time`；提前下钟置 `free`。

**轮询与缓存**
- 相册页每 60 秒 `GET /api/public/:slug/status`；`document.visibilityState === 'hidden'` 时暂停
- Worker 用 Cache API 缓存该响应 10–15 秒（key 含 slug），10 家店日请求量可压到 1 万以内
- 状态接口只返回 `{id, status, end_time}` 数组，体积小

---

## 7. 核心流程

### 7.1 注册开通（官网 → 商家后台）
1. `/signup` 填：店名、联系人、WhatsApp、邮箱、密码
2. 后端创建 `tenant`（status=trial，14 天）+ `owner` 账号 + 默认分区「A区」+ 默认 `shop_settings`
3. 生成 slug（店名拼音/随机 6 位，冲突加后缀）
4. 发欢迎邮件（含后台地址、相册地址、3 步引导）
5. 首次登录进入引导：填店铺信息 → 加分区 → 加技师 → 预览相册

### 7.2 状态流转
```
空闲 free ──点「上钟」选时长──▶ 上钟 busy（写 end_time）──到点──▶ 空闲 free
   ▲                              │ 提前下钟 / 加钟
   └────────── 等待 wait ◀────────┘
休息 off（下架/不在岗，不显示在相册）
```
- 后台卡片上直接点状态 → 弹时长（30 / 45 / 60 / 90 / 自定义）→ 确认
- 支持「全部空闲」一键重置

### 7.3 到期与续费
- 到期前 7 / 3 / 1 天：邮件 + 后台横幅提醒
- 到期后 3 天宽限（相册正常，后台提示续费）
- 宽限期后 `suspended`：相册显示「暂停服务」，后台只读
- 续费：后台点「续费」生成 invoice → 线下转账 / DuitNow → 你在总控标记已付 → 延长 `period_ends_at`

### 7.4 内容审核与下架
- 总控后台可预览任意租户相册，一键「下架 / 停用」
- 相册页底部「举报」入口 → 写 `leads` 或独立表
- 敏感词扫描（店名/简介）可后置

### 7.5 自定义域名（专业版）
1. 商家后台填域名 → 显示 CNAME 目标 `custom.yourdomain.com`
2. 商家在域名商处加 CNAME
3. 你在总控点「验证并绑定」→ Cloudflare for SaaS 添加 custom hostname → 自动签发证书

---

## 8. 套餐与定价（MYR）

| | 基础 Basic | 专业 Pro | 多门店 Multi |
| --- | --- | --- | --- |
| 月付 | RM 99 | RM 199 | RM 399 |
| 年付（送 1 个月） | RM 990 | RM 1,990 | RM 3,990 |
| 技师数 | 15 | 40 | 100 |
| 照片 / 人 | 5 | 10 | 10 |
| 视频 / 人 | — | 3 条 | 5 条 |
| 分区数 | 3 | 8 | 不限 |
| 自定义域名 | — | ✓ | ✓ |
| 技师自助端 | — | ✓ | ✓ |
| 语言 | 中 / 英 | 中 / 英 | 中 / 英 / 马来 |
| 门店数 | 1 | 1 | 3 |

- **开通费 RM 300**：含代录 10 名技师、30 分钟远程培训、WhatsApp 支持群
- **免费试用 14 天**：全功能，无需信用卡
- **标杆客户**：前 1–2 家免费或半价（换案例授权 + 一句话评价 + 允许截图）
- **锚点话术**：「独立定制 RM 3,500–5,800，SaaS 首年 RM 990 起，还包维护和更新」

---

## 9. API 设计（REST）

**公共（无需登录）**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/public/:slug` | 店铺信息 + 分区 + 套餐允许的语言 |
| GET | `/api/public/:slug/staff?zone=&outcall=&page=` | 技师列表（分页 20） |
| GET | `/api/public/:slug/status` | 状态数组（Cache 10–15s） |
| POST | `/api/public/:slug/report` | 举报 |
| POST | `/api/public/:slug/track` | 访问统计（可选） |

**认证**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 邮箱 + 密码 → session cookie |
| POST | `/api/auth/logout` | 登出 |
| GET | `/api/auth/me` | 当前用户 + 租户 + 套餐 |

**商家后台（需登录，强制 tenant_id）**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET / POST | `/api/app/staff` | 列表 / 新增（校验配额） |
| PATCH / DELETE | `/api/app/staff/:id` | 编辑 / 下架 |
| POST | `/api/app/staff/:id/status` | `{status, minutes}` 切换状态 |
| POST | `/api/app/staff/:id/media` | 上传（返回 R2 key） |
| DELETE | `/api/app/media/:id` | 删除媒体 |
| GET / PATCH | `/api/app/shop` | 店铺信息 |
| GET / POST / PATCH / DELETE | `/api/app/zones` | 分区 |
| GET / POST / PATCH | `/api/app/team` | 团队账号 |
| GET | `/api/app/billing` | 套餐、到期、发票 |
| POST | `/api/app/billing/renew` | 生成续费 invoice |

**总控后台（platform 角色）**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/stats` | 平台概览 |
| GET | `/api/admin/tenants` | 租户列表（搜索/筛选/分页） |
| GET / PATCH | `/api/admin/tenants/:id` | 详情 / 改套餐、状态、到期日 |
| POST | `/api/admin/tenants/:id/impersonate` | 代登录（写审计） |
| POST | `/api/admin/tenants/:id/domain` | 绑定自定义域名 |
| GET / POST / PATCH | `/api/admin/plans` | 套餐 |
| GET / PATCH | `/api/admin/leads` | 线索 |
| GET | `/api/admin/audit` | 审计日志 |

**注册**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/signup` | 创建租户 + 店长 + 发邮件 |

---

## 10. 目录结构（monorepo）

```
kl-album/
  apps/
    web/            # 官网 + 商家后台 + 总控后台（React + Vite + Tailwind → Pages）
    album/          # 相册 H5（Preact/原生，独立构建 → Pages 或 Worker 渲染）
  workers/
    api/            # Hono API（Workers）
      src/routes/   # public / auth / app / admin / signup
      src/middleware/ # auth、tenant、quota、rateLimit
  packages/
    shared/         # 类型、校验（zod）、常量、套餐定义
  migrations/       # D1 SQL 迁移（0001_init.sql …）
  docs/             # 本手册、隐私政策、授权书模板
  wrangler.toml
```

**wrangler 关键配置**
```toml
name = "kl-album-api"
main = "workers/api/src/index.ts"
compatibility_date = "2026-12-01"

[[d1_databases]]
binding = "DB"
database_name = "kl-album"
database_id = "<id>"

[[kv_namespaces]]
binding = "KV"
id = "<id>"

[[r2_buckets]]
binding = "R2"
bucket_name = "kl-album-media"

[triggers]
crons = ["0 18 * * *"]   # 每天 02:00 MYT 检查到期/备份

routes = [
  { pattern = "api.yourdomain.com/*", custom_domain = true },
  { pattern = "*.yourdomain.com/*", custom_domain = true }
]
```

---

## 11. 开发里程碑（1 人，业余时间约 3–4 周）

### M0 准备（1–2 天）
- [ ] 买域名（.com，Cloudflare Registrar 成本价约 RM 45–55/年）
- [ ] Cloudflare 账号：创建 D1、KV、R2、Pages、Workers
- [ ] GitHub 仓库 + 本地 wrangler 登录
- [ ] （可选）SSM Enterprise 注册 RM 30–60/年，方便开票和 .com.my

### M1 单租户 MVP（5–7 天）——先给标杆店用
- [ ] D1 schema + migration + seed（1 个租户、3 个分区、10 个技师）
- [ ] 相册 H5：分区导航、卡片网格、状态徽章、详情抽屉、分页、轮询
- [ ] 商家后台：登录、技师 CRUD、状态切换、照片上传 R2、店铺信息
- [ ] 验收：手机打开相册能看到状态变化；后台改状态 60 秒内相册更新

### M2 多租户 + 总控（4–6 天）
- [ ] 所有查询加 tenant_id；子域名/路径路由解析 slug
- [ ] 注册开通流程（signup → 自动建租户 → 欢迎邮件）
- [ ] 总控后台：租户列表、详情、停用/恢复、延长试用、代登录、套餐配置
- [ ] 配额校验（技师数、照片数、视频数、分区数）
- [ ] 验收：新注册一家店 3 分钟内能上线相册；停用后相册显示暂停页

### M3 官网 + 计费 + 打磨（3–5 天）
- [ ] 官网：首页、价格、案例、FAQ、注册、登录、隐私/条款
- [ ] 到期提醒（7/3/1 天）、宽限期、续费 invoice
- [ ] 中英双语、WhatsApp 按钮、Google Maps、PWA manifest
- [ ] 自定义域名（Cloudflare for SaaS）
- [ ] 备份 Cron、noindex、举报入口
- [ ] 验收：从官网注册到付费续费全流程走通

### M4 上线运营（持续）
- [ ] 标杆店案例页（截图 + 评价）
- [ ] 推广：KL 华人区扫街（Bukit Bintang / Puchong / Cheras / Sri Petaling / Kepong）、小红书、Facebook 群、微信朋友圈
- [ ] 收集反馈，按周迭代

---

## 12. 安全与合规

**技术安全**
- 密码 PBKDF2（Web Crypto，10 万次迭代）；session HttpOnly + Secure + SameSite=Lax
- 所有写操作校验同源 / CSRF token；所有租户查询强制 `tenant_id`
- 上传校验 MIME + 大小（图 ≤ 5MB，视频 ≤ 20MB）；R2 key 用随机 ULID，不暴露原始文件名
- 登录限流：同 IP / 同邮箱 5 次/分钟；公开接口按 IP 限流
- 备份：每日 `wrangler d1 export` 到 R2，保留 7 天

**内容与法律（马来西亚）**
- 文案用「今日在岗 / 技师介绍 / 预约」，禁止暗示性措辞与暴露图片
- 技师照片需本人书面同意（PDPA 2010）；收集客户资料要有隐私声明
- 相册页加「举报」入口；总控可一键下架
- 开票用 SSM 注册号；营业额未到 SST 门槛不用注册 SST
- 隐私政策、服务条款放官网底部

---

## 13. 成本与收入测算

**固定成本（月）**
| 项目 | 费用 |
| --- | --- |
| 域名（.com） | RM 45–55/年 |
| Cloudflare 免费版（Workers/D1/KV/R2/Pages） | RM 0 |
| Workers Paid（3–5 家付费后上） | $5/月 ≈ RM 22 |
| Resend 邮件 | 免费 100 封/天 |
| **合计** | **< RM 30/月** |

**10 家客户收入（示例：5 基础 + 5 专业）**
- 年付：5 × RM 990 + 5 × RM 1,990 = **RM 14,900/年**
- 开通费：10 × RM 300 = RM 3,000（一次性）
- 成本 < RM 400/年，毛利 > 97%

**免费额度提醒**
- Workers 10 万请求/天（全账号共享）→ 轮询 60s + 状态接口缓存 15s
- KV 免费 1,000 写/天 → 只存 session，不存状态
- R2 10GB → 照片够用；视频多时留意，超出 $0.015/GB/月

---

## 14. 上线检查清单

- [ ] 域名、泛解析、SSL、自定义域名
- [ ] D1 migration 已跑、seed 已清
- [ ] R2 bucket 权限正确（不公开列目录）
- [ ] Cron 到期检查 + 备份已开
- [ ] 相册页 noindex、举报入口、隐私/条款页
- [ ] WhatsApp 链接格式 `https://wa.me/60xxxxxxxxx`
- [ ] 中英双语切换正常
- [ ] 移动端 375px / 414px 适配、首屏 < 2s
- [ ] 停用页、404 页、到期提醒邮件
- [ ] 总控代登录写审计日志
- [ ] 标杆店案例页上线

---

## 15. 附：对外报价话术（可直接用）

> 「我们做的是订阅制，不用一次性花几千块开发。基础版 RM 99/月，年付 RM 990（送一个月），包含技师相册、后台管理、实时在岗状态、WhatsApp 联系、中英双语，我们负责部署和维护。前 14 天免费试用，满意再付。独立开发一套同样的要 RM 3,500–5,800，还不含后续维护。」
