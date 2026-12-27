-- 0002_m2.sql — M2：租户子域名路由开通状态（active | pending | failed）

ALTER TABLE tenants ADD COLUMN route_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE tenants ADD COLUMN route_error TEXT;
