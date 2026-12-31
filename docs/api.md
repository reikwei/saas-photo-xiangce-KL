# API 契约（M1 + M2 + M3）

> 实现位置：`workers/api/src`，类型与校验：`packages/shared/src`。
> 本地地址：`http://127.0.0.1:8787`（`npm run dev:api`）；前端 Vite dev server 通过代理访问同源 `/api`、`/media`。
> 所有接口返回 JSON（`Content-Type: application/json; charset=UTF-8`），媒体读取除外。
> M2 新增：注册开通（`/api/signup`、`/api/signup/check-slug`）、总控后台（`/api/admin/*`）、代登录（`/api/auth/me` 的 `impersonated`）、`/admin` 与 `/signup` SPA shell。
> M3 新增：Cron（到期提醒 7/3/1 天、宽限期后自动停用、每日备份到 R2 保留 7 天）、总控发票（列表 / 标记已付 / 作废）、官网线索 `POST /api/leads`、自定义域名（Cloudflare for SaaS + `GET /api/public/resolve`）、账号自助修改 `PATCH /api/auth/account`、商家 Telegram 绑定（`/api/app/telegram/*`、`/start <token>`、`/unbind`、发送失败 3 次自动解绑）。
> 聚合相册 tgall 新增：公开接口 `GET /api/public/tgall/gate`、`POST /api/public/tgall/unlock`、`GET /api/public/tgall`；总控 `system-config` 增加 `tgall` / `telegram_channel` 字段；`POST /api/admin/telegram/channel/test`、`POST /api/admin/telegram/menu`；商家 `PATCH /api/app/shop` 增加 `area` / `listed`；机器人 `/start` 私聊回复带「今日在岗」web_app 按钮。
> 分类/联系方式更新（SAAS-49）：注册不再创建默认「A区」分区；「分区」对外文案统一改名「分类」（API 字段仍为 `zone` / `zone_id` / `zone_max`）；`PATCH /api/app/shop` 增加 `wechat` / `qq`（migration `0013_shop_wechat_qq.sql`），`GET /api/public/:slug` 返回 `shop.wechat` / `shop.qq`、`zones[].staff_count` 与 `has_outcall`。
> 访问统计新增（SAAS-46）：相册上报 `POST /api/public/:slug/visit`（`home_view` / `detail_view`，sendBeacon，同 IP 同小时去重，`kl_staff=1` 商家标记 cookie 排除）；商家后台 `GET /api/app/visits`（今日实时 + 累计 / 15 天趋势 / 近 15 天技师 Top10，历史部分用 Cache API 缓存 1 小时）；每小时 Cron 聚合 `visits` → `visit_daily` 并清理 30 天前明细；登录/注册/代登录写 `kl_staff=1`（生产 `Domain=.welotg.com`）。

## 通用约定

- **错误格式**：`{ "error": "<code>" }`，部分错误附带 `resource` 或 `issues`：
  - `400 { error: "invalid_request", issues?: [{ path, message }] }` 请求体/参数校验失败（M1 接口与 `/api/admin/*`）
  - `400 { error: "validation_failed", fields: { ... } }` 注册校验失败（`POST /api/signup`，字段级错误码见 §5）
  - `400 { error: "captcha_invalid" }` 注册验证码缺失、错误、过期或已使用（`POST /api/signup`）
  - `401 { error: "unauthorized" }` 未登录或 session 失效（`/api/auth/me`、`/api/app/*`、`/api/admin/*`）
  - `401 { error: "basic_auth_required" }` 总控后台 Basic Auth 门禁生效时缺少/错误的 `Authorization: Basic` 凭据（`/api/admin/*`；`/admin` HTML 返回 401 文本，均带 `WWW-Authenticate: Basic realm="Sakura Album Admin", charset="UTF-8"`）
  - `401 { error: "invalid_credentials" }` 登录邮箱或密码错误
  - `403 { error: "forbidden" }` 角色无权限（`/api/app/*` 仅 `owner` / `frontdesk`；团队写操作与续费仅 `owner`；`/api/admin/*` 仅 `platform`）
  - `403 { error: "account_disabled" }` 账号被禁用（`users.active = 0`）
  - `403 { error: "tenant_suspended" }` 租户停用/取消/到期超过 3 天宽限时的写操作
  - `403 { error: "csrf_failed" }` 写操作 Origin 校验失败
  - `403 { error: "quota_exceeded", resource: "staff" | "photo" | "video" | "zone" }` 超出套餐配额
  - `404 { error: "not_found" }` 资源不存在（含未知 `/api/*` 路由）
  - `404 { error: "owner_not_found" }` 代登录时该租户没有可用的 `owner` 账号
  - `409 { error: "code_exists" }` 技师编号重复；`409 { error: "email_exists" }` 邮箱已存在
  - `400 { error: "telegram_not_configured" }` 未配置 `TELEGRAM_TZ_BOT_KEY` 时调用 `POST /api/admin/telegram/setup`
  - `400 { error: "channel_not_configured" }` 未配置 `tg_channel_id` 时调用 `POST /api/admin/telegram/channel/test`
  - `401 { error: "locked" }` 聚合页未解锁调用 `GET /api/public/tgall`；`403 { error: "disabled" }` 聚合页已关闭（`tgall_enabled = '0'`）
  - `400 { error: "password_required" }` 开启 Basic Auth 时尚未保存密码且本次未传 `password`；`400 { error: "username_required" }` 开启时尚未保存账号
  - `409 { error: "email_taken" }` 注册邮箱已被占用；`409 { error: "slug_taken" }` 注册 slug 已被占用；`409 { error: "domain_taken" }` 自定义域名已被其他租户占用
  - `409 { error: "invalid_state" }` 发票不是 `unpaid` 时调用 `mark-paid` / `void`
  - `400 { error: "wrong_password" }` `PATCH /api/auth/account` 的 `current_password` 校验失败（不用 401，避免前端误判为登录失效）
  - `400 { error: "telegram_send_failed", description }` 商家手动绑定 Telegram 时测试消息发送失败（如用户未先给机器人发 `/start`、被拉黑）
  - `503 { error: "telegram_unavailable" }` 无法获取机器人用户名（`getMe` 失败或未配置 token）时生成绑定链接
  - `413 { error: "file_too_large" }` 图片 > 5MB 或视频 > 20MB
  - `415 { error: "unsupported_type" }` 不支持的 MIME 类型
  - `429 { error: "rate_limited" }` 触发限流
  - `500 { error: "internal_error" }` 未捕获异常
- **认证**：登录成功写 Cookie `kl_session=<token>; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`（仅 https 请求追加 `Secure`）。session 存 KV `sess:<token>`（TTL 7 天）。前端同源请求需带 `credentials: "include"`（同源 fetch 默认 `same-origin` 即可）。
- **CSRF**：所有非 GET/HEAD/OPTIONS 的 `/api/*` 请求，若带 `Origin` 头，则 `Origin` 的 host 必须等于请求 `Host`；非生产环境（`ENVIRONMENT !== "production"`，本地按 hostname 为 `localhost` / `127.0.0.1` 判定）额外允许 `Origin` 为 `localhost` / `127.0.0.1`（任意端口）。无 `Origin` 的请求（curl / 服务端调用）放行。失败返回 `403 csrf_failed`。
- **安全响应头**：Worker 处理的响应带 `X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`。
- **租户状态**：`isTenantSuspended(tenant)` 为真当且仅当 `status` 为 `suspended` / `cancelled`，或 `status = trial` 且 `trial_ends_at` 已过 3 天宽限，或 `status = active` 且 `period_ends_at` 已过 3 天宽限。停用/到期超宽限时：公开接口返回 `403 suspended`；商家后台 GET 可读、写操作返回 `403 tenant_suspended`；登录仍允许（后台只读）。
- **时间**：`end_time`、`period_ends_at`、`trial_ends_at`、`invoice.period_*` 为 ISO 8601 UTC 字符串（如 `2027-12-31T23:59:59.000Z`）。`created_at` 直接返回 D1 的 `datetime('now')` 格式（`YYYY-MM-DD HH:MM:SS`，UTC）。`effectiveStatus` 同时兼容 ISO 与 SQLite 格式。
- **状态读时计算**：`effectiveStatus(staff, now)`：`status === 'busy'` 且 `end_time` 已到 → 返回 `free`；其余原样返回。所有接口返回的 `status` 均为计算后的值；非 `busy` 时 `end_time` 一律为 `null`。
- **邮箱**：登录与团队创建时邮箱会 `trim` 并转小写存储/比较。
- **分页**：公共技师列表每页 20 条；`page` 非法（< 1 或非数字）按 1 处理。

---

## 1. 公共接口（无需登录）

### 相册访问密码门（公开相册）

客人访问相册需先输入 4 位数字访问密码（默认 `1234`，存于 `shop_settings.gate_password`，商家后台只能修改不能关闭）。

#### GET `/api/public/:slug/gate`

返回密码页所需信息（不含相册内容）。

**200**：`{ "name": "康乐养生馆", "locked": true, "lock_seconds": 0 }`

- `name`：店铺名（密码页标题用）；`locked`：当前浏览器是否已解锁；`lock_seconds`：当前 IP 剩余锁定秒数（未锁定为 0）。
- 错误：`404 not_found`；`403 suspended`。

#### POST `/api/public/:slug/unlock`

Body：`{ "password": "1234" }`

- **200**：`{ "ok": true }`，并设置 Cookie `kl_gate_<slug>=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200`（12 小时，KV 存 `gate:<slug>:<token>`）。
- **403**：`{ "ok": false, "error": "密码错误" }`；同一 IP 连续输错 3 次后锁定 10 分钟：`{ "ok": false, "locked": true, "retry_after": 600, "error": "密码错误次数过多，请稍后再试" }`（锁定期间即使密码正确也返回 403；锁按 IP+slug 维度，KV key `gatelock:<slug>:<ip>`，TTL 600 秒；不做全店维度节流）。
- 错误：`404 not_found`；`403 suspended`。

#### 未解锁时的公开接口

- `GET /api/public/:slug`、`GET /api/public/:slug/staff`、`GET /api/public/:slug/status` 未解锁返回 **401** `{ "error": "locked" }`（在 404/403 检查之后）。
- `POST /api/public/:slug/report`、`POST /api/public/:slug/track`、`GET /api/public/resolve` 不受密码门限制。

### 聚合相册 tgall（公开，`photo.welotg.com/tgall`）

平台聚合页展示已开启「加入聚合曝光」（`shop_settings.listed = 1`）且状态为 `active` / `trial` 的店铺。访问密码存于 `platform_settings.tgall_password`（默认 `1234`，总控可改）；`platform_settings.tgall_enabled = '0'` 时关闭聚合页。`tgall` 已加入 `RESERVED_SLUGS`，租户不能注册该 slug。

#### GET `/api/public/tgall/gate`

**200**：`{ "locked": true, "lock_seconds": 0 }`

- `locked`：当前浏览器是否未解锁（Cookie `kl_tgall` + KV `tgall:<token>`）；`lock_seconds`：当前 IP 剩余锁定秒数（未锁定为 0）。

#### POST `/api/public/tgall/unlock`

Body：`{ "password": "1234" }`

- 与 `tgall_password` 常量时间比较；同一 IP 连续输错 3 次锁定 10 分钟（KV `tgallfail:<ip>` / `tgatellock:<ip>`，TTL 600 秒）。
- **200**：`{ "ok": true }`，并设置 Cookie `kl_tgall=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200`（12 小时，KV 存 `tgall:<token>`，仅 https 追加 `Secure`）。
- **403**：`{ "ok": false, "error": "密码错误" }`；锁定期间：`{ "ok": false, "locked": true, "retry_after": 600, "error": "密码错误次数过多，请稍后再试" }`（即使密码正确也拒绝）。

#### GET `/api/public/tgall`

需先解锁；未解锁 → **401** `{ "error": "locked" }`；`tgall_enabled = '0'` → **403** `{ "error": "disabled" }`。

**200 示例**

```json
{
  "shops": [
    {
      "name": "康乐养生馆",
      "slug": "demo",
      "area": "武吉免登",
      "on_duty": 9,
      "thumbnails": ["https://pimg.welotg.com/..."],
      "album_url": "https://demo.welotg.com"
    }
  ],
  "areas": ["武吉免登"]
}
```

- 只列 `tenants.status IN ('active', 'trial')` 且 `shop_settings.listed = 1` 的租户；`name` 取 `shop_settings.shop_name`（缺失回退 `tenants.name`）；`area` 为 trim 后的区域/商圈（空为 `null`）。
- `on_duty`：该店 `active = 1` 且 `status != 'off'` 的技师数（`busy` 但 `end_time` 已过算空闲仍计入）。
- `thumbnails`：按技师 `sort ASC, code ASC` 取前 3 个有图/视频封面的在岗技师的首个 `mediaUrl`。
- `album_url`：`https://{slug}.{ALBUM_BASE_DOMAIN}`（`lib/cf.ts` `albumUrl`）。
- 排序：`on_duty` 降序，再按店名；`areas` 为去重后的非空区域（按店铺顺序）。

### GET `/api/public/:slug`

返回店铺信息、分类（含各分类在岗技师数）、可外出在岗技师数、套餐允许的语言与租户状态。需先解锁（见上）。

**200 示例**

```json
{
  "shop": {
    "name": "康乐养生馆",
    "slug": "demo",
    "address": "No. 88, Jalan Bukit Bintang, 55100 Kuala Lumpur",
    "map_url": "https://maps.google.com/?q=Bukit+Bintang+Kuala+Lumpur",
    "whatsapp": "60123456789",
    "telegram": "kanglekl",
    "wechat": "kanglekl",
    "qq": "123456789",
    "hours": "10:00 - 02:00",
    "theme": "dark",
    "watermark": 0,
    "watermark_text": null,
    "lang": "zh,en",
    "area": "武吉免登",
    "listed": 1
  },
  "zones": [
    { "id": "zn_a", "name": "A区", "sort": 0, "staff_count": 3 },
    { "id": "zn_s", "name": "S区", "sort": 1, "staff_count": 4 },
    { "id": "zn_t", "name": "T区", "sort": 2, "staff_count": 3 }
  ],
  "has_outcall": true,
  "plan": { "id": "pro", "languages": "zh,en", "photo_max": 5, "video_max": 2 },
  "status": "active"
}
```

- `shop.name` 取 `shop_settings.shop_name`，缺失时回退 `tenants.name`；`theme` 默认 `dark`，`watermark` 默认 `0`，`lang` 默认 `zh,en`；`wechat` / `qq` 默认 `null`。
- `zones[].staff_count`：该分类下 `active = 1` 的技师数；`has_outcall`：全店是否存在 `active = 1` 且 `outcall = 1` 的技师。相册顶部 chips 用它们决定是否显示「全部」「分类」和「可外出」。
- `status` 为租户原始状态（`trial` / `active`）。
- 错误：`404 not_found`（slug 不存在）；`403 suspended`（停用/到期超宽限）。

### GET `/api/public/:slug/staff?zone=<zoneId>&outcall=1&page=1`

只返回 `active = 1` 且 `status != 'off'` 的技师，按 `sort ASC, code ASC` 排序。

**查询参数**
- `zone`：分类 id，精确过滤（可选）
- `outcall`：`1`（或 `true`）只返回可外出技师（可选）
- `page`：页码，默认 1，每页 20

**200 示例**

```json
{
  "items": [
    {
      "id": "st_a01",
      "code": "A01",
      "name": "林小雨",
      "zone_id": "zn_a",
      "zone_name": "A区",
      "bio": "手法轻柔，擅长精油推背与肩颈放松，欢迎预约。",
      "status": "free",
      "end_time": null,
      "outcall": 0,
      "sort": 0,
      "media": [
        { "id": "md_01...", "type": "image", "url": "/media/t/tn_demo/s/st_a01/01....png", "sort": 0 }
      ]
    }
  ],
  "page": 1,
  "page_size": 20,
  "total": 9,
  "has_more": false
}
```

- `status` 为 `effectiveStatus` 计算后的值；`end_time` 仅在 `status === "busy"` 时为 ISO 时间，否则 `null`。
- `media[].url` 为 `/media/<r2_key>`，按 `sort ASC, created_at ASC` 排序。
- 错误：`404 not_found`；`403 suspended`。

### GET `/api/public/:slug/status`

轻量状态数组，供相册页轮询（建议 60 秒一次，页面隐藏时暂停）。

**200 示例**

```json
{
  "items": [
    { "id": "st_a01", "status": "free", "end_time": null },
    { "id": "st_a02", "status": "busy", "end_time": "2026-12-27T13:20:57.000Z" }
  ],
  "ts": 1798375579951
}
```

- 仅含 `active = 1` 且 `status != 'off'` 的技师，按 `sort ASC, code ASC`。
- 响应头 `Cache-Control: public, max-age=12`；Worker 用 Cache API 缓存 12 秒（缓存 key 含 slug；本地 dev 不可用时自动降级为直查 D1）。
- 注意：状态变更后，`/status` 最多有约 12 秒缓存延迟；`/staff` 与后台接口不缓存。
- 错误：`404 not_found`；`403 suspended`。

### POST `/api/public/:slug/report`

投诉入口（相册页「投诉」），写入 `leads`。

**请求**

```json
{ "reason": "虚假信息", "detail": "详细情况", "contact": "@mytelegram", "staff_id": "st_a01" }
```

- `reason` 必填（1–200 字）；`detail` 必填（1–1000 字）；`contact` 必填（1–100 字，投诉人 Telegram / WhatsApp 账号）；`staff_id` 可选。
- 写入：`leads.shop_name = tenants.name`，`leads.contact = contact`，`leads.message = "投诉对象：技师 <staff_id>|相册\n原因：<reason>\n详细情况：<detail>"`，`status = "new"`。
- Telegram 通知：仅发给平台绑定 chat（不发给商家绑定）：`🚩 新投诉 / 店铺 / 对象 / 原因 / 详细情况 / 联系方式`。
- 限流：同 IP 10 次/分钟 → `429 rate_limited`。
- **200**：`{ "ok": true }`
- 错误：`400 invalid_request`；`404 not_found`；`403 suspended`；`429 rate_limited`。

### POST `/api/public/:slug/track`

访问统计（KV 计数，按天/事件/渠道）。

**请求**

```json
{ "event": "view", "chan": "S" }
```

- `event` 必填（1–50 字）；`chan` 可选（≤ 20 字）。
- 限流：同 IP 120 次/分钟 → `429 rate_limited`。
- **200**：`{ "ok": true }`
- 错误：`400 invalid_request`；`404 not_found`；`403 suspended`；`429 rate_limited`。

### POST `/api/public/:slug/visit`（SAAS-46，相册访问明细）

相册页通过 `navigator.sendBeacon`（失败回退 `fetch keepalive`）上报首页访问与技师详情查看，写入 D1 `visits` 明细表。

**请求**

```json
{ "event": "home_view", "chan": "S", "sid": "sess-01" }
{ "event": "detail_view", "staff_id": "st_a01", "chan": "S", "sid": "sess-01" }
```

- `event` 必填：`home_view`（密码门解锁后看到相册列表）或 `detail_view`（打开技师详情抽屉）。
- `staff_id`：`detail_view` 必填，且必须是当前租户且 `active = 1` 的技师（否则 `400 invalid_request`，`issues[].path = "staff_id"`）。
- `chan` / `sid`：可选，来自相册 URL 参数，校验 `^[A-Za-z0-9_.-]{1,64}$`（非法 → `400 invalid_request`）。
- 写入 `visits`：`tenant_id`、`event_type`、`staff_id`（`home_view` 为 `NULL`）、`ip_hash`（客户端 IP 的 SHA-256 十六进制，不存明文 IP）、`chan`、`sid`、`hour_bucket`（MYT UTC+8，格式 `YYYY-MM-DD-HH`）、`created_at`。
- 去重：唯一索引 `(tenant_id, event_type, COALESCE(staff_id, ''), ip_hash, hour_bucket)` + `INSERT OR IGNORE`；同 IP 同小时 `home_view` 最多 1 条，`detail_view` 每个技师各最多 1 条。
- 商家 cookie 排除：请求带 `kl_staff=1`（商家后台登录/注册/代登录写入的标记 cookie）或有效 `kl_session` 时直接返回 `{ "ok": true, "skipped": true }`，不计数；相册前端检测到 `kl_staff=1` 时也不上报。
- 停用/到期超宽限租户：`403 suspended`，不记录。
- 限流：同 IP 120 次/分钟 → `429 rate_limited`（商家 cookie 跳过的不计）。
- **200**：`{ "ok": true }`（或 `{ "ok": true, "skipped": true }`）
- 错误：`400 invalid_request`；`404 not_found`；`403 suspended`；`429 rate_limited`。

### GET `/api/public/resolve?host=<hostname>`（M3）

供相册前端在**自定义域名**下解析租户 slug（`*.welotg.com` 子域名不需要它）。

- `host`：查询参数，大小写不敏感，自动去掉端口与末尾点（如 `ALBUM.EXAMPLE.COM:443` → `album.example.com`）。
- 按 `tenants.custom_domain`（不区分大小写）查租户，且仅匹配 `custom_hostname_status = 'active'` 的域名（未完成所有权/证书验证的域名不解析）。
- **200**：`{ "slug": "kangle-kl" }`
- 错误：`404 { "error": "not_found" }`（缺少 `host` 或未匹配到租户）。
- 不检查租户停用状态；前端拿到 slug 后再调 `GET /api/public/:slug`（停用会返回 `403 suspended`）。

### POST `/api/leads`（M3，官网线索，公开）

**请求**

```json
{
  "shop_name": "康乐养生馆",
  "contact": "陈先生",
  "phone": "60123456789",
  "email": "owner@example.com",
  "message": "想了解价格"
}
```

- `shop_name`：必填，trim 后 1–100 字。
- `contact`：必填，trim 后 1–100 字。
- `phone`：可选，≤ 40 字；空字符串按未提供处理。
- `email`：可选，≤ 254 字，提供时需为合法邮箱（trim + 小写）；空字符串按未提供处理。
- `message`：可选，≤ 1000 字；空字符串按未提供处理。
- 限流：同 IP 5 次/小时（KV，含校验失败的请求）→ 第 6 次 `429 rate_limited`。
- 写入 `leads`（`id = ld_<ULID>`，`status = "new"`）。
- 通过 `waitUntil` 给**平台绑定**（`telegram_bindings.tenant_id = '' AND status = 'active'`）发送：
  `📩 新线索：{shop_name}｜{contact}｜{phone||'-'}｜{message||'-'}`
- **201**：`{ "ok": true }`
- 错误：`400 invalid_request`；`429 rate_limited`。

---

## 2. 认证接口

### POST `/api/auth/login`

**请求**

```json
{ "email": "owner@demo.kl", "password": "Demo@12345" }
```

**200 响应**（同时 `Set-Cookie: kl_session=...`）

```json
{
  "user": {
    "id": "us_owner",
    "email": "owner@demo.kl",
    "name": "店长",
    "role": "owner",
    "tenant_id": "tn_demo",
    "staff_id": null
  },
  "tenant": {
    "id": "tn_demo",
    "slug": "demo",
    "name": "康乐养生馆",
    "plan": "pro",
    "status": "active",
    "trial_ends_at": null,
    "period_ends_at": "2027-12-31T23:59:59.000Z"
  },
  "plan": {
    "id": "pro",
    "name": "专业版",
    "price_month": 50,
    "price_year": 500,
    "staff_max": 30,
    "photo_max": 5,
    "video_max": 2,
    "zone_max": 5,
    "custom_domain": 0,
    "staff_portal": 0,
    "languages": "zh,en",
    "store_max": 1
  }
}
```

- 平台管理员（`role = "platform"`）登录时 `tenant` 与 `plan` 均为 `null`。
- 登录响应额外包含 `"impersonated": false`（普通登录）。
- 停用/到期租户仍可登录（后台只读）。
- 限流：同 IP + 邮箱 5 次/分钟（KV 计数，成功登录后清除该计数）→ 第 6 次 `429 rate_limited`。
- 错误：`400 invalid_request`；`401 invalid_credentials`；`403 account_disabled`；`403 csrf_failed`；`429 rate_limited`。

### POST `/api/auth/logout`

删除 KV session 并清 Cookie（`Max-Age=0`）。幂等，无需登录。

**200**：`{ "ok": true }`

### POST `/api/auth/exit-impersonation`

需 Cookie，仅对代登录 session（`impersonatedBy` 存在）生效：把当前代登录会话换回操作该代登录的平台管理员会话，无需重新登录。

- 校验 `impersonatedBy` 对应的用户仍为 `role = "platform"` 且 `active = 1`；通过后为其新建 session（`userId = admin.id`、`tenantId = null`、`role = "platform"`），销毁旧代登录 session，`Set-Cookie: kl_session=...`（同登录，另写 `kl_staff=1`）。
- 审计：`tenant.exit_impersonate`（`tenant_id` 为当前代登录租户、`user_id = 平台管理员`、`target = "user:<被代登录用户 id>"`、`detail = { impersonated_user_id, impersonated_email }`）。
- **200**：`{ "ok": true, "redirect": "/admin/" }`
- 错误：`403 not_impersonating`（当前会话不是代登录会话，清 Cookie）；`403 admin_unavailable`（原平台管理员已失效，销毁代登录 session 并清 Cookie）；`401 unauthorized`（未登录 / session 失效）。

### GET `/api/auth/me`

需 Cookie。返回结构同登录响应 `{ user, tenant, plan, impersonated, impersonated_by? }`。

- 普通 session：`"impersonated": false`（不返回 `impersonated_by`）。
- 代登录 session（总控 `POST /api/admin/tenants/:id/impersonate` 创建）：`"impersonated": true`，并带 `"impersonated_by": "<平台管理员名称>"`（名称缺失时为邮箱或 `null`）。`user` 为被代登录租户的 owner，`tenant` / `plan` 为该租户；写操作照常可用（`tenant_id` 取自 session）。
- 错误：`401 unauthorized`（无 Cookie / session 不存在 / 用户被禁用）。

### PATCH `/api/auth/account`（M3，任何已登录用户）

平台管理员与商家账号（owner / frontdesk / staff）通用，用于修改自己的名称、邮箱、密码。

**请求**

```json
{
  "name": "新名字",
  "email": "new@example.com",
  "current_password": "OldPass123",
  "new_password": "NewPass123"
}
```

- `current_password`：**必填**，校验当前密码；错误返回 `400 { "error": "wrong_password" }`（不用 401，避免前端误判登录失效）。缺失/空 → `400 invalid_request`（`issues[].path = "current_password"`）。
- `name`：可选，trim 后 1–40 字。
- `email`：可选，合法邮箱，trim + 小写；与其他用户重复 → `409 { "error": "email_taken" }`。
- `new_password`：可选，8–200 位，至少包含一个字母和一个数字；不满足 → `400 invalid_request`（`issues[].path = "new_password"`，`message` 为 `too_short` / `too_long` / `weak_password`）。
- 更新 `users` 行（邮箱小写、密码重新 PBKDF2）；写审计 `user.account_update`（`tenant_id` 取用户 `tenant_id`，平台管理员为 `NULL`；`detail = { changes: { name?: {from,to}, email?: {from,to}, password?: { changed: true } } }`，不含密码明文/哈希）。
- 改密码后当前 session 保持有效（不清理 KV session）；其他 session 不处理。
- **200**：`{ "user": { "id", "email", "name", "role", "tenant_id", "staff_id" } }`
- 错误：`400 invalid_request`；`400 wrong_password`；`401 unauthorized`；`409 email_taken`。

---

## 3. 商家后台接口（需登录）

所有 `/api/app/*` 接口：

- 需要有效 session Cookie；`tenant_id` 一律取自 session 对应用户，SQL 全部带 `tenant_id`。
- 角色：仅 `owner` 与 `frontdesk` 可访问；`staff`、`platform` 一律 `403 forbidden`。
- 写操作（POST/PATCH/PUT/DELETE）在租户停用/取消/到期超宽限时返回 `403 tenant_suspended`；GET 仍可读。
- 团队写操作（`POST/PATCH /api/app/team`）与续费（`POST /api/app/billing/renew`）仅 `owner`，`frontdesk` 返回 `403 forbidden`。

### 3.1 技师

#### GET `/api/app/staff`

返回本租户全部技师（含 `off` 与 `active = 0` 的软删除记录），按 `sort ASC, code ASC`。

```json
{
  "items": [
    {
      "id": "st_a01",
      "code": "A01",
      "name": "林小雨",
      "zone_id": "zn_a",
      "zone_name": "A区",
      "bio": "手法轻柔，擅长精油推背与肩颈放松，欢迎预约。",
      "status": "free",
      "end_time": null,
      "outcall": 0,
      "sort": 0,
      "active": 1,
      "created_at": "2026-12-27 12:45:57",
      "media": []
    }
  ],
  "total": 10,
  "quota": {
    "staff_max": 30,
    "staff_count": 10,
    "photo_max": 5,
    "video_max": 2,
    "zone_max": 5,
    "zone_count": 3
  }
}
```

- `staff_count` 只统计 `active = 1` 的技师；`zone_count` 统计全部分类。
- `status` 为 `effectiveStatus` 计算后的值。

#### POST `/api/app/staff`

**请求**（`code` 必填，其余可选）

```json
{
  "code": "A04",
  "name": "新技师",
  "zone_id": "zn_a",
  "bio": "简介",
  "outcall": 1,
  "sort": 10,
  "active": 1
}
```

- `outcall` / `active` 接受 `0 | 1` 或 `true | false`。
- `sort` 省略时取本租户 `MAX(sort) + 1`（无记录时为 0）。
- 新技师初始 `status = "free"`、`end_time = null`。
- **201**：`{ "staff": { ...同 GET items 单项 } }`
- 错误：`400 invalid_request`；`400 invalid_zone`（`zone_id` 不属于本租户）；`403 quota_exceeded`（`resource: "staff"`，按 `active = 1` 数量与 `plan.staff_max` 比较）；`409 code_exists`（同租户内编号重复，含已软删除记录）。

#### PATCH `/api/app/staff/:id`

部分更新：`code?`、`name?`、`zone_id?`（可传 `null` 清空）、`bio?`、`outcall?`、`sort?`、`active?`。

- **200**：`{ "staff": { ... } }`
- 错误：`404 not_found`；`400 invalid_request`；`400 invalid_zone`；`409 code_exists`；`403 quota_exceeded`（把 `active` 从 0 改回 1 且已达 `staff_max`）。

#### DELETE `/api/app/staff/:id`

软删除：`active = 0`（不删媒体记录，公开接口不再返回）。

- **200**：`{ "ok": true }`
- 错误：`404 not_found`（id 不存在或不属于本租户）。

#### POST `/api/app/staff/:id/status`

**请求**

```json
{ "status": "busy", "minutes": 60 }
```

或加钟：

```json
{ "status": "busy", "add_minutes": 15 }
```

或：

```json
{ "status": "free" }
```

- `status`：`free | busy | wait | off`。
- `busy`：
  - 传 `minutes`（1–600）：`end_time = now + minutes 分钟`。
  - 传 `add_minutes`（1–600）：在现有 `end_time`（若已过期或当前非 busy 则从 `now` 起）上加分钟；同时传两者时以 `add_minutes` 为准。
  - 两者都未传 → `400 invalid_request`。
- `free` / `wait` / `off`：`end_time = null`。
- **200**：`{ "staff": { ... } }`（`status` 为计算后的值）
- 错误：`404 not_found`；`400 invalid_request`。

#### POST `/api/app/staff/reset-free`

把本租户所有 `active = 1` 且 `status IN ('busy', 'wait')` 的技师置为 `free`、`end_time = null`。

- **200**：`{ "ok": true, "updated": 6 }`
- 注意：该路由为静态路径，优先于 `/staff/:id` 匹配。

#### POST `/api/app/staff/:id/media`

`multipart/form-data` 上传，字段：

- `file`（必填）：文件
- `type`（可选）：`image` | `video`，若提供必须与 MIME 类别一致

**校验**
- 图片 MIME：`image/jpeg`、`image/png`、`image/webp`；大小 ≤ 5MB（`5 * 1024 * 1024`）。
- 视频 MIME：`video/mp4`、`video/webm`、`video/quicktime`；大小 ≤ 20MB（`20 * 1024 * 1024`）。
- 配额：按该技师现有同类型媒体数量与套餐比较（图片 `photo_max`，视频 `video_max`；基础版 `video_max = 0` 即不能传视频）。
- R2 key：`t/<tenant_id>/s/<staff_id>/<ULID>.<ext>`（扩展名由 MIME 决定：jpg/png/webp/mp4/webm/mov）。
- 媒体 `sort` 取该技师 `MAX(sort) + 1`。

**201**

```json
{
  "media": {
    "id": "md_01MAVRKJ29M2D8076RWN8EJPFB",
    "type": "image",
    "url": "/media/t/tn_demo/s/st_a01/01MAVRKJ0GS5Z4P705T3ZEEDFW.png",
    "sort": 0
  }
}
```

- 错误：`404 not_found`（技师不存在）；`400 invalid_request`（缺 `file` / 空文件 / 非 multipart）；`415 unsupported_type`；`413 file_too_large`；`403 quota_exceeded`（`resource: "photo" | "video"`）。

#### DELETE `/api/app/media/:id`

删除 R2 对象与 `media` 行。

- **200**：`{ "ok": true }`
- 错误：`404 not_found`（不存在或不属于本租户）。

### 3.2 店铺信息

#### GET `/api/app/shop`

**200**：`{ "shop": { ...shop_settings 行 }, "tenant": { ...tenants 行 } }`

```json
{
  "shop": {
    "tenant_id": "tn_demo",
    "shop_name": "康乐养生馆",
    "address": "No. 88, Jalan Bukit Bintang, 55100 Kuala Lumpur",
    "map_url": "https://maps.google.com/?q=Bukit+Bintang+Kuala+Lumpur",
    "whatsapp": "60123456789",
    "telegram": "kanglekl",
    "wechat": "kanglekl",
    "qq": "123456789",
    "hours": "10:00 - 02:00",
    "theme": "dark",
    "watermark": 0,
    "watermark_text": null,
    "gate_password": "1234",
    "lang": "zh,en",
    "area": "武吉免登",
    "listed": 1,
    "cover_media_id": null,
    "updated_at": "2026-12-27T12:45:57.000Z"
  },
  "tenant": {
    "id": "tn_demo",
    "slug": "demo",
    "name": "康乐养生馆",
    "plan": "pro",
    "status": "active",
    "trial_ends_at": null,
    "period_ends_at": "2027-12-31T23:59:59.000Z",
    "custom_domain": null,
    "created_at": "2026-12-27 12:45:57"
  }
}
```

- 若 `shop_settings` 行缺失，返回由租户名派生的默认值（`theme: "dark"`, `watermark: 0`, `lang: "zh,en"`）。

#### PATCH `/api/app/shop`

部分更新：`shop_name?`、`address?`、`map_url?`、`whatsapp?`、`telegram?`、`wechat?`、`qq?`、`hours?`、`theme?`、`watermark?`、`watermark_text?`、`gate_password?`、`lang?`、`area?`、`listed?`、`cover_media_id?`。

- `whatsapp`：支持任意国家区号；允许 `+` / 空格 / 横线 / 括号 / 点，去掉这些字符后须为 7–15 位数字且不以 `0` 开头（如 `+60 12-345 6789`、`+86 138 0013 8000`），归一化为纯数字存储。
- `telegram`：店铺 Telegram 账号（可带或不带 `@`，5–32 位字母/数字/下划线，字母开头）；存储时去掉 `@`，空字符串归一化为 `null`；相册详情页展示为 `https://t.me/<username>` 链接。
- `wechat`：店铺微信号，允许空字符串；不限制格式，trim 后最多 64 个字符；空字符串归一化为 `null`；相册详情页显示微信图标，点击复制微信号。
- `qq`：店铺 QQ 号，允许空字符串；非空时须匹配 `^[1-9][0-9]{4,10}$`（5–11 位数字，不能以 0 开头）；空字符串归一化为 `null`；相册详情页显示 QQ 图标，点击复制 QQ 号。
- `theme`：`dark | light`。
- `watermark`：`0 | 1` 或布尔。
- `watermark_text`：照片水印自定义文字，最多 16 个字符；空字符串归一化为 `null`（相册端回退显示店铺名）。仅在 `watermark = 1` 时显示在照片左下角，视频不加水印。
- `gate_password`：相册访问密码，必须为 4 位数字（`^\d{4}$`），默认 `1234`；不可置空/关闭，只能修改。
- `lang`：逗号分隔的 `zh` / `en` / `ms`，如 `zh,en`、`zh,en,ms`。
- `area`：区域 / 商圈，最多 30 个字符，可空；trim 后空字符串归一化为 `null`。
- `listed`：`0 | 1` 或布尔，是否加入平台聚合曝光（默认 `0`；所有套餐都可开启，暂不按套餐限制）。
- `cover_media_id`：店铺级分享封面，必须是本租户已上传的图片（`media.id`，`type = 'image'`），否则返回 `400 invalid_request`（`issues[].path = "cover_media_id"`）；传 `null` 或空字符串表示清除（归一化为 `null`）。相册分享页注入的 `og:image` / `twitter:image` 只使用该封面图；未设置时显示平台默认图（`https://photo.welotg.com/app/og-image.png`），不会使用任何租户照片。删除被设为封面的图片时，`cover_media_id` 自动清空。
- 更新时写 `updated_at`（ISO）。
- **200**：`{ "shop": { ... } }`
- 错误：`400 invalid_request`。

### 3.3 分类

#### GET `/api/app/zones`

```json
{
  "items": [
    { "id": "zn_a", "name": "A区", "sort": 0, "staff_count": 3 },
    { "id": "zn_s", "name": "S区", "sort": 1, "staff_count": 4 },
    { "id": "zn_t", "name": "T区", "sort": 2, "staff_count": 3 }
  ],
  "quota": { "zone_max": 5, "zone_count": 3 }
}
```

- `staff_count` 只统计 `active = 1` 的技师。

#### POST `/api/app/zones`

**请求**：`{ "name": "B区", "sort": 3 }`（`sort` 省略时取 `MAX(sort) + 1`）

- **201**：`{ "zone": { "id": "zn_...", "name": "B区", "sort": 3, "staff_count": 0 } }`
- 错误：`400 invalid_request`；`403 quota_exceeded`（`resource: "zone"`，按分类总数与 `plan.zone_max` 比较）。

#### PATCH `/api/app/zones/:id`

**请求**：`{ "name"?: "...", "sort"?: 5 }`

- **200**：`{ "zone": { "id", "name", "sort", "staff_count" } }`
- 错误：`404 not_found`；`400 invalid_request`。

#### DELETE `/api/app/zones/:id`

删除分类，并把该分类下所有技师的 `zone_id` 置为 `NULL`（含 inactive 技师）。

- **200**：`{ "ok": true }`
- 错误：`404 not_found`。

### 3.4 团队账号

#### GET `/api/app/team`

```json
{
  "items": [
    {
      "id": "us_owner",
      "email": "owner@demo.kl",
      "name": "店长",
      "role": "owner",
      "active": 1,
      "staff_id": null,
      "created_at": "2026-12-27 12:45:57"
    }
  ]
}
```

- 不返回 `password_hash`。`items` 额外包含 `staff_id`（`role = staff` 时关联的技师）。

#### POST `/api/app/team`（仅 owner）

**请求**

```json
{
  "email": "frontdesk@demo.kl",
  "name": "前台小美",
  "password": "Front@12345",
  "role": "frontdesk",
  "staff_id": null
}
```

- `role`：`owner | frontdesk | staff`；`password` 长度 8–200；`staff_id` 可选，若提供必须属于本租户。
- 邮箱全局唯一（不区分大小写），重复 → `409 email_exists`。
- **201**：`{ "user": { id, email, name, role, active, staff_id, created_at } }`
- 错误：`403 forbidden`（非 owner）；`400 invalid_request`；`400 invalid_staff`；`409 email_exists`。

#### PATCH `/api/app/team/:id`（仅 owner）

部分更新：`name?`、`password?`、`active?`、`role?`、`staff_id?`（可传 `null`）。

- **200**：`{ "user": { ... } }`
- 错误：`403 forbidden`；`404 not_found`；`400 invalid_request`；`400 invalid_staff`。

### 3.5 账单

#### GET `/api/app/billing`

```json
{
  "plan": { "id": "pro", "name": "专业版", "price_month": 50, "price_year": 500, "staff_max": 30, "photo_max": 5, "video_max": 2, "zone_max": 5, "custom_domain": 0, "staff_portal": 0, "languages": "zh,en", "store_max": 1 },
  "tenant": { "plan": "pro", "status": "active", "trial_ends_at": null, "period_ends_at": "2027-12-31T23:59:59.000Z" },
  "invoices": [
    {
      "id": "photo_7K2M9QX4AB",
      "tenant_id": "tn_demo",
      "plan_id": "pro",
      "cycle": "month",
      "amount": 50,
      "period_start": "2027-12-31T23:59:59.000Z",
      "period_end": "2028-01-31T23:59:59.000Z",
      "status": "unpaid",
      "method": null,
      "paid_at": null,
      "created_at": "2026-12-27 12:45:57"
    }
  ],
  "plans": [ ...三档套餐，按 price_month 升序 ]
}
```

#### POST `/api/app/billing/renew`（仅 owner）

**请求**：`{ "cycle": "month" }` 或 `{ "cycle": "year" }`

- 按当前套餐生成 `unpaid` invoice：`amount = price_month | price_year`；`cycle` 写入 `"month"` 或 `"year"`（M3，`migrations/0004_m3.sql` 新增列，默认 `month`）；账单编号 `id` 为 `photo_` + 10 位大写字母数字（如 `photo_7K2M9QX4AB`）。
- `period_start`：若当前 `period_ends_at` 在未来则从它开始，否则从 `now` 开始；`period_end` 为 `period_start` 加 1 个月 / 1 年（月末日期自动收敛，如 1/31 + 1 月 → 2/28）。
- 不修改 `tenants.period_ends_at`（由总控标记已付后延长）。
- 创建成功后通过 `waitUntil` 给平台绑定（`tenant_id = ''`）推送新订单通知：`🧾 新订单：{租户名}（{slug}）续费{月付|年付} {金额} USDT，账单编号 {id}，请到总控确认收款`；不推给商家绑定。
- **201**：`{ "invoice": { ... } }`
- 错误：`403 forbidden`；`400 invalid_request`。

### 3.6 商家 Telegram 通知绑定（M3）

商家可在自己的后台绑定本店 Telegram，用于接收本店的到期提醒、自动停用通知与相册新举报。绑定数据存 `telegram_bindings`（`migrations/0005_telegram_bindings.sql`）；`tenant_id = ''` 为平台管理员订阅。

- 权限：`GET /api/app/telegram` 允许 `owner` / `frontdesk`；其余写操作仅 `owner`（`frontdesk` → `403 forbidden`）。
- 写操作在租户停用/到期超宽限时返回 `403 tenant_suspended`（沿用 `/api/app/*` 写保护）。

#### GET `/api/app/telegram`

**200**

```json
{
  "configured": true,
  "bot_username": "kl_album_bot",
  "bindings": [
    {
      "chat_id": "123456",
      "username": "owner",
      "first_name": "陈店长",
      "status": "active",
      "fail_count": 0,
      "last_error": null,
      "created_at": "2026-12-27 14:00:00",
      "last_ok_at": "2026-12-27T14:05:00.000Z",
      "unbound_at": null
    }
  ]
}
```

- `configured`：是否配置 `TELEGRAM_TZ_BOT_KEY`。
- `bot_username`：调用 Telegram `getMe` 得到并缓存 KV `tg:bot_username` 1 天；失败或未配置为 `null`。
- `bindings`：本租户全部绑定（含 `status = "unbound"`），按 `created_at ASC, id ASC`。

#### POST `/api/app/telegram/bind-link`（仅 owner）

- 生成 24 字节随机 hex token（48 位），存 KV `tg:bind:<token>`（值 `{ tenantId, userId }`，TTL 600 秒）。
- 拿不到 `bot_username` → `503 { "error": "telegram_unavailable" }`。
- **200**：`{ "url": "https://t.me/<bot_username>?start=<token>", "expires_in": 600 }`
- 前端展示链接/二维码，引导商家在 Telegram 打开并点 Start；机器人收到 `/start <token>` 后完成绑定。

#### POST `/api/app/telegram/bind`（仅 owner，手动填 chat id）

**请求**：`{ "chat_id": "123456" }`（字符串或数字，trim 后必须为纯数字 `/^\d+$/`，否则 `400 invalid_request`）

- 先向该 chat 发送测试消息 `✅ 已绑定「{shop_name}」相册通知`（`shop_name` 取 `shop_settings.shop_name`，缺失回退 `tenants.name`）。
- 发送成功 → upsert 绑定（`status = "active"`、`fail_count = 0`、清 `last_error` / `unbound_at`）→ **200** `{ "ok": true, "binding": { ...同 GET bindings 单项 } }`。
- 发送失败 → `400 { "error": "telegram_send_failed", "description": "<Telegram 错误描述>" }`（提示用户先给机器人发 `/start`）。

#### DELETE `/api/app/telegram/bindings/:chatId`（仅 owner）

- 删除本租户的该 chat 绑定（幂等）。
- **200**：`{ "ok": true }`

#### POST `/api/app/telegram/test`（仅 owner）

- 给本租户 `status = "active"` 的绑定发送 `🔔 相册通知机器人测试消息`。
- **200**：`{ "sent": 2 }`（无 token 或无 active 绑定为 `0`）。

#### 发送失败自动解绑

- 每次通过绑定发送通知（`notifyTelegram` / `notifyTenant` / 商家 `test`）：
  - 成功 → `fail_count = 0`、`last_error = NULL`、`last_ok_at = now`。
  - 失败（Telegram 返回 403 bot was blocked、400 chat not found、网络错误等）→ `fail_count + 1`、`last_error = description`；当 `fail_count >= 3` → `status = "unbound"`、`unbound_at = now`，之后不再向该绑定发送（`GET /api/app/telegram` 显示 `status: "unbound"`，前端显示「未绑定」）。
- 未配置 `TELEGRAM_TZ_BOT_KEY` 时不计失败次数。

### 3.7 商家自定义域名（旗舰版自助，M3）

旗舰版（`plans.custom_domain = 1`）商家可在商家后台「店铺信息」自助绑定自己的域名；非旗舰版 `GET` 返回 `allowed: false`，写操作返回 `403 plan_not_allowed`。所有接口只操作当前登录租户（不接受 `tenant_id` 参数）；写操作仅 `owner`（`frontdesk` → `403 forbidden`）；租户停用/到期超宽限时写操作返回 `403 tenant_suspended`。绑定/移除写审计 `tenant.domain` / `tenant.domain_remove`（`user_id` 为操作的商家账号）。

#### GET `/api/app/domain`

- 返回当前租户的自定义域名配置；`allowed = plan.custom_domain === 1`。
- 旗舰版且 `custom_hostname_id` 存在时，调用 Cloudflare API 刷新状态并回写 `tenants.custom_hostname_status`（失败返回已存状态，不报错）。
- **200**：

```json
{
  "allowed": true,
  "custom_domain": "album.example.com",
  "custom_hostname_status": "pending",
  "ssl_status": "pending_validation",
  "verification": { "type": "txt", "name": "_cf-custom-hostname.album.example.com", "value": "..." },
  "cname_target": "p.welotg.com"
}
```

- 未绑定：`custom_domain: null`、`custom_hostname_status: null`。
- 非旗舰版：`{ "allowed": false, "custom_domain": null, "custom_hostname_status": null, "cname_target": "p.welotg.com" }`。
- `custom_hostname_status = "manual_required"` 时附带 `guidance`（平台手动协助说明）。

#### POST `/api/app/domain`（仅 owner）

**请求**：`{ "custom_domain": "album.example.com" }`

- 非旗舰版 → `403 { "error": "plan_not_allowed" }`。
- 校验：小写、`DOMAIN_RE`（完整域名，含点，4–253 字符）、不能是 `welotg.com` 或其子域、不能是通配符 → 否则 `400 { "error": "invalid_request", "issues": [{ "path": "custom_domain", "message": "invalid_domain" }] }`。
- 已被其他租户占用 → `409 { "error": "domain_taken" }`。
- 限流：每租户 10 次/小时（KV `rl:domain:<tenantId>`）→ 超出 `429 { "error": "rate_limited" }`。
- 调用 Cloudflare API `POST /zones/{CF_ZONE_ID}/custom_hostnames`（`ssl: { method: "http", type: "dv" }`）；同域名且已有 `custom_hostname_id` 时改为 GET 刷新；更换域名时尽力删除旧 custom hostname（失败忽略）。
- **成功 200**：`{ "ok": true, "custom_domain": "album.example.com", "custom_hostname_id": "ch_...", "custom_hostname_status": "pending", "cname_target": "p.welotg.com" }`；保存 `custom_domain` / `custom_hostname_id` / `custom_hostname_status`，写审计 `tenant.domain`。
- **CF 失败仍 200**：`{ "ok": false, "manual_required": true, "error": "...", "guidance": "域名已保存，平台将手动协助完成配置，请稍后点击「刷新状态」查看进度或联系客服", "custom_domain": "album.example.com", "custom_hostname_id": null, "custom_hostname_status": "manual_required", "cname_target": "p.welotg.com" }`；仍保存 `custom_domain`，`custom_hostname_id = NULL`，`custom_hostname_status = "manual_required"`，写审计 `tenant.domain`（`ok: false`）。
- 商家侧 DNS：在域名服务商处添加 CNAME 记录 `<自定义域名>` → `p.welotg.com`（Fallback Origin），证书签发后状态 `pending` → `active`。

#### DELETE `/api/app/domain`（仅 owner）

- 非旗舰版 → `403 { "error": "plan_not_allowed" }`。
- 若 `custom_hostname_id` 存在：调用 Cloudflare API 删除 custom hostname（失败忽略）。
- 清空 `custom_domain` / `custom_hostname_id` / `custom_hostname_status`；写审计 `tenant.domain_remove`。
- **200**：`{ "ok": true, "custom_domain": null, "custom_hostname_status": null }`。

### 3.8 访问数据（SAAS-46）

#### GET `/api/app/visits`

商家后台首页「访问数据」卡片数据（`owner` / `frontdesk` 可读；停用租户只读仍可读）。

- **今日实时**：`today.home_view` / `today.detail_view` / `today.uv` 直接统计 `visits` 明细中当前 MYT 日的去重记录（有索引，很轻），不经过缓存。
- **历史部分**：`total`（不含今日，来自 `visit_daily` 全部日期）、`trend` 中过去 14 天（来自 `visit_daily`）、`top_staff` 中过去 14 天（来自 `visits` 明细，30 天保留期内）用 **Cache API** 按租户 + MYT 日期缓存 1 小时（`Cache-Control: public, max-age=3600`，跨日自动换 key 重算）；今日技师详情次数实时合并进 Top 10。
- `total.all = total.home_view + total.detail_view`（首页 + 详情合计）。
- `trend` 固定 15 天（最旧 → 今日，日期为 MYT `YYYY-MM-DD`，含 `uv`）；`top_staff` 为**最近 15 天**每个技师的详情浏览数 Top 10（按次数降序，同次数按 `staff_id` 升序）。
- **200**：

```json
{
  "today": { "date": "2026-12-29", "home_view": 3, "detail_view": 5, "uv": 4 },
  "total": { "home_view": 120, "detail_view": 240, "all": 360 },
  "trend": [
    { "date": "2026-12-15", "home_view": 4, "detail_view": 9, "uv": 8 }
  ],
  "top_staff": [
    { "staff_id": "st_a01", "code": "A01", "name": "林小雨", "views": 42 }
  ],
  "updated_at": "2026-12-29T06:00:00.000Z"
}
```

- 错误：`401 unauthorized`；`403 forbidden`（`staff` 角色）。

---

## 4. 媒体读取

### GET / HEAD `/media/*`

- key 为 `/media/` 之后的路径（URL 解码后），如 `/media/t/tn_demo/s/st_a01/01....png`。
- 从 R2 读取，`Content-Type` 取对象 `httpMetadata.contentType`（缺省 `application/octet-stream`）。
- 响应头：`Cache-Control: public, max-age=31536000, immutable`、`Accept-Ranges: bytes`、`Content-Length`。
- 支持单段 `Range: bytes=start-end` / `bytes=start-` / `bytes=-suffix`：
  - 有效范围 → `206 Partial Content` + `Content-Range: bytes start-end/total`；
  - 越界/非法 → `416` + `Content-Range: bytes */total`。
- 不存在 → `404 { "error": "not_found" }`。

---

## 5. 注册开通（M2，公开接口）

### GET `/api/signup/check-slug?slug=<slug>`

实时检查 slug 是否可用。公开，无需登录；限流 20 次/分钟/IP（KV）→ 超限 `429 rate_limited`。

- slug 会先 `trim` 并转小写（如 `MyShop` → `myshop`）。
- 校验顺序：保留词（`reserved`）→ 格式（`invalid`）→ 已占用（`taken`）。
- 规则：5–20 位小写字母/数字，可含连字符 `-`，但不能以 `-` 开头/结尾或连续 `--`；保留词见 `packages/shared` 的 `RESERVED_SLUGS`（`www`、`p`、`photo`、`pimg`、`api`、`admin`、`app`、`mail`、`so`、`tgdoc`、`shop`、`xinxi`、`adkill`、`a`、`qunguan`、`sxbot`、`tzbark`、`tzntfy`、`ftp`、`smtp`、`imap`、`pop`、`ns`、`cdn`、`static`、`assets`、`media`、`status`、`blog`、`help`、`support`、`docs`、`billing`、`pay`、`login`、`signup`、`register`、`dashboard`、`test`、`demo`、`www2`、`m`、`wap` 等）。

**200 示例**

```json
{ "available": true }
```

```json
{ "available": false, "reason": "reserved" }
```

`reason`：`"invalid"`（格式/长度不合法或缺少参数）| `"reserved"`（保留词）| `"taken"`（已有租户使用）。

### GET `/api/signup/captcha`

获取注册图形验证码。公开，无需登录；限流 20 次/分钟/IP（KV `rl:captcha:<ip>`）→ 超限 `429 rate_limited`。

- 生成 4 位验证码，字符集 `23456789ABCDEFGHJKMNPQRSTUVWXYZ`（去掉 `0`/`1`/`I`/`L`/`O` 等易混字符）；校验时大小写不敏感。
- 生成 120×44 SVG（干扰线、噪点、轻微旋转、不同颜色、系统字体）。
- `id` 为 16 字节随机数的 32 位小写 hex；KV `cap:<id>` 存验证码小写形式，TTL 300 秒。
- 响应头 `Cache-Control: no-store`。

**200 示例**

```json
{
  "id": "9f2c1a7b4e6d8c0f1a2b3c4d5e6f7a8b",
  "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"44\" ...>...</svg>"
}
```

- 非生产环境（`ENVIRONMENT` 判定同 CSRF / Basic Auth：`localhost` / `127.0.0.1` 即非生产）额外返回 `code`（4 位大写验证码）供 smoke 测试使用；生产环境不返回 `code`。

### POST `/api/signup`

公开，无需登录；限流 5 次/小时/IP（KV，含校验失败的请求）→ 超限 `429 rate_limited`。

**请求**

```json
{
  "shop_name": "康乐养生馆",
  "contact_name": "陈店长",
  "whatsapp": "+60 12-345 6789",
  "email": "owner@example.com",
  "password": "Secret123",
  "slug": "kangle-kl",
  "captcha_id": "9f2c1a7b4e6d8c0f1a2b3c4d5e6f7a8b",
  "captcha_code": "A7K2"
}
```

- `shop_name`：必填，trim 后 1–60 字。
- `contact_name`：必填，trim 后 1–40 字。
- `whatsapp`：必填，支持任意国家区号；允许 `+` / 空格 / 横线 / 括号 / 点，去掉这些字符后必须为 7–15 位数字且不以 `0` 开头（如 `+60 12-345 6789`、`+86 138 0013 8000`），归一化为纯数字（含国家区号）存储。
- `email`：必填，合法邮箱，trim + 小写；全局唯一（不区分大小写）。
- `password`：必填，8–20 位，至少包含一个字母和一个数字。
- `slug`：可选；不传/空字符串则自动生成 6 位小写字母数字（冲突自动重试）。传了则按 §5 check-slug 的规则校验（先 trim + 小写）。
- `captcha_id`：必填，`GET /api/signup/captcha` 返回的 `id`。
- `captcha_code`：必填，4 位验证码，大小写不敏感。
- 校验顺序：先做字段校验（返回 `validation_failed`），字段合法后再校验验证码。验证码缺失、不存在、过期或不匹配 → `400 { "error": "captcha_invalid" }`。验证码一次性使用：无论成功失败都会删除 `cap:<id>`，不能重用。

**校验失败 400**

```json
{
  "error": "validation_failed",
  "fields": {
    "shop_name": "too_long",
    "whatsapp": "invalid_whatsapp",
    "email": "invalid_email",
    "password": "weak_password",
    "slug": "reserved_slug"
  }
}
```

`fields` 只包含出错的字段，值为错误码：

| 字段 | 错误码 |
| --- | --- |
| `shop_name` | `required` / `too_long` |
| `contact_name` | `required` / `too_long` |
| `whatsapp` | `required` / `invalid_whatsapp` |
| `email` | `required` / `invalid_email` |
| `password` | `required` / `too_short`（< 8）/ `too_long`（> 20）/ `weak_password`（缺字母或数字） |
| `slug` | `invalid_slug` / `reserved_slug` |

- 验证码缺失/错误/过期/重用 → `400 { "error": "captcha_invalid" }`（字段校验通过后检查）。
- 邮箱已占用 → `409 { "error": "email_taken" }`（先于 slug 检查）。
- slug 已占用 → `409 { "error": "slug_taken" }`。
- 请求体不是合法 JSON → `400 { "error": "invalid_request" }`。

**创建内容（D1 单事务 batch）**

- `tenants`：`id = tn_<ULID>`，`slug`，`name = shop_name`，`plan = "pro"`，`status = "trial"`，`trial_ends_at = now + 14 天`（ISO），`period_ends_at = NULL`，`route_status = "pending"`，`route_error = NULL`。
- `users`：`id = us_<ULID>`，`tenant_id`，`email`（小写），`name = contact_name`，`role = "owner"`，`active = 1`，密码 PBKDF2。
- `zones`：不创建默认分类（新租户分类为空，由商家在后台自行添加）。
- `shop_settings`：`shop_name`、`whatsapp`（归一化）、`theme = "dark"`、`watermark = 0`、`lang = "zh,en"`、`updated_at`。
- `channels`：`S` = `WhatsApp 群`、`X` = `小红书`。
- `audit_logs`：`action = "tenant.signup"`，`tenant_id`，`user_id = owner id`，`detail = {"slug","email","shop_name"}`。

**子域名路由自动开通**

- 配置了 `CF_API_TOKEN` 时：`POST {CF_API_BASE}/zones/{CF_ZONE_ID}/workers/routes`，`Authorization: Bearer <token>`，body `{ "pattern": "{slug}.welotg.com/*", "script": "kl-album-api" }`（`ALBUM_BASE_DOMAIN` / `CF_WORKER_NAME` 可覆盖）。
  - 成功，或路由已存在（错误码 `10020` / 消息含 already exists / duplicate）→ `route_status = "active"`、`route_error = NULL`。
  - 其他失败（HTTP 错误、网络超时等）→ `route_status = "failed"`、`route_error` 记录错误摘要；**注册仍成功**。
- 未配置 `CF_API_TOKEN`（本地/测试）→ 保持 `route_status = "pending"`、`route_error = NULL`。
- 只加精确路由 `{slug}.welotg.com/*`，绝不加 `*.welotg.com/*` 泛路由。

**欢迎邮件（Resend，可选）**

- 配置了 `RESEND_API_KEY` 时：`POST https://api.resend.com/emails`，`from = MAIL_FROM`，`to = 用户邮箱`，主题「欢迎使用 KL Album 相册」，正文含后台地址 `{APP_BASE_URL}/app/`、相册地址 `https://{slug}.{ALBUM_BASE_DOMAIN}` 与 3 步引导。
- 未配置或发送失败只记日志，不影响注册（通过 `waitUntil` 异步发送，不阻塞响应）。

**自动登录**

- 创建 session（KV `sess:<token>`，TTL 7 天）并 `Set-Cookie: kl_session=<token>; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`（https 追加 `Secure`），与登录一致。

**201 响应**

```json
{
  "tenant": {
    "id": "tn_01MAVX...",
    "slug": "kangle-kl",
    "name": "康乐养生馆",
    "plan": "pro",
    "status": "trial",
    "trial_ends_at": "2027-01-10T14:00:00.000Z"
  },
  "album_url": "https://kangle-kl.welotg.com",
  "admin_url": "https://p.welotg.com/app/",
  "route_status": "active"
}
```

- 错误：`400 validation_failed`；`400 invalid_request`；`409 email_taken`；`409 slug_taken`；`429 rate_limited`。

---

## 6. 总控后台接口（M2，`/api/admin/*`）

所有 `/api/admin/*` 接口：

- 需要有效 session Cookie，且 `role = "platform"`；未登录 `401 unauthorized`，非 platform（含 owner/frontdesk/staff 与代登录 session）`403 forbidden`。
- **Basic Auth 后台门禁**（`workers/api/src/middleware/basicAuth.ts`）：配置存于 `platform_settings`（`basic_auth_username` / `basic_auth_password_hash` / `basic_auth_enabled`，migration `0009_platform_settings.sql`）。当已保存账号+密码且（`basic_auth_enabled = '1'` 或生产环境）时，对 `/admin`、`/admin/*`、`/api/admin`、`/api/admin/*` 校验 `Authorization: Basic`（用户名常量时间比较 + PBKDF2 校验密码）；不通过返回 `401` + `WWW-Authenticate: Basic realm="Sakura Album Admin", charset="UTF-8"`（`/api/*` 返回 JSON `{ "error": "basic_auth_required" }`，`/admin` 返回 401 文本）。生产环境判定与 CSRF 一致：`ENVIRONMENT ?? (localhost/127.0.0.1 ? 'development' : 'production')`，线上 `p.welotg.com` 即生产（只要已存账号密码即强制开启，忽略开关关闭；**fail-closed**：生产环境即使未配置账号密码、或读取 `platform_settings` 失败，也强制拦截，需先完成配置才能访问 `/admin`）；本地 `wrangler dev` 由开关控制。失败按 IP 计数（D1 `rate_limits`，60 秒窗口，1 分钟最多 30 次失败，第 31 次起返回 `429` + `Retry-After: 60`，成功校验后清零）。`/api/auth/*`、`/api/telegram/webhook`、`/app/*` 不受影响。保存配置后立即生效（不做配置缓存）。
- **忘记 Basic Auth 密码 / 生产环境未配置时的恢复**：生产环境为 fail-closed（未配置也拦截），删除 `basic_auth%` 配置**不能**解除拦截。恢复方式二选一：① 临时在 `wrangler.toml` `[vars]` 增加 `ENVIRONMENT = "development"` 重新部署，进入总控「系统配置」页设置账号密码后再移除该变量重新部署；② 用 `node scripts/hash-password.mjs '<新密码>'` 生成哈希，通过 `npx wrangler --profile account-b d1 execute kl-album --remote --command "INSERT INTO platform_settings (key, value, updated_at) VALUES ('basic_auth_username','<用户名>',datetime('now')),('basic_auth_password_hash','<哈希>',datetime('now')),('basic_auth_enabled','1',datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"` 写入。
- 所有写操作写 `audit_logs`：`user_id` 为平台管理员 id，`tenant_id` 为被操作租户或 `NULL`（套餐/线索），`detail` 为 JSON 字符串（通常为 `{ "changes": { "<字段>": { "from": ..., "to": ... } } }`）。
- 校验错误统一 `400 { error: "invalid_request", issues: [{ path, message }] }`（与 M1 一致）。
- 分页：`page` 非法（< 1 或非数字）按 1 处理。

### GET `/api/admin/stats`

**200 示例**

```json
{
  "tenants_total": 4,
  "trial": 3,
  "active": 1,
  "suspended": 0,
  "cancelled": 0,
  "expiring_30d": 3,
  "mrr": 50,
  "leads_new": 2,
  "recent_signups": [
    { "id": "tn_01...", "slug": "kangle-kl", "name": "康乐养生馆", "created_at": "2026-12-27 14:00:00" }
  ]
}
```

- `expiring_30d`：`status IN ('trial','active')` 且到期时间（trial 取 `trial_ends_at ?? period_ends_at`，active 取 `period_ends_at`）`<= now + 30 天` 的租户数（含已过期未处理）。
- `mrr`：`status = 'active'` 租户按当前套餐 `price_month` 求和（USDT；trial 不计）。
- `leads_new`：`leads.status = 'new'` 数量。
- `recent_signups`：最近 5 个租户（`created_at DESC, id DESC`）。

### GET `/api/admin/tenants?search=&status=&plan=&page=`

- `search`：模糊匹配 `slug` / `name` / owner 邮箱（`%`、`_` 已转义）。
- `status`：`trial | active | suspended | cancelled`（非法值忽略）。
- `plan`：套餐 id（精确匹配）。
- `page`：默认 1，每页 20。

**200 示例**

```json
{
  "items": [
    {
      "id": "tn_01...",
      "slug": "kangle-kl",
      "name": "康乐养生馆",
      "plan": "pro",
      "status": "trial",
      "trial_ends_at": "2027-01-10T14:00:00.000Z",
      "period_ends_at": null,
      "created_at": "2026-12-27 14:00:00",
      "staff_count": 0,
      "owner_email": "owner@example.com",
      "route_status": "active",
      "route_error": null
    }
  ],
  "page": 1,
  "page_size": 20,
  "total": 4
}
```

- `staff_count` 只统计 `active = 1` 的技师；`owner_email` 取该租户最早的 `owner` 账号。
- 排序：`created_at DESC, id DESC`。

### GET `/api/admin/tenants/:id`

**200 示例**

```json
{
  "tenant": { "id": "tn_01...", "slug": "kangle-kl", "name": "康乐养生馆", "plan": "pro", "status": "trial", "trial_ends_at": "...", "period_ends_at": null, "custom_domain": null, "route_status": "active", "route_error": null, "created_at": "..." },
  "plan": { "id": "pro", "name": "专业版", "price_month": 50, "price_year": 500, "staff_max": 30, "photo_max": 5, "video_max": 2, "zone_max": 5, "custom_domain": 0, "staff_portal": 0, "languages": "zh,en", "store_max": 1 },
  "shop": { "tenant_id": "tn_01...", "shop_name": "康乐养生馆", "address": null, "map_url": null, "whatsapp": "60123456789", "telegram": null, "wechat": null, "qq": null, "hours": null, "theme": "dark", "watermark": 0, "watermark_text": null, "lang": "zh,en", "area": null, "listed": 0, "cover_media_id": null, "gate_password_set": true, "updated_at": "..." },
  "owner": { "id": "us_01...", "email": "owner@example.com", "name": "陈店长" },
  "users": [
    { "id": "us_01...", "email": "owner@example.com", "name": "陈店长", "role": "owner", "active": 1, "staff_id": null, "created_at": "..." }
  ],
  "counts": { "staff": 0, "media": 0, "zones": 1 },
  "invoices": [],
  "audit": [
    { "id": "au_01...", "tenant_id": "tn_01...", "tenant_name": "康乐养生馆", "user_id": "us_01...", "user_email": "owner@example.com", "action": "tenant.signup", "target": "tenant:tn_01...", "detail": "{\"slug\":\"kangle-kl\",...}", "created_at": "..." }
  ]
}
```

- `users` 不含 `password_hash`；`owner` 为最早的 `owner` 账号（无则 `null`）。
- `shop` 为 `AdminShopSettings`：**不下发 `gate_password` 明文**，仅以 `gate_password_set` 表示是否已设置相册访问密码。
- `counts.staff` 只统计 `active = 1`；`counts.media` / `counts.zones` 统计全部。
- `invoices` 按 `created_at DESC, id DESC`；`audit` 最近 20 条（含 `tenant_name` / `user_email`）。
- 错误：`404 not_found`。

### PATCH `/api/admin/tenants/:id`

**请求**（字段均可选，只更新传入字段）

```json
{
  "plan": "premium",
  "status": "active",
  "trial_ends_at": "2027-01-31T23:59:59.000Z",
  "period_ends_at": "2027-12-31T23:59:59.000Z",
  "name": "康乐养生馆（新）",
  "custom_domain": "album.example.com"
}
```

- `plan`：必须是 `plans` 表中存在的 id，否则 `400 invalid_request`（`issues[].path = "plan"`）。
- `status`：`trial | active | suspended | cancelled`。
- `trial_ends_at` / `period_ends_at`：ISO 8601 字符串（`YYYY-MM-DDTHH:mm:ss(.sss)?(Z|±HH:mm)`）或 `null`（清空）；存储为 UTC ISO。
- `name`：1–60 字。
- `custom_domain`：合法域名（小写）或 `null`；与其他租户重复 → `409 domain_taken`。绑定/改绑/清空**统一走 Cloudflare for SaaS 流程**（同 `POST /api/admin/tenants/:id/domain` 与 `DELETE /api/admin/tenants/:id/domain`）：新域名创建 Custom Hostname 并保存 `custom_hostname_id` / `custom_hostname_status`（旧 hostname 先删除；Cloudflare 失败则 `manual_required`）；`null` 删除 Custom Hostname 并清空三个字段。
- **200**：`{ "tenant": { ...tenants 行 } }`（域名变更后为最新值，含 `custom_hostname_id` / `custom_hostname_status`）。
- 审计：`action = "tenant.update"`，`detail = { "changes": { "plan": { "from": "pro", "to": "premium" }, ... } }`（只含实际变化的字段；含 `custom_domain` 时另写 `tenant.domain` / `tenant.domain_remove`）。
- 错误：`404 not_found`；`400 invalid_request`；`409 domain_taken`。

### POST `/api/admin/tenants/:id/suspend`

- 置 `status = "suspended"`；公开接口立即 `403 suspended`，商家后台 GET 可读、写操作 `403 tenant_suspended`。
- 审计：`tenant.suspend`。
- **200**：`{ "tenant": { ... } }`；`404 not_found`。

### POST `/api/admin/tenants/:id/resume`

- 置 `status = "active"`；若 `period_ends_at` 为空或已过期，则设为 `now + 30 天`（ISO）；若仍在未来则保留。
- 审计：`tenant.resume`（`detail.changes` 含 `status`，若改了 `period_ends_at` 也记录）。
- **200**：`{ "tenant": { ... } }`；`404 not_found`。

### POST `/api/admin/tenants/:id/extend-trial`

**请求**：`{ "days": 10 }`（整数 1–90，否则 `400 invalid_request`）

- `trial_ends_at = max(now, 原 trial_ends_at) + days 天`（ISO）。
- 若原 `status = "suspended"` 且 `period_ends_at` 为空（试用租户），恢复为 `status = "trial"`；其他状态不变。
- 审计：`tenant.extend_trial`（`detail = { days, changes }`）。
- **200**：`{ "tenant": { ... } }`；`404 not_found`。

### POST `/api/admin/tenants/:id/impersonate`

- 为该租户最早的可用 `owner`（`active = 1`）创建 session：KV 值额外含 `impersonatedBy: <平台管理员 id>`，TTL 7 天；`Set-Cookie: kl_session=...`（同登录）。
- 审计：`tenant.impersonate`（`tenant_id`、`user_id = 平台管理员`、`target = "user:<owner id>"`、`detail = { owner_id, owner_email }`）。
- **200**：`{ "ok": true, "redirect": "/app/" }`
- 之后用该 Cookie 调 `GET /api/auth/me` 返回 `impersonated: true` 与 `impersonated_by`；`/api/app/*` 读写照常（`tenant_id` 取 session）；`/api/admin/*` 返回 `403 forbidden`；`POST /api/auth/exit-impersonation` 换回平台管理员会话（见 §2）；`POST /api/auth/logout` 清 KV + Cookie。
- 错误：`404 not_found`（租户不存在）；`404 owner_not_found`（无可用 owner）。

### POST `/api/admin/tenants/:id/provision-route`

- 重新调用 Cloudflare API 添加 `{slug}.{ALBUM_BASE_DOMAIN}/*` → `CF_WORKER_NAME` 路由，并更新 `route_status` / `route_error`（逻辑同 §5）。
- 未配置 `CF_API_TOKEN`：若当前已是 `active` 则保持 `active`；否则置 `pending` 并清空 `route_error`。
- 审计：`tenant.provision_route`（`detail = { route_status, route_error }`）。
- **200**：`{ "route_status": "active" }` 或 `{ "route_status": "failed", "route_error": "HTTP 403: ..." }` 或 `{ "route_status": "pending" }`。
- 错误：`404 not_found`。

### POST `/api/admin/tenants/:id/domain`（M3：Cloudflare for SaaS）

**请求**：`{ "custom_domain": "album.example.com" }`

- 校验：trim + 小写；合法域名（含点、非通配符 `*`）；不能是 `welotg.com` 或 `*.welotg.com` 子域名（`ALBUM_BASE_DOMAIN` 可覆盖）；与其他租户重复 → `409 domain_taken`；非法 → `400 invalid_request`（`issues[].path = "custom_domain"`）。
- 调用 Cloudflare API：`POST {CF_API_BASE}/zones/{CF_ZONE_ID}/custom_hostnames`，`Authorization: Bearer <CF_API_TOKEN>`，body `{ "hostname": "<custom_domain>", "ssl": { "method": "http", "type": "dv" } }`。
- **成功**：保存 `tenants.custom_domain`、`custom_hostname_id`（响应 `result.id`）、`custom_hostname_status`（响应 `result.status`，如 `pending` / `active`）；写审计 `tenant.domain`（含 `custom_domain`、`custom_hostname_id`、`custom_hostname_status`、`ok: true`）。
  - **200**：`{ "ok": true, "tenant": { ... }, "custom_domain": "album.example.com", "custom_hostname_id": "ch_...", "custom_hostname_status": "pending", "verification": { "type": "txt", "name": "_cf-custom-hostname.album.example.com", "value": "..." } }`（`verification` 取 Cloudflare `result.ownership_verification`，无则省略；域名需按此添加 TXT 记录完成所有权验证，状态变为 `active` 后 `GET /api/public/resolve` 与 OG 抓取才会匹配该域名）
  - 若该租户已有同一域名的 `custom_hostname_id`，则改为 `GET custom_hostnames/{id}` 刷新状态，不重复创建。
- **失败**（未配置 token、token 无权限、未开通 Cloudflare for SaaS、网络错误等）：**仍保存 `custom_domain`**，`custom_hostname_id = NULL`，`custom_hostname_status = "manual_required"`；写审计 `tenant.domain`（`ok: false`、`error`、`custom_hostname_status: "manual_required"`）。
  - **200**：`{ "ok": false, "manual_required": true, "error": "<错误摘要>", "guidance": "需在 Cloudflare 控制台为 welotg.com 开通 Cloudflare for SaaS 并设置回退源，然后重试" }`
- 错误：`404 not_found`；`400 invalid_request`；`409 domain_taken`。

### GET `/api/admin/tenants/:id/domain/status`（M3）

- 若 `tenants.custom_hostname_id` 存在：调用 Cloudflare API `GET {CF_API_BASE}/zones/{CF_ZONE_ID}/custom_hostnames/{id}` 刷新状态；成功时更新 `tenants.custom_hostname_status`。
- **200**：`{ "custom_domain": "album.example.com", "custom_hostname_status": "active", "ssl_status": "active", "verification": { ... } }`
  - `ssl_status` 取 `result.ssl.status`；`verification` 取 `result.ownership_verification`（无则为省略）。
  - 无 `custom_hostname_id` 或 Cloudflare API 失败时返回已存状态：`{ "custom_domain", "custom_hostname_status" }`（不报错）。
- 错误：`404 not_found`。

### DELETE `/api/admin/tenants/:id/domain`（M3）

- 若 `custom_hostname_id` 存在：调用 Cloudflare API `DELETE .../custom_hostnames/{id}`（失败忽略）。
- 清空 `custom_domain`、`custom_hostname_id`、`custom_hostname_status`；写审计 `tenant.domain_remove`。
- **200**：`{ "ok": true, "tenant": { ... } }`
- 错误：`404 not_found`。

### GET `/api/admin/invoices?status=&tenant_id=&page=`（M3）

- `status`：`unpaid | paid | void`（非法值忽略）；`tenant_id`：精确过滤；`page` 默认 1，每页 20。
- 排序：`created_at DESC, id DESC`。
- **200**

```json
{
  "items": [
    {
      "id": "photo_7K2M9QX4AB",
      "tenant_id": "tn_01...",
      "tenant_name": "康乐养生馆",
      "tenant_slug": "kangle-kl",
      "plan_id": "pro",
      "cycle": "month",
      "amount": 50,
      "period_start": "2027-12-31T23:59:59.000Z",
      "period_end": "2028-01-31T23:59:59.000Z",
      "status": "unpaid",
      "method": null,
      "paid_at": null,
      "created_at": "2026-12-27 14:00:00"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 20,
  "unpaid_count": 1
}
```

- `unpaid_count`：全站 `status = 'unpaid'` 发票总数（不受 `status` / `tenant_id` 过滤影响），供总控导航红点使用。

### GET `/api/admin/invoices/unpaid-count`

- 轻量接口，返回全站未付款发票数量：**200** `{ "unpaid_count": 1 }`。

### POST `/api/admin/invoices/:id/mark-paid`（M3）

**请求**：`{ "method": "bank_transfer" }`（可选；`bank_transfer | duitnow | stripe | cash`，默认 `bank_transfer`；空 body 按默认处理）

- 仅 `status = "unpaid"` 可标记，否则 `409 { "error": "invalid_state" }`。
- 设发票 `status = "paid"`、`paid_at = now`（ISO）、`method`；并按发票 `cycle` 计算实际周期：
  - `period_start = (tenant.period_ends_at 且在未来) ? tenant.period_ends_at : now`
  - `period_end = period_start + cycle`（`month` → +1 个月，`year` → +1 年，按 UTC 日期加，月末溢出取当月最后一天，如 1/31 + 1 月 → 2/28）
  - 同步更新发票的 `period_start` / `period_end` 为实际生效周期。
- 更新租户：`period_ends_at = period_end`、`status = "active"`。
- 写审计 `invoice.mark_paid`（`tenant_id`、`target = "invoice:<id>"`、`detail = { invoice_id, method, period_start, period_end }`）。
- **200**：`{ "invoice": { ... }, "tenant": { ... } }`
- 错误：`404 not_found`；`409 invalid_state`；`400 invalid_request`（非法 method）。

### POST `/api/admin/invoices/:id/void`（M3）

- 仅 `status = "unpaid"` 可作废，否则 `409 { "error": "invalid_state" }`。
- 设 `status = "void"`；写审计 `invoice.void`（`tenant_id`、`target = "invoice:<id>"`、`detail = { invoice_id }`）。
- **200**：`{ "invoice": { ... } }`
- 错误：`404 not_found`；`409 invalid_state`。

### GET `/api/admin/plans`

**200**：`{ "items": [ ...plans 行，按 price_month ASC, id ASC ] }`

### PATCH `/api/admin/plans/:id`

**请求**（字段均可选）：`{ name?, price_month?, price_year?, staff_max?, photo_max?, video_max?, zone_max?, store_max?, custom_domain?, staff_portal?, languages? }`

- 数值字段为非负整数（`store_max` 为 1–99 的整数）；`custom_domain` / `staff_portal` 接受 `0 | 1` 或布尔；`languages` 为逗号分隔的 `zh` / `en` / `ms`。
- 审计：`plan.update`（`tenant_id = NULL`，`target = "plan:<id>"`，`detail = { changes }`）。
- **200**：`{ "plan": { ... } }`
- 错误：`404 not_found`；`400 invalid_request`。

### GET `/api/admin/leads?status=&page=`

- `status`：`new | contacted | converted | lost`（非法值忽略）；每页 20，按 `created_at DESC, id DESC`。
- **200**：`{ "items": [ ...leads 行 ], "total": 2, "page": 1, "page_size": 20, "new_count": 1 }`
- `new_count`：全站 `leads.status = 'new'` 数量（不受 `status` 过滤影响），用于总控导航红点。

### GET `/api/admin/leads/new-count`

- 轻量接口，返回全站未处理（`status = 'new'`）线索数。
- **200**：`{ "new_count": 1 }`

### PATCH `/api/admin/leads/:id`

**请求**：`{ "status": "contacted" }`（`new | contacted | converted | lost`）

- 审计：`lead.update`（`tenant_id = NULL`，`target = "lead:<id>"`，`detail = { changes: { status: { from, to } } }`）。
- **200**：`{ "lead": { ... } }`
- 错误：`404 not_found`；`400 invalid_request`。

### GET `/api/admin/audit?tenant_id=&action=&page=`

- `tenant_id`：精确过滤；`action`：精确匹配（如 `tenant.signup`、`tenant.update`、`plan.update`）；每页 50，按 `created_at DESC, id DESC`。
- **200 示例**

```json
{
  "items": [
    {
      "id": "au_01...",
      "tenant_id": "tn_01...",
      "tenant_name": "康乐养生馆",
      "user_id": "us_admin",
      "user_email": "admin@klalbum.my",
      "action": "tenant.suspend",
      "target": "tenant:tn_01...",
      "detail": "{\"changes\":{\"status\":{\"from\":\"active\",\"to\":\"suspended\"}}}",
      "created_at": "2026-12-27 14:05:00"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 50
}
```

- `tenant_name` / `user_email` 通过 LEFT JOIN 得到（租户/用户已删除时为 `null`）。

### GET `/api/admin/system-config`

返回总控后台 Basic Auth、聚合相册 tgall 与 Telegram 频道配置（Basic Auth 绝不返回密码或哈希；tgall 同样不回传明文密码，仅返回是否已设置）。

**200**：`{ "basic_auth": { "enabled": false, "username": "", "has_password": false, "enforced": false }, "tgall": { "enabled": true, "has_password": false }, "telegram_channel": { "channel_id": "" } }`

- `enabled`：保存的开关值；`username`：已保存账号（未配置为空串）；`has_password`：是否已保存密码哈希；`enforced`：当前是否实际拦截 = 生产环境恒为 `true`（未配置/读取失败也拦截，fail-closed），非生产环境为 `已存账号+密码 且 enabled`。
- `tgall.enabled`：聚合页开关（`platform_settings.tgall_enabled`，默认开启，`'0'` 关闭）；`tgall.has_password`：是否已在 `platform_settings.tgall_password` 保存有效的 4 位密码（`false` 时使用默认密码 `1234`）。旧字段 `tgall.password` 已移除。
- `telegram_channel.channel_id`：Telegram 频道 ID（`platform_settings.tg_channel_id`，默认空串）。

### PATCH `/api/admin/system-config`

Body：`{ "enabled"?: boolean, "username"?: string, "password"?: string, "tgall_enabled"?: boolean, "tgall_password"?: string, "tg_channel_id"?: string }`

- `username`：3–32 位字母、数字或 `._-`；留空/不传表示不修改已保存账号。
- `password`：3–64 位；留空/不传表示不修改已保存密码（首次开启前必须先设密码）。
- 开启（`enabled: true`）时若没有已保存密码且本次未传密码 → `400 { "error": "password_required" }`；没有已保存账号且本次未传账号 → `400 { "error": "username_required" }`。
- `tgall_enabled`：聚合页开关（布尔）。
- `tgall_password`：4 位数字（`^\d{4}$`），不合法 → `400 invalid_request`（`issues[].path = "tgall_password"`，`message = "invalid_tgall_password"`）；不传/留空表示不修改已保存密码（未设置时使用默认 `1234`）。
- `tg_channel_id`：trim 后允许空串（清空）或 `@username`（5–32 位字母/数字/下划线）或 `-?\d{5,20}` 数字 ID；不合法 → `400 invalid_request`（`issues[].path = "tg_channel_id"`，`message = "invalid_tg_channel_id"`）。
- 密码用 PBKDF2 哈希（`lib/password.ts` `hashPassword`）存 `platform_settings.basic_auth_password_hash`；写审计 `system_config.update`（`tenant_id = NULL`，`target = "system_config:basic_auth"`，`detail = { "changed": ["enabled","username","password"] }`，只记改了哪些字段，绝不记密码/哈希）。tgall / 频道字段变更另写一条 `system_config.update`（`target = "system_config:tgall"`，`detail = { "changed": ["tgall_enabled","tgall_password","tg_channel_id"] }`，只记字段名，不记密码/频道值）。
- **200**：返回与 GET 相同结构的 `{ basic_auth, tgall, telegram_channel }`（保存后立即生效）。
- 错误：`400 invalid_request`（`issues` 定位 `username` / `password` / `tgall_password` / `tg_channel_id`）；`400 password_required` / `username_required`。

---

## 7. Telegram 通知机器人（M2 追加，M3 改为绑定表）

平台通知与商家通知统一通过 Telegram 机器人发送（替代邮件；邮件逻辑保留为可选）。Bot Token 存 Worker 机密 `TELEGRAM_TZ_BOT_KEY`（不写入仓库）；`TELEGRAM_API_BASE` 在 `wrangler.toml` `[vars]` 中（默认 `https://api.telegram.org`，本地 smoke 可覆盖为 mock）；可选 `TELEGRAM_WEBHOOK_SECRET` 用于校验 webhook 请求头。

**绑定表 `telegram_bindings`**（`migrations/0005_telegram_bindings.sql`）：`id, tenant_id, chat_id, username, first_name, status, fail_count, last_error, created_at, last_ok_at, unbound_at`，`UNIQUE(tenant_id, chat_id)`。`tenant_id = ''` 表示平台管理员订阅；其他值为商家租户绑定。迁移会把旧 `telegram_chats` 的行迁入平台绑定（`tenant_id = ''`）；`telegram_chats` 表保留但不再使用。

### POST `/api/telegram/webhook`（公开）

Telegram Bot API webhook 入口，无需登录。

- 若配置了 `TELEGRAM_WEBHOOK_SECRET`，校验请求头 `X-Telegram-Bot-Api-Secret-Token`；不匹配时忽略该更新（仍返回 200）。
- **始终快速返回 `200 { "ok": true }`**；回复消息通过 `waitUntil` 异步发送。
- 处理 `message.text`（命令支持 `/cmd@botname` 形式）：
  - `/start`（无参数）：回复 `✅ 相册通知机器人正常运转` + chat id 与手动绑定说明（不自动订阅平台通知）；私聊（`chat.type === 'private'`）时附带 `reply_markup.inline_keyboard` 按钮「今日在岗」（`web_app.url = https://photo.welotg.com/tgall`，Mini App 打开聚合页），群聊不带按钮。
  - `/start <token>`：查 KV `tg:bind:<token>`（`{ tenantId, userId }`，TTL 10 分钟）并确认租户存在：
    - 有效 → upsert 该租户绑定（`tenant_id = tenantId`、`status = 'active'`、`fail_count = 0`、清 `last_error` / `unbound_at`）→ 回复 `✅ 已绑定「{tenant.name}」相册通知：到期提醒、新举报会推送到这里。发送 /unbind 可解除绑定。`
    - 无效/过期 → 回复 `绑定链接已过期，请回到商家后台重新获取。`（不建绑定）。
  - `/unbind`：删除该 chat 的所有**租户**绑定（`tenant_id != ''`，平台绑定不受影响）→ 有删除回复 `已解除相册通知绑定。`，没有则回复 `当前没有绑定。`。
  - `/status`：回复平台概况：
    ```
    📊 平台概况
    租户总数：{tenants_total}
    活跃：{active}
    试用中：{trial}
    新线索：{leads_new}
    ```
  - 其他文本：回复 `发送 /start 获取 chat id 并在商家后台绑定；/subscribe 订阅平台通知；/status 查看平台概况`。
- 未配置 `TELEGRAM_TZ_BOT_KEY` 时不发送消息（no-op），仍返回 200。

### 通知路由与发送失败计数

- **平台通知** `notifyTelegram(env, text)`：发给 `tenant_id = '' AND status = 'active'` 的平台绑定。
  - 新店注册 `POST /api/signup` → 平台绑定：

```text
🎉 新店注册
店名：{shop_name}
相册：https://{slug}.{ALBUM_BASE_DOMAIN}
联系人：{contact_name} {whatsapp} {email}
套餐：pro（14 天试用）
```

  - 官网新线索 `POST /api/leads` → 平台绑定：`📩 新线索：{shop_name}｜{contact}｜{phone||'-'}｜{message||'-'}`
  - 公开举报 `POST /api/public/:slug/report` → 平台绑定 + 该租户绑定（同时发）：

```text
🚩 新举报
店铺：{tenant.name}（{slug}）
原因：{reason}
详情：{detail}
```

（未提供 `detail` 时显示 `详情：无`。）
  - Cron 到期提醒（7/3/1 天）→ 平台绑定 + 该租户绑定：`⏰ 到期提醒：{name}（{slug}）将于 {YYYY-MM-DD} 到期（剩余 N 天，当前套餐 {plan}）`
  - Cron 宽限期后自动停用 → 平台绑定 + 该租户绑定：`⛔ 已自动停用：{name}（{slug}），到期日 {YYYY-MM-DD}，宽限期已过`
- **租户通知** `notifyTenant(env, tenantId, text)`：发给 `tenant_id = tenantId AND status = 'active'` 的绑定（该租户的到期提醒、自动停用、相册新举报、商家测试消息）。
- **失败计数**：每次通过绑定发送（`notifyTelegram` / `notifyTenant` / 商家 `test`）：
  - 成功 → `fail_count = 0`、`last_error = NULL`、`last_ok_at = now`。
  - 失败（Telegram 返回 403 bot was blocked、400 chat not found、网络错误等）→ `fail_count + 1`、`last_error = description`；当 `fail_count >= 3` → `status = 'unbound'`、`unbound_at = now`，之后不再向该绑定发送。
  - 未配置 `TELEGRAM_TZ_BOT_KEY` 时不计失败次数。
- 无 token 或发送失败只 `console.error`，不影响主流程。

### GET `/api/admin/telegram`

仅 platform。**200 示例**

```json
{
  "configured": true,
  "webhook": {
    "url": "https://p.welotg.com/api/telegram/webhook",
    "pending_update_count": 0
  },
  "chats": [
    {
      "chat_id": "123456",
      "username": "owner",
      "first_name": "陈店长",
      "status": "active",
      "fail_count": 0,
      "last_error": null,
      "created_at": "2026-12-27 14:00:00",
      "last_ok_at": "2026-12-27T14:05:00.000Z",
      "unbound_at": null
    }
  ]
}
```

- `configured`：是否配置 `TELEGRAM_TZ_BOT_KEY`；未配置时 `webhook` 为 `null`。
- `webhook`：调用 Telegram `getWebhookInfo` 得到 `{ url, pending_update_count, last_error_message? }`；调用失败时 `url: ""`、`last_error_message` 为错误描述。
- `chats`：平台绑定（`telegram_bindings.tenant_id = ''`，含 `unbound` 状态），按 `created_at ASC, chat_id ASC`；不包含商家租户绑定。

### POST `/api/admin/telegram/setup`

仅 platform。调用 Telegram `setWebhook`：

- `url = {APP_BASE_URL}/api/telegram/webhook`（默认 `https://p.welotg.com/api/telegram/webhook`）
- `allowed_updates = ["message"]`
- 若配置了 `TELEGRAM_WEBHOOK_SECRET` 则带 `secret_token`。

审计：`telegram.setup`（`tenant_id = NULL`，`target = "telegram:webhook"`，`detail = { url, ok, description }`）。

**200**：`{ "ok": true, "url": "https://p.welotg.com/api/telegram/webhook", "description": "Webhook was set" }`（Telegram 返回失败时 `ok: false` + `description`）。

错误：未配置 token → `400 { "error": "telegram_not_configured" }`。

### POST `/api/admin/telegram/test`

仅 platform。给平台 `active` 绑定发送 `🔔 相册通知机器人测试消息`（失败按上节计数）；审计 `telegram.test`（`detail = { sent }`）。

**200**：`{ "sent": 2 }`（无 token 或无 active 平台绑定时为 `0`）。

### POST `/api/admin/telegram/channel/test`

仅 platform。向 `platform_settings.tg_channel_id` 配置的频道发送测试消息：`callTelegramApi(env, 'sendMessage', { chat_id: tg_channel_id, text: '🔔 樱花相册频道测试消息：频道已连通，后续会在这里推送各店今日在岗。' })`。

- 未配置频道 → `400 { "error": "channel_not_configured" }`。
- **200**：`{ "ok": true, "description": "Message sent" }`（Telegram 返回失败时 `ok: false` + `description`，如 `Forbidden: bot was blocked by the user`）。
- 审计：`telegram.channel_test`（`tenant_id = NULL`，`target = "telegram:channel"`，`detail = { channel_id, ok, description }`）。

### POST `/api/admin/telegram/menu`

仅 platform。调用 Telegram `setChatMenuButton` 设置机器人菜单按钮：

```json
{ "menu_button": { "type": "web_app", "text": "今日在岗", "web_app": { "url": "https://photo.welotg.com/tgall" } } }
```

- **200**：`{ "ok": true, "description": "Menu button set" }`（失败时 `ok: false` + `description`）。
- 审计：`telegram.menu`（`tenant_id = NULL`，`target = "telegram:menu"`，`detail = { ok, description }`）。

### DELETE `/api/admin/telegram/chats/:chatId`

仅 platform。删除平台绑定（`tenant_id = '' AND chat_id = ?`）；审计 `telegram.chat_delete`（`target = "telegram_chat:<chatId>"`）。

**200**：`{ "ok": true }`；不存在 → `404 not_found`。

---

## 7.5 Cron 定时任务与备份（M3）

`wrangler.toml` 的 `[triggers] crons = ["0 18 * * *"]`（每天 02:00 MYT）触发 Worker 的 `scheduled` 处理器（`workers/api/src/lib/cron.ts` 的 `runScheduled`）。所有日期按 **MYT（UTC+8）** 计算；每次运行输出摘要 `console.log('[cron] scheduled summary:', ...)`。

### 到期提醒（7 / 3 / 1 天）

- 对象：`tenants.status IN ('trial', 'active')`；到期时间：`trial` 取 `trial_ends_at ?? period_ends_at`，`active` 取 `period_ends_at`。
- 按 MYT 日历日计算 `daysLeft`（到期日 − 今天）；`daysLeft ∈ {7, 3, 1}` 时触发。
- 消息：`⏰ 到期提醒：{name}（{slug}）将于 {YYYY-MM-DD} 到期（剩余 N 天，当前套餐 {plan}）`（日期为到期日的 MYT 日期）。
- 同时发给平台绑定（`notifyTelegram`）与该租户绑定（`notifyTenant`）。
- KV 去重：`remind:{tenantId}:{YYYY-MM-DD}:{days}`（TTL 30 天）；同一天重复触发不重复发送。
- 审计：`reminder.sent`（`tenant_id`、`target = "tenant:<id>"`、`detail = { days, date, plan, sent_platform, sent_tenant }`）。

### 宽限期后自动停用

- 条件：`到期时间 + 3 天宽限 < now` 且 `status IN ('trial', 'active')`。
- 更新 `tenants.status = 'suspended'`；审计 `tenant.auto_suspend`（`detail = { date, previous_status, sent_platform, sent_tenant }`）。
- 通知平台绑定 + 该租户绑定：`⛔ 已自动停用：{name}（{slug}），到期日 {YYYY-MM-DD}，宽限期已过`。
- 宽限期内（到期后 ≤ 3 天）不提醒也不停用；公开接口仍可访问，后台只读（见「租户状态」）。

### 每日备份到私有 R2 bucket

- 导出全部表：`tenants`、`users`（**不含 `password_hash`**）、`zones`、`staff`、`media`、`shop_settings`、`channels`、`plans`、`invoices`、`leads`、`audit_logs`、`telegram_chats`、`telegram_bindings`；每表按 `LIMIT 500 OFFSET` 分批读取。
- 写入独立私有 R2 bucket `kl-album-backup`（绑定 `BACKUP_BUCKET`，无自定义域、r2.dev 关闭）：`backups/kl-album-YYYY-MM-DD.json`（MYT 日期），`Content-Type: application/json`，`Cache-Control: private, no-store`；内容 `{ generated_at, date, tables, counts }`（配置 `BACKUP_ENCRYPTION_KEY` 时为 AES-256-GCM 密文 envelope `{ v, alg, iv, data }`）。媒体 bucket `kl-album-media`（`pimg.welotg.com`）不再写入备份。
- 保留最近 7 天：列出备份 bucket `backups/` 下匹配 `kl-album-YYYY-MM-DD.json` 的对象，按日期倒序保留 7 个（含今日），删除更早的。
- 审计：`system.backup`（`tenant_id = NULL`、`target = "backup:<key>"`、`detail = { key, size, counts, deleted }`）。

---

## 8. 静态资源与占位路由

- `/app` 与 `/app/*`：由 Worker 处理。`/app/assets/*` 或最后一段带文件扩展名 → 直接取静态文件（不存在返回 JSON 404）；其余路径返回 `/app/index.html`（商家后台 SPA 回退）。
- `/admin`、`/admin/*`、`/signup`：由 Worker 处理，与 `/app` 相同的 `serveAppShell` 逻辑（返回 `/app/index.html`；`/admin/assets/*` 或带扩展名路径直接取静态文件）。`wrangler.toml` 的 `run_worker_first` 已包含 `"/admin"`、`"/admin/*"`、`"/signup"`。
- 其余非 `/api`、`/media` 路径：由 Workers Static Assets 托管 `dist/`（相册 SPA 回退到 `dist/index.html`）；Worker 兜底同样回退到 `/index.html`。
- 未知 `/api` 与 `/api/*` → `404 { "error": "not_found" }`。

---

## 9. 给前端线程的注意事项

1. **同源请求**：生产环境前端与 API 同源；本地 Vite 已代理 `/api`、`/media` 到 `http://127.0.0.1:8787`（`changeOrigin: false`）。Cookie 为 `SameSite=Lax`，同源 fetch 默认携带；如用 `fetch` 显式配置，请加 `credentials: "same-origin"`。
2. **登录态**：页面加载先调 `GET /api/auth/me`；401 跳 `/app/login`。登录成功响应已含 `user/tenant/plan`，可直接写入状态。
3. **状态轮询**：相册页轮询 `GET /api/public/:slug/status`（60 秒，`document.visibilityState === 'hidden'` 时暂停，切回立即刷新）。`/status` 有约 12 秒服务端缓存，后台改状态后相册最迟约 12 秒 + 轮询间隔生效；如需立即刷新可同时重拉 `/staff`。
4. **状态徽章**：`free` 绿、`busy` 红（可用 `end_time` 算剩余分钟，到点本地也可自行回 `free`）、`wait` 黄、`off` 灰（公开接口不返回 `off`）。
5. **上传**：`FormData` 字段名 `file`（可选 `type`）；不要手动设置 `Content-Type`。错误码按 `413 file_too_large`、`415 unsupported_type`、`403 quota_exceeded`（看 `resource`）分别提示。图片前端压缩到 ≤ 5MB，视频 ≤ 20MB。
6. **媒体展示**：直接用 `media[].url`（`/media/...`），视频用 `<video src>`，Range 已支持拖动。
7. **配额展示**：`GET /api/app/staff` 的 `quota` 与 `GET /api/app/zones` 的 `quota` 可直接用于用量条。
8. **停用/到期**：公开接口 `403 suspended` 时相册显示「暂停服务」页；后台写操作 `403 tenant_suspended` 时提示续费并禁用写按钮（GET 仍可展示数据）。
9. **角色**：`staff` 角色访问 `/api/app/*` 会得到 `403 forbidden`（M1 不做技师自助端）；`frontdesk` 不显示团队管理与续费入口（调用会 403）。
10. **CSRF**：浏览器写请求会自动带 `Origin`，同源/本地开发均通过；不要从其他域名直接调用写接口。
11. **`/api/app/staff` 含软删除记录**：列表展示时按 `active === 1` 过滤，或用于「已下架」分组。
12. **`created_at` 格式**：为 `YYYY-MM-DD HH:MM:SS`（UTC，无 `Z`），前端展示时按 UTC 解析（`new Date(s.replace(" ", "T") + "Z")`）。
13. **注册页（`/signup`）**：`POST /api/signup` 校验失败返回 `400 { error: "validation_failed", fields: { ... } }`，按 `fields` 的键定位输入框、按错误码（`required` / `too_long` / `invalid_whatsapp` / `invalid_email` / `too_short` / `weak_password` / `invalid_slug` / `reserved_slug`）显示提示；`409 email_taken` / `slug_taken` 单独提示；`400 captcha_invalid` 提示验证码错误或已过期并刷新验证码。表单先调 `GET /api/signup/captcha` 展示图形验证码（点击图片刷新），提交时带 `captcha_id` + `captcha_code`；提交失败后自动刷新验证码。slug 输入框可实时调 `GET /api/signup/check-slug?slug=`，返回 `{ available, reason? }`。注册成功 201 已自动登录（Cookie 已写入），直接跳 `admin_url` 或 `/app/`；`route_status` 为 `pending`/`failed` 时相册子域名可能尚未生效，提示稍候或联系平台。已登录用户访问 `/signup` 直接跳对应后台（`platform` → `/admin/`，其他 → `/app/`）。
14. **总控后台（`/admin`、`/admin/*`）**：与商家后台共用同一 SPA shell 与登录接口 `POST /api/auth/login`（平台管理员 `role = "platform"`，`tenant`/`plan` 为 `null`）。所有 `/api/admin/*` 需 platform 角色，非 platform 返回 `403 forbidden`。`/admin` 与 `/signup` 由 Worker 返回 `/app/index.html`（前端路由自行按 `location.pathname` 分发）。
15. **代登录横幅**：`GET /api/auth/me` 返回 `impersonated: true` 时显示横幅（可用 `impersonated_by` 显示「由 XX 代登录」），并提供「返回管理后台」按钮：调用 `POST /api/auth/exit-impersonation` 换回平台管理员会话后跳 `/admin/`（失败时回退 `POST /api/auth/logout` 后跳 `/admin/`）。代登录 session 对 `/api/app/*` 读写均可用，但访问 `/api/admin/*` 会 `403`。
16. **总控租户详情**：`GET /api/admin/tenants/:id` 的 `tenant.route_status`（`active | pending | failed`）与 `tenant.route_error` 用于展示子域名路由状态；`failed`/`pending` 时提供「重新开通路由」按钮调 `POST /api/admin/tenants/:id/provision-route`。`audit[].detail` 是 JSON 字符串，展示前需 `JSON.parse`。
17. **总控写操作返回**：`PATCH /api/admin/tenants/:id`、`suspend`、`resume`、`extend-trial`、`domain` 均返回 `{ tenant }`；`PATCH /api/admin/plans/:id` 返回 `{ plan }`；`PATCH /api/admin/leads/:id` 返回 `{ lead }`；`provision-route` 返回 `{ route_status, route_error? }`；`impersonate` 返回 `{ ok: true, redirect: "/app/" }`（同时 `Set-Cookie`）。
18. **总控列表分页**：租户/线索每页 20，审计每页 50；响应含 `page`、`page_size`、`total`。`search` 同时匹配 slug、店名与 owner 邮箱。
19. **总控 Telegram 通知页**：`GET /api/admin/telegram` 返回 `{ configured, webhook, chats }`；`configured=false` 时提示需在 Cloudflare 配置机密 `TELEGRAM_TZ_BOT_KEY`；`configured=true` 时提供「设置 Webhook」按钮调 `POST /api/admin/telegram/setup`（返回 `{ ok, url, description }`）、「发送测试消息」调 `POST /api/admin/telegram/test`（返回 `{ sent }`）、chat 列表每行可删除 `DELETE /api/admin/telegram/chats/:chatId`。`webhook.url` 为空表示尚未设置 webhook；`last_error_message` 存在时展示告警。用户需在 Telegram 里给机器人发 `/start` 才会出现在 `chats` 中。

20. **M3 总控发票**：`GET /api/admin/invoices?status=&tenant_id=&page=` 返回 `{ items, total, page, page_size: 20 }`，列表项含 `tenant_name` / `tenant_slug` / `cycle`；`POST /api/admin/invoices/:id/mark-paid` body `{ method? }`（默认 `bank_transfer`；可选 `bank_transfer | duitnow | stripe | cash`）返回 `{ invoice, tenant }`；`POST /api/admin/invoices/:id/void` 返回 `{ invoice }`。非 `unpaid` 状态返回 `409 invalid_state`，前端应提示并刷新列表。
21. **M3 官网线索**：官网联系/试用表单可直接 `POST /api/leads`（`{ shop_name, contact, phone?, email?, message? }`），成功 `201 { ok: true }`；同 IP 5 次/小时，超限 `429 rate_limited`；校验失败 `400 invalid_request`（`issues` 定位字段）。
22. **M3 自定义域名**：总控绑定域名 `POST /api/admin/tenants/:id/domain` 成功返回 `{ ok: true, tenant, custom_domain, custom_hostname_id, custom_hostname_status }`；Cloudflare 失败时仍返回 200 `{ ok: false, manual_required: true, error, guidance }`，前端应展示 `guidance` 并提示按文档在 Cloudflare 控制台开通 Cloudflare for SaaS 后重试。`GET /api/admin/tenants/:id/domain/status` 返回 `{ custom_domain, custom_hostname_status, ssl_status?, verification? }`；`DELETE /api/admin/tenants/:id/domain` 返回 `{ ok: true, tenant }`。相册前端在自定义域名下先调 `GET /api/public/resolve?host=<location.hostname>` 取 `slug`（404 时显示未找到/暂停页）。
23. **M3 商家 Telegram 绑定**：商家后台「Telegram 通知」设置区用 `GET /api/app/telegram` 展示 `configured` / `bot_username` / `bindings`（`status === 'unbound'` 显示「未绑定」，可展示 `last_error`）；「连接 Telegram 机器人」按钮调 `POST /api/app/telegram/bind-link` 拿 `url`（`https://t.me/<bot>?start=<token>`，600 秒内有效）并展示链接/二维码；手动填 chat id 调 `POST /api/app/telegram/bind`（失败 `400 telegram_send_failed` + `description`，提示先给机器人发 `/start`）；「发送测试」调 `POST /api/app/telegram/test` 返回 `{ sent }`；解绑调 `DELETE /api/app/telegram/bindings/:chatId`。写操作仅 owner（frontdesk 403），停用租户写操作 403 `tenant_suspended`。
24. **M3 账号自助修改**：总控左下角/商家后台账号设置可调 `PATCH /api/auth/account`（`{ name?, email?, current_password, new_password? }`）；`current_password` 必填，错误返回 `400 wrong_password`（不要按 401 处理跳登录）；改邮箱重复 `409 email_taken`；改密码后当前 session 保持有效；成功返回 `{ user }`，前端更新本地用户信息。
25. **M3 总控 Telegram 页**：`GET /api/admin/telegram` 的 `chats` 现为平台绑定（含 `status` / `fail_count` / `last_error` / `last_ok_at` / `unbound_at`）；`unbound` 的绑定可展示为「已解绑/发送失败」并允许删除；`DELETE /api/admin/telegram/chats/:chatId` 只删平台绑定。
26. **M3 Cron 通知文案**：到期提醒 `⏰ 到期提醒：...`、自动停用 `⛔ 已自动停用：...`、新线索 `📩 新线索：...`；商家绑定的 Telegram 会收到本店到期提醒/自动停用/新举报，平台绑定收到全部平台通知。
27. **总控「系统配置」页（`/admin/system`）**：导航位于「审计日志」下方；调用 `GET/PATCH /api/admin/system-config` 配置 Basic Auth 门禁。保存账号密码后需再开启开关；生产环境只要已存账号密码即强制生效（忽略开关关闭）。开启后浏览器访问 `/admin` 与 `/api/admin/*` 会弹出 Basic Auth 登录框（同源同 realm 自动携带凭据）。

---

## 10. 与 brief 的已知偏差 / 补充

- `wrangler.toml` 的 `run_worker_first` 额外包含 `"/api"`（精确路径），使 `GET /api` 也返回 JSON 404 而不是落入相册 SPA。
- `[[d1_databases]]` 增加 `migrations_dir = "migrations"` 与 `migrations_pattern = "migrations/[0-9]*.sql"`，避免 `wrangler d1 migrations apply` 把 `seed.sql` 当成迁移执行；seed 通过 `npm run db:seed:local` 单独执行。
- 后台写操作的停用判断使用 `isTenantSuspended`：除 `suspended` / `cancelled` 外，`active`/`trial` 到期超过 3 天宽限也视为停用（与公开接口一致，符合手册 §7.3「宽限期后后台只读」）。
- `GET /api/app/team` 的 items 额外包含 `staff_id`（便于编辑 `role = staff` 的账号）。
- 举报 `leads.message` 在同时提供 `reason` 与 `detail` 时用换行符拼接。
- `POST /api/public/:slug/report`（10 次/分钟/IP）与 `/track`（120 次/分钟/IP）加了 IP 限流。
- 新增技师/分类未传 `sort` 时默认追加到末尾（`MAX(sort) + 1`），而非固定 0。
- `POST /api/app/billing/renew` 的 `period_start` 在当前 `period_ends_at` 未来时从该日期续接，否则从当前时间起算。
- 平台管理员登录返回 `tenant: null, plan: null`。
- 团队创建/更新、技师创建/更新中的 `outcall`、`active`、`watermark` 同时接受 `0/1` 与布尔值。

### M2 补充 / 偏差

- **slug 归一化**：`check-slug` 与注册的 `slug` 均先 `trim` 并转小写；校验顺序为「保留词 → 格式 → 已占用」（`demo`、`www` 等保留词返回 `reserved`/`reserved_slug`，即使长度不足 5 位）。
- **注册校验错误格式**：`POST /api/signup` 用 `400 { error: "validation_failed", fields }`（brief 要求），与 M1 的 `400 invalid_request` + `issues` 不同；`/api/admin/*` 仍用 `invalid_request` + `issues`。
- **注册限流**：`POST /api/signup` 5 次/小时/IP（含校验失败请求）；`GET /api/signup/check-slug` 20 次/分钟/IP；`GET /api/signup/captcha` 20 次/分钟/IP。
- **邮箱/slug 冲突顺序**：先查邮箱（`409 email_taken`），再查 slug（`409 slug_taken`）。
- **自动 slug**：随机 6 位小写字母数字（`a-z0-9`），冲突重试；极端情况下退化为 8/10 位。
- **无 `CF_API_TOKEN`**：注册保持 `route_status = "pending"`；`provision-route` 对已 `active` 租户保持 `active`，否则置 `pending` 并清空 `route_error`。
- **路由已存在判定**：CF API 返回错误码 `10020` 或错误消息匹配 `already exists` / `duplicate` / `route exists` 视为成功（`active`）。
- **欢迎邮件**：通过 `waitUntil` 异步发送，不阻塞注册响应；无 `RESEND_API_KEY` 或发送失败只记日志。
- **`POST /api/admin/tenants/:id/domain`**：M2 选择「保存字段 + 审计 `tenant.domain`」，Cloudflare for SaaS Custom Hostname 绑定与证书签发留到 M3。
- **`GET /api/admin/stats`**：`expiring_30d` 含已过期未处理租户；`mrr` 为 `active` 租户按当前套餐 `price_month` 求和；`recent_signups` 取最近 5 条。
- **`extend-trial` 恢复 trial 条件**：`status = "suspended"` 且 `period_ends_at` 为空（试用租户）；其他状态不变。
- **`impersonate` 无可用 owner**：返回 `404 { error: "owner_not_found" }`。
- **`GET /api/admin/tenants` 列表项**：额外包含 `route_error`；`counts.staff` 只统计 `active = 1`。
- **`suspend` / `resume` / `extend-trial` / `domain` 响应**：统一 `{ tenant }`；`PATCH /api/admin/tenants/:id` 即使没有字段变化也会写一条 `tenant.update` 审计（`changes` 为空对象）。
- **`GET /api/admin/audit`**：`action` 为精确匹配；`tenant_name` / `user_email` 通过 LEFT JOIN 得到。
- **登录响应**：额外包含 `impersonated: false`；`GET /api/auth/me` 普通 session 返回 `impersonated: false`（不省略），代登录 session 额外带 `impersonated_by`。
- **`PATCH /api/admin/plans/:id`**：`custom_domain` / `staff_portal` 同时接受 `0/1` 与布尔值；`store_max` 为 1–99 的整数。
- **`/admin`、`/admin/*`、`/signup` SPA shell**：返回 `/app/index.html`；`/admin/assets/*` 与带扩展名路径直接取静态文件（不存在 JSON 404）。
- **`scripts/smoke.mjs`**：媒体 URL 断言兼容 `MEDIA_BASE_URL`（`https://pimg.welotg.com/...`）与相对 `/media/...` 两种形式；原 `/api/admin/*`、`/api/signup` 的 501 占位断言已更新为 M2 行为。

### M2 追加（Telegram + 关闭 workers.dev）

- **`migrations/0003_telegram.sql`**：`telegram_chats(chat_id PK, username, first_name, created_at)`（`IF NOT EXISTS`）。
- **Telegram 通知**：注册成功与公开举报通过 `waitUntil` 给 `telegram_chats` 所有 chat 发通知；无 `TELEGRAM_TZ_BOT_KEY` 或发送失败只记日志，不影响主流程。邮件逻辑保留为可选（有 `RESEND_API_KEY` 才发）。
- **Webhook**：`POST /api/telegram/webhook` 始终返回 `200 { ok: true }`；配置 `TELEGRAM_WEBHOOK_SECRET` 时校验 `X-Telegram-Bot-Api-Secret-Token`，不匹配时忽略更新（仍 200）。`/start` 会 upsert chat（重复 `/start` 更新 username/first_name）；`/status` 不 upsert。
- **举报通知详情**：`detail` 为空时显示 `详情：无`。
- **`POST /api/admin/telegram/setup`**：未配置 token 返回 `400 telegram_not_configured`；Telegram API 失败时仍返回 200 `{ ok: false, url, description }` 并写审计。
- **`POST /api/admin/telegram/test`**：无 token 或无 chat 时返回 `{ sent: 0 }`（不报错）。
- **`DELETE /api/admin/telegram/chats/:chatId`**：chat 不存在返回 `404 not_found`。
- **`GET /api/admin/telegram`**：未配置 token 时 `webhook: null`；`getWebhookInfo` 失败时返回 `{ url: "", pending_update_count: 0, last_error_message }`。
- **`wrangler.toml`**：`workers_dev = false`、`preview_urls = false`（只用自定义域名 `p.welotg.com` / `{slug}.welotg.com`）；`[vars]` 增加 `TELEGRAM_API_BASE = "https://api.telegram.org"`。`TELEGRAM_TZ_BOT_KEY` 为 Worker 机密（用户已在 Cloudflare 控制台添加，不写入仓库）；`TELEGRAM_WEBHOOK_SECRET` 为可选机密。
- **本地 Telegram smoke**：使用独立端口 18895（带 mock token）/ 18896（无 token）与独立 state 目录 `.wrangler/state-tg`，mock Telegram API 监听 `127.0.0.1:18798`；命令见 README。

### M3 补充 / 偏差

- **迁移**：`migrations/0004_m3.sql`（`invoices.cycle TEXT NOT NULL DEFAULT 'month'`、`tenants.custom_hostname_id`、`tenants.custom_hostname_status`）；`migrations/0005_telegram_bindings.sql`（`telegram_bindings` 表 + 把旧 `telegram_chats` 行迁为平台绑定 `tenant_id = ''`）。`telegram_chats` 表保留但不再读写。
- **`POST /api/app/billing/renew`**：新增写入 `invoices.cycle`（`month` / `year`）；`GET /api/app/billing` 与总控发票列表返回的发票均含 `cycle`。
- **`mark-paid` 的发票周期**：除更新租户外，同步把发票的 `period_start` / `period_end` 更新为实际生效周期（以标记已付时的租户 `period_ends_at` 为准）；`paid_at` 为 ISO 8601 UTC 字符串。
- **`mark-paid` 空 body**：允许不带 body 或空 body（默认 `bank_transfer`）；非法 JSON → `400 invalid_request`；非法 `method` → `400 invalid_request`（`issues[].path = "method"`）。
- **`void` 审计**：`detail = { invoice_id }`；`tenant_id` 取发票所属租户。
- **Cron 日期口径**：到期日、`daysLeft`、备份文件名均按 MYT（UTC+8）日历日；自动停用按精确时间 `到期时间 + 3 天 < now`（与 `isTenantSuspended` 一致）。
- **Cron 提醒去重**：KV key `remind:{tenantId}:{YYYY-MM-DD}:{days}`，TTL 30 天；提醒同时发平台绑定与租户绑定，审计 `detail` 记录 `sent_platform` / `sent_tenant`。
- **Cron 备份**：写入独立私有 bucket `kl-album-backup`（`BACKUP_BUCKET`），媒体 bucket `kl-album-media` 不再存放备份；`users` 导出列不含 `password_hash`；额外包含 `telegram_bindings`；保留策略为按日期倒序保留最近 7 个 `backups/kl-album-YYYY-MM-DD.json`（含今日），删除更早的；`system.backup` 审计 `detail` 含 `key` / `size` / `counts` / `deleted`。
- **`wrangler.toml`**：`run_worker_first` 增加 `"/__scheduled"`，使 `wrangler dev --test-scheduled` 的 `/__scheduled` 中间件能拦截到请求（生产环境该路径仍回退到 SPA shell，无副作用）。
- **`POST /api/leads`**：限流在参数校验之前计数（与 `/api/signup` 一致）；可选字段空字符串按未提供处理；`email` 提供时校验格式。
- **自定义域名**：`POST /api/admin/tenants/:id/domain` 成功响应为 `{ ok: true, tenant, custom_domain, custom_hostname_id, custom_hostname_status }`（保留 `tenant` 兼容 M2 前端）；失败降级响应严格为 `{ ok: false, manual_required: true, error, guidance }`。同域名且已有 `custom_hostname_id` 时改为 GET 刷新，不重复创建；更换域名时尽力删除旧 custom hostname（失败忽略）。`GET domain/status` 刷新成功会回写 `tenants.custom_hostname_status`；失败返回已存状态。`DELETE domain` 返回 `{ ok: true, tenant }`。
- **商家自定义域名（SAAS-31）**：新增 `GET/POST/DELETE /api/app/domain`（§3.7），与总控共用 `workers/api/src/lib/domain.ts` 的绑定/刷新/删除逻辑；`GET` 返回 `allowed`（非旗舰版不报错），`POST`/`DELETE` 非旗舰版 `403 plan_not_allowed`；`POST` 每租户限流 10 次/小时（KV `rl:domain:<tenantId>`，校验与查重通过后计数）；`cname_target` 取 `APP_BASE_URL` 主机名（默认 `p.welotg.com`）；商家侧 CF 失败 `guidance` 为面向商家的说明（总控仍保留原 Cloudflare 控制台说明）。
- **`GET /api/public/resolve`**：仅按 `custom_domain` 匹配（不解析 `*.welotg.com` 子域名），且要求 `custom_hostname_status = 'active'`（OG 抓取同理）；`host` 自动去端口/末尾点并转小写；不检查租户停用状态。
- **`PATCH /api/auth/account`**：`current_password` 始终必填（即使只改名称）；错误密码返回 `400 wrong_password`（非 401）；校验错误统一 `400 invalid_request` + `issues`（`new_password` 的 `message` 为 `too_short` / `too_long` / `weak_password`）；审计 `detail.changes.password = { changed: true }`，不记录密码明文或哈希。
- **Telegram 绑定**：`sendTelegramMessage` 返回 `{ ok, error_code?, description? }`；`notifyTelegram` 只发平台绑定（`tenant_id = ''`），`notifyTenant` 发租户绑定；发送失败计数与 3 次自动 `unbound` 仅针对通过绑定的通知发送（webhook 直接回复不计入绑定失败次数）；未配置 token 时不计失败次数。`GET /api/app/telegram` 的 `bot_username` 通过 `getMe` 获取并缓存 KV `tg:bot_username` 1 天（失败不缓存，返回 `null`）。
- **`POST /api/app/telegram/bind`**：`chat_id` 接受字符串或数字，trim 后必须纯数字；先发测试消息成功才 upsert 绑定；失败返回 `400 { error: "telegram_send_failed", description }`。
- **`DELETE /api/app/telegram/bindings/:chatId`**：幂等，始终 `200 { ok: true }`（不存在也返回 ok）。
- **`GET /api/admin/telegram`**：`chats` 改为平台绑定（`telegram_bindings.tenant_id = ''`，含 `status` / `fail_count` / `last_error` / `last_ok_at` / `unbound_at`）；`DELETE /api/admin/telegram/chats/:chatId` 只删除平台绑定，不存在仍 `404 not_found`。
- **举报通知**：同时发平台绑定与该租户绑定（`Promise.all`，`waitUntil`）。
- **`scripts/smoke-m3.mjs`**：自包含脚本，会自行应用本地迁移、启动 mock Telegram（18798）/ mock CF（18799）/ `wrangler dev --test-scheduled`（18895，state `.wrangler/state-tg`），结束时清理测试数据、备份对象并停止 dev/workerd 与 mock 进程。

### 聚合相册 tgall（第一期）

- **迁移**：`migrations/0011_tgall.sql`（`shop_settings.area TEXT`、`shop_settings.listed INTEGER NOT NULL DEFAULT 0`）；`seed.sql` 的 demo 店铺设置 `area = '武吉免登'`、`listed = 1`。
- **平台配置**（`platform_settings`，`lib/systemConfig.ts` `loadTgallSettings`）：`tgall_password`（默认 `1234`，`^\d{4}$`）、`tgall_enabled`（默认开启，`'0'` 关闭）、`tg_channel_id`（默认空串，`@username` 5–32 位字母数字下划线 或 `-?\d{5,20}`）。
- **保留 slug**：`RESERVED_SLUGS` 增加 `tgall`。
- **公开接口**：`GET /api/public/tgall/gate`、`POST /api/public/tgall/unlock`、`GET /api/public/tgall`（注册在 `/:slug` 路由之前）；Cookie `kl_tgall` + KV `tgall:<token>` TTL 12 小时；同 IP 错 3 次锁 10 分钟（KV `tgallfail:<ip>` / `tgatellock:<ip>`）。
- **总控**：`GET/PATCH /api/admin/system-config` 增加 `tgall` / `telegram_channel`；`POST /api/admin/telegram/channel/test`、`POST /api/admin/telegram/menu`；审计 `telegram.channel_test` / `telegram.menu`。
- **机器人**：`sendTelegramMessage` 支持 `reply_markup`；私聊 `/start` 回复带 inline_keyboard 按钮「今日在岗」（web_app `https://photo.welotg.com/tgall`）。
- **商家后台**：`GET/PATCH /api/app/shop` 与 `GET /api/public/:slug` 增加 `area` / `listed`；`apps/web` 店铺页增加「区域 / 商圈」输入框与「加入聚合曝光」开关。
- **聚合页**：`apps/web/src/site/TgallPage.tsx`（`photo.welotg.com/tgall`，H5 手机优先、官网红色系）：密码门（4 位密码 + 数字键盘 + 错误提示 + 锁定倒计时）→ 区域筛选胶囊 + 店铺卡片（店名、区域、在岗人数、最多 3 张缩略图、红色「查看相册」按钮）；空态「暂无店铺」；`document.title = "今日在岗 · 樱花相册"`。
- **总控页面**：`apps/web/src/pages/admin/AdminSystem.tsx` 在 Basic Auth 卡片下增加「聚合相册 tgall」与「Telegram 频道」两张卡片（开关、4 位密码、频道 ID、保存、发送测试消息、设置机器人菜单按钮）。
- **smoke**：`scripts/smoke.mjs` 覆盖 tgall 默认 1234 解锁、未解锁 401、只列 `listed=1` 且 active/trial、排序、错 3 次锁 10 分钟、商家 `area`/`listed`；`scripts/smoke-m3.mjs` 覆盖总控 `tgall_password`/`tgall_enabled`/`tg_channel_id`、频道测试（mock Telegram API 成功/失败）、菜单按钮；`scripts/smoke-telegram.mjs` 覆盖 `/start` 私聊按钮与群聊不带按钮。

### 访问统计（SAAS-46）

- **迁移**：`migrations/0012_visits.sql`（`visits` 明细表：`tenant_id` / `event_type` / `staff_id`（可空）/ `ip_hash` / `chan` / `sid` / `hour_bucket`（`YYYY-MM-DD-HH` MYT）/ `created_at`；唯一去重索引 `(tenant_id, event_type, COALESCE(staff_id, ''), ip_hash, hour_bucket)`；索引 `(tenant_id, created_at)`、`(tenant_id, event_type, hour_bucket)`、`(tenant_id, hour_bucket)`、`(hour_bucket)`；`visit_daily(tenant_id, date, home_pv, detail_pv, uv, PRIMARY KEY(tenant_id, date))`）。
- **商家标记 cookie**：登录成功（`POST /api/auth/login`）、注册自动登录（`POST /api/signup`）、总控代登录（`POST /api/admin/tenants/:id/impersonate`）额外写 `kl_staff=1; Path=/; SameSite=Lax; Max-Age=31536000`（非 HttpOnly，相册 JS 可读）；请求主机为 `welotg.com` 或其子域时加 `Domain=.welotg.com`，本地 `127.0.0.1` / `localhost` 不设 Domain；https 时加 `Secure`。
- **相册上报**：`apps/album` 在密码门解锁并加载相册列表后上报 `home_view`，打开技师详情抽屉时上报 `detail_view`（`postVisit` 优先 `navigator.sendBeacon`，不可用或返回 false 时回退 `fetch keepalive`）；`chan` / `sid` 从 URL 参数读取（`resolveChan` / `resolveSid`，sessionStorage 记住），校验 `[A-Za-z0-9_.-]{1,64}` 后透传；检测到 `kl_staff=1` cookie 时不上报；上报失败不影响页面。
- **Cron**：`wrangler.toml` 增加每小时触发 `0 * * * *`（保留每日 `0 18 * * *`）；`scheduled` 按 `controller.cron` 分流：每小时任务 `runHourly` 按日期从 `visits` 重算 `visit_daily`（`INSERT OR REPLACE`，幂等；`uv = COUNT(DISTINCT ip_hash)`）并删除 30 天前（保留含今日 30 天）的 `visits` 明细；每日任务保持提醒/自动停用/备份/Telegram webhook 不变。
- **`GET /api/app/visits`**：今日数据实时读 `visits`；历史累计/过去 14 天趋势读 `visit_daily`，近 15 天技师 Top 10 的历史部分读 `visits`（30 天保留期内），三者用 Cache API 缓存 1 小时（key 含租户与 MYT 日期，跨日自动重算）；今日技师详情次数实时合并进 Top 10。
- **商家后台首页**：`apps/web/src/components/VisitsCard.tsx`（`data-testid="visits-card"`）展示今日访问 / 今日详情浏览 / 累计访问（首页 + 详情合计）、近 15 天双色柱状 SVG 迷你图（`visits-trend`）、近 15 天技师详情 Top 10（`visits-top-staff`，无数据空态 `visits-top-empty`）；不展示联系点击（`wa_click` 仍只走 `/track` KV 计数）。
- **smoke**：`scripts/smoke.mjs` 覆盖 `/visit` 上报字段、同 IP 同小时去重、不同 IP 累加、chan/sid 校验、跨租户/inactive 技师拒绝、`kl_staff=1` 与 session cookie 排除、停用租户不记录、`/api/app/visits` 今日/累计/15 天趋势/近 15 天 Top10、Cache API 1 小时缓存命中与失效重算；`scripts/smoke-m3.mjs` 覆盖每小时 Cron 聚合（home_pv/detail_pv/uv）、幂等与 30 天明细清理。

### 分类改名、注册不建默认分区、相册 chips / 底部 / 微信 QQ 联系方式（SAAS-49）

- **迁移**：`migrations/0013_shop_wechat_qq.sql`（`shop_settings.wechat TEXT`、`shop_settings.qq TEXT`）。
- **注册**：`POST /api/signup` 不再创建默认「A区」分区，新租户 `zones` 为空。
- **改名**：商家后台 / 总控 / 官网文案「分区」统一改「分类」（「分区管理」→「分类管理」）；API 字段与错误码仍为 `zone` / `zone_id` / `zone_max` / `invalid_zone`。
- **公开相册**：`GET /api/public/:slug` 返回 `shop.wechat` / `shop.qq`、`zones[].staff_count`（`active = 1` 的技师数）、`has_outcall`（是否存在 `active = 1` 且 `outcall = 1` 的技师）。相册顶部 chips：仅显示有上架技师的分类；有上架技师分类时才显示「全部」；`has_outcall` 为真才显示「可外出」；都没有则不显示 chips 行。相册底部：统一只显示纯分割线（`.list-end`），不显示「{店名}联系方式」文字（SAAS-52 起不再按联系方式有无分支）。
- **相册详情抽屉**：联系方式改为一排小方形图标按钮（WhatsApp / Telegram / 微信 / QQ）；WhatsApp / Telegram 保持原跳转逻辑，微信 / QQ 点击复制号码并在屏幕中央弹出黑底提示（3 秒渐隐：「微信号已复制」/「QQ号已复制」）。
- **商家后台**：店铺页新增「微信号」「QQ 号」输入框（`PATCH /api/app/shop` 支持 `wechat` / `qq`，空字符串归一化为 `null`）。
- **smoke**：`scripts/smoke.mjs` 覆盖公开接口 `wechat/qq/staff_count/has_outcall` 与 `PATCH /api/app/shop` 的 `wechat/qq` 校验/清空/恢复；`scripts/smoke-m2.mjs` 覆盖注册不建默认分区、新租户公开相册 zones 为空与 `has_outcall = false`。

### 安全加固（审计修复：P1-2 审计 / P1-3 域名 / P2-11 fail-closed / P2 批次）

- **迁移**：`migrations/0015_rate_limits_and_indexes.sql` 新增 `rate_limits(key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL)` 及索引：`users(lower(email))`、`tenants(lower(custom_domain))`、`audit_logs(tenant_id, created_at)`、`audit_logs(created_at)`、`audit_logs(action, created_at)`、`invoices(created_at)`、`invoices(status)`、`leads(status, created_at)`、`leads(created_at)`、`staff(tenant_id, zone_id)`、`zones(tenant_id, sort)`。
- **限流/失败计数原子化**：`workers/api/src/middleware/rateLimit.ts` 的 `consumeRateLimit` / `hitCounter` / `resetCounter` 改为 D1 `rate_limits` 单条 `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`（替代 KV 读-改-写）。覆盖所有 `rl:*`（登录、注册、验证码、上传、续费、举报、访问上报、公开读等）、相册密码门 `gatefail:<slug>:<ip>` 与 tgall `tgallfail:<ip>`（仍错 3 次锁 10 分钟，锁定时间戳存 KV `gatelock:` / `tgatellock:`）、Basic Auth 失败 `rl:basic-auth:<ip>`、`track:<slug>:<day>:<event>:<chan>`。`runHourly` 顺带清理 `rate_limits.expires_at <= now` 的过期行。
- **商家写操作审计（P1-2）**：`/api/app/*` 写操作补 `audit_logs`：`staff.create`、`staff.update`、`staff.delete`、`staff.status`、`staff.reset_free`、`media.upload`、`media.cover`、`media.delete`、`shop.update`、`zone.create`、`zone.update`、`zone.delete`、`team.create`、`team.update`、`invoice.create`（提交续费账单）、`telegram.bind`、`telegram.unbind`、`telegram.test_message`、`tenant.domain` / `tenant.domain_remove`（经 `lib/domain.ts`）；认证侧 `user.login`（`detail = { email, role, ip }`）与 `user.logout`（`detail = { role, ip }`）。`detail` 只记录字段名/标识/数量，**不记录密码、密码哈希、gate_password 值**。审计写入失败只记 console.error，不影响业务响应。
- **自定义域名（P1-3）**：`PATCH /api/admin/tenants/:id` 的 `custom_domain` 不再直接写库，而是统一走 Cloudflare for SaaS 流程（新域名：删旧 hostname → 创建新 hostname；`null`：删除 hostname 并清空字段），仍写 `tenant.update` 的 `changes.custom_domain`。`POST /api/admin/tenants/:id/domain` 与 `POST /api/app/domain` 成功响应新增可选 `verification`（Cloudflare `ownership_verification`）。`GET /api/public/resolve` 与 `lib/og.ts` 的自定义域名匹配只认 `custom_hostname_status = 'active'`；仅写库、状态为空/pending/manual_required 的域名不再被解析或用于 OG 抓取（需在总控重新绑定/刷新为 active）。
- **fail-closed 与不回传明文（P2-11）**：`isBasicAuthEnforced` 在生产环境（非 localhost 且 `ENVIRONMENT != development`）即使未配置账号密码或读取 `platform_settings` 失败也强制拦截；`loadTgallSettings` 读取失败返回 `loadError: true`、`enabled: true`，此时 `POST /api/public/tgall/unlock` 返回 `503 { ok: false, error: "unlock_unavailable" }`、`GET /api/public/tgall` 返回 `503 { error: "unavailable" }`。`GET/PATCH /api/admin/tenants/:id` 的 `shop` 不再包含 `gate_password`，改为 `gate_password_set: boolean`；`GET/PATCH /api/admin/system-config` 的 `tgall` 不再包含 `password`，改为 `{ enabled, has_password }`（总控「系统配置」页密码框留空保存表示不修改）。
- **配额事务化（P2-2）**：`POST /api/app/staff`（启用时）、`PATCH /api/app/staff/:id`（重新启用时）、`POST /api/app/staff/:id/media`、`POST /api/app/zones` 将配额检查并入单条 `INSERT ... SELECT ... WHERE (SELECT COUNT(*) ...) < ?` / `UPDATE ... WHERE` 语句，超限返回 `403 quota_exceeded`（上传会清理已写入 R2 的对象）；`POST /api/admin/invoices/:id/mark-paid` 用 `DB.batch([...])` 把发票置为已付与租户续期放在同一事务，重复/并发支付返回 `409 invalid_state`，不会重复顺延。
- **代码去重（P2-5）**：新增 `workers/api/src/lib/shop.ts`（`loadShop` / `toAdminShop`）、`lib/html.ts`（`escapeHtml` / `escapeTelegramHtml`）、`lib/secure.ts`（`timingSafeEqualBytes` / `timingSafeEqual`）；`getDefaultCache` 收敛到 `lib/http.ts`、`mytDate` 收敛到 `lib/time.ts`；`lib/visits.ts` 的 `aggregateVisits` 改为按 `hour_bucket` 区间聚合（不再用 `substr` 全表扫描）；`apps/web/src/lib/api.ts` 删除重复 `case`。
- **CI（P2-8）**：`.github/workflows/ci.yml` —— `npm ci` + `npm run typecheck` + `npm run build`，以及本地 D1 迁移/seed + `dev:api` + `npm run smoke`。
