-- 0004_m3.sql — M3：发票周期 + 自定义域名（Cloudflare for SaaS）状态

ALTER TABLE invoices ADD COLUMN cycle TEXT NOT NULL DEFAULT 'month';
ALTER TABLE tenants ADD COLUMN custom_hostname_id TEXT;
ALTER TABLE tenants ADD COLUMN custom_hostname_status TEXT;
