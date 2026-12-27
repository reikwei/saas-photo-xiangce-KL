# API 契约（M1）

> 实现位置：`workers/api/src`，类型与校验：`packages/shared/src`。
> 本地地址：`http://127.0.0.1:8787`（`npm run dev:api`）；前端 Vite dev server 通过代理访问同源 `/api`、`/media`。
> 所有接口返回 JSON（`Content-Type: application/json; charset=UTF-8`），媒体读取除外。

## 通用约定

- **错误格式**：`{ "error": "<code>" }`，部分错误附带 `resource` 或 `issues`：
  - `400 { error: "invalid_request", issues?: [{ path, message }] }` 请求体/参数校验失败
  - `401 { error: "unauthorized" }` 未登录或 session 失效（`/api/auth/me`、`/api/app/*`）
  - `401 { error: "invalid_credentials" }` 登录邮箱或密码错误
  - `403 { error: "forbidden" }` 角色无权限（`/api/app/*` 仅 `owner` / `frontdesk`；团队写操作与续费仅 `owner`）
  - `403 { error: "account_disabled" }` 账号被禁用（`users.active = 0`）
  - `403 { error: "tenant_suspended" }` 租户停用/取消/到期超过 3 天宽限时的写操作
  - `403 { error: "csrf_failed" }` 写操作 Origin 校验失败
  - `403 { error: "quota_exceeded", resource: "staff" | "photo" | "video" | "zone" }` 超出套餐配额
  - `404 { error: "not_found" }` 资源不存在（含未知 `/api/*` 路由）
  - `409 { error: "code_exists" }` 技师编号重复；`409 { error: "email_exists" }` 邮箱已存在
  - `413 { error: "file_too_large" }` 图片 > 5MB 或视频 > 20MB
  - `415 { error: "unsupported_type" }` 不支持的 MIME 类型
  - `429 { error: "rate_limited" }` 触发限流
  - `500 { error: "internal_error" }` 未捕获异常
  - `501 { error: "not_implemented" }` `/api/admin/*`、`/api/signup` 占位（M2）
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

### GET `/api/public/:slug`

返回店铺信息、分区、套餐允许的语言与租户状态。

**200 示例**

```json
{
  "shop": {
    "name": "康乐养生馆",
    "slug": "demo",
    "address": "No. 88, Jalan Bukit Bintang, 55100 Kuala Lumpur",
    "map_url": "https://maps.google.com/?q=Bukit+Bintang+Kuala+Lumpur",
    "whatsapp": "60123456789",
    "hours": "10:00 - 02:00",
    "theme": "dark",
    "watermark": 0,
    "lang": "zh,en"
  },
  "zones": [
    { "id": "zn_a", "name": "A区", "sort": 0 },
    { "id": "zn_s", "name": "S区", "sort": 1 },
    { "id": "zn_t", "name": "T区", "sort": 2 }
  ],
  "plan": { "id": "pro", "languages": "zh,en", "photo_max": 10, "video_max": 3 },
  "status": "active"
}
```

- `shop.name` 取 `shop_settings.shop_name`，缺失时回退 `tenants.name`；`theme` 默认 `dark`，`watermark` 默认 `0`，`lang` 默认 `zh,en`。
- `status` 为租户原始状态（`trial` / `active`）。
- 错误：`404 not_found`（slug 不存在）；`403 suspended`（停用/到期超宽限）。

### GET `/api/public/:slug/staff?zone=<zoneId>&outcall=1&page=1`

只返回 `active = 1` 且 `status != 'off'` 的技师，按 `sort ASC, code ASC` 排序。

**查询参数**
- `zone`：分区 id，精确过滤（可选）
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

举报入口，写入 `leads`。

**请求**

```json
{ "reason": "不当内容", "detail": "可选补充说明", "staff_id": "st_a01" }
```

- `reason` 必填（1–200 字）；`detail` 可选（≤ 1000 字）；`staff_id` 可选。
- 写入：`leads.shop_name = tenants.name`，`leads.contact = "report:" + (staff_id || "album")`，`leads.message = reason + ("\n" + detail 若提供)`，`status = "new"`。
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
    "price_month": 199,
    "price_year": 1990,
    "staff_max": 40,
    "photo_max": 10,
    "video_max": 3,
    "zone_max": 8,
    "custom_domain": 1,
    "staff_portal": 1,
    "languages": "zh,en"
  }
}
```

- 平台管理员（`role = "platform"`）登录时 `tenant` 与 `plan` 均为 `null`。
- 停用/到期租户仍可登录（后台只读）。
- 限流：同 IP + 邮箱 5 次/分钟（KV 计数，成功登录后清除该计数）→ 第 6 次 `429 rate_limited`。
- 错误：`400 invalid_request`；`401 invalid_credentials`；`403 account_disabled`；`403 csrf_failed`；`429 rate_limited`。

### POST `/api/auth/logout`

删除 KV session 并清 Cookie（`Max-Age=0`）。幂等，无需登录。

**200**：`{ "ok": true }`

### GET `/api/auth/me`

需 Cookie。返回结构同登录响应 `{ user, tenant, plan }`。

- 错误：`401 unauthorized`（无 Cookie / session 不存在 / 用户被禁用）。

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
    "staff_max": 40,
    "staff_count": 10,
    "photo_max": 10,
    "video_max": 3,
    "zone_max": 8,
    "zone_count": 3
  }
}
```

- `staff_count` 只统计 `active = 1` 的技师；`zone_count` 统计全部分区。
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
    "hours": "10:00 - 02:00",
    "theme": "dark",
    "watermark": 0,
    "lang": "zh,en",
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

部分更新：`shop_name?`、`address?`、`map_url?`、`whatsapp?`、`hours?`、`theme?`、`watermark?`、`lang?`。

- `whatsapp` 需匹配 `^60\d{6,12}$`（60 开头，6–12 位数字）。
- `theme`：`dark | light`。
- `watermark`：`0 | 1` 或布尔。
- `lang`：逗号分隔的 `zh` / `en` / `ms`，如 `zh,en`、`zh,en,ms`。
- 更新时写 `updated_at`（ISO）。
- **200**：`{ "shop": { ... } }`
- 错误：`400 invalid_request`。

### 3.3 分区

#### GET `/api/app/zones`

```json
{
  "items": [
    { "id": "zn_a", "name": "A区", "sort": 0, "staff_count": 3 },
    { "id": "zn_s", "name": "S区", "sort": 1, "staff_count": 4 },
    { "id": "zn_t", "name": "T区", "sort": 2, "staff_count": 3 }
  ],
  "quota": { "zone_max": 8, "zone_count": 3 }
}
```

- `staff_count` 只统计 `active = 1` 的技师。

#### POST `/api/app/zones`

**请求**：`{ "name": "B区", "sort": 3 }`（`sort` 省略时取 `MAX(sort) + 1`）

- **201**：`{ "zone": { "id": "zn_...", "name": "B区", "sort": 3, "staff_count": 0 } }`
- 错误：`400 invalid_request`；`403 quota_exceeded`（`resource: "zone"`，按分区总数与 `plan.zone_max` 比较）。

#### PATCH `/api/app/zones/:id`

**请求**：`{ "name"?: "...", "sort"?: 5 }`

- **200**：`{ "zone": { "id", "name", "sort", "staff_count" } }`
- 错误：`404 not_found`；`400 invalid_request`。

#### DELETE `/api/app/zones/:id`

删除分区，并把该分区下所有技师的 `zone_id` 置为 `NULL`（含 inactive 技师）。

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
  "plan": { "id": "pro", "name": "专业版", "price_month": 199, "price_year": 1990, "staff_max": 40, "photo_max": 10, "video_max": 3, "zone_max": 8, "custom_domain": 1, "staff_portal": 1, "languages": "zh,en" },
  "tenant": { "plan": "pro", "status": "active", "trial_ends_at": null, "period_ends_at": "2027-12-31T23:59:59.000Z" },
  "invoices": [
    {
      "id": "inv_01...",
      "tenant_id": "tn_demo",
      "plan_id": "pro",
      "amount": 199,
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

- 按当前套餐生成 `unpaid` invoice：`amount = price_month | price_year`。
- `period_start`：若当前 `period_ends_at` 在未来则从它开始，否则从 `now` 开始；`period_end` 为 `period_start` 加 1 个月 / 1 年（月末日期自动收敛，如 1/31 + 1 月 → 2/28）。
- 不修改 `tenants.period_ends_at`（由总控标记已付后延长）。
- **201**：`{ "invoice": { ... } }`
- 错误：`403 forbidden`；`400 invalid_request`。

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

## 5. 静态资源与占位路由

- `/app` 与 `/app/*`：由 Worker 处理。`/app/assets/*` 或最后一段带文件扩展名 → 直接取静态文件（不存在返回 JSON 404）；其余路径返回 `/app/index.html`（商家后台 SPA 回退）。
- 其余非 `/api`、`/media` 路径：由 Workers Static Assets 托管 `dist/`（相册 SPA 回退到 `dist/index.html`）；Worker 兜底同样回退到 `/index.html`。
- 未知 `/api` 与 `/api/*` → `404 { "error": "not_found" }`。
- `/api/admin/*`、`/api/signup` → `501 { "error": "not_implemented" }`（M2 实现）。

---

## 6. 给前端线程的注意事项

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

---

## 7. 与 brief 的已知偏差 / 补充

- `wrangler.toml` 的 `run_worker_first` 额外包含 `"/api"`（精确路径），使 `GET /api` 也返回 JSON 404 而不是落入相册 SPA。
- `[[d1_databases]]` 增加 `migrations_dir = "migrations"` 与 `migrations_pattern = "migrations/[0-9]*.sql"`，避免 `wrangler d1 migrations apply` 把 `seed.sql` 当成迁移执行；seed 通过 `npm run db:seed:local` 单独执行。
- 后台写操作的停用判断使用 `isTenantSuspended`：除 `suspended` / `cancelled` 外，`active`/`trial` 到期超过 3 天宽限也视为停用（与公开接口一致，符合手册 §7.3「宽限期后后台只读」）。
- `GET /api/app/team` 的 items 额外包含 `staff_id`（便于编辑 `role = staff` 的账号）。
- 举报 `leads.message` 在同时提供 `reason` 与 `detail` 时用换行符拼接。
- `POST /api/public/:slug/report`（10 次/分钟/IP）与 `/track`（120 次/分钟/IP）加了 IP 限流。
- 新增技师/分区未传 `sort` 时默认追加到末尾（`MAX(sort) + 1`），而非固定 0。
- `POST /api/app/billing/renew` 的 `period_start` 在当前 `period_ends_at` 未来时从该日期续接，否则从当前时间起算。
- 平台管理员登录返回 `tenant: null, plan: null`。
- 团队创建/更新、技师创建/更新中的 `outcall`、`active`、`watermark` 同时接受 `0/1` 与布尔值。
