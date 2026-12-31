-- 原子限流/计数表：替换 KV 读-改-写（D1 单写事务保证并发一致）
-- key 沿用原 KV key 命名（rl:* / gatefail:* / tgallfail:* / track:*），expires_at 为毫秒时间戳
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_expires ON rate_limits(expires_at);

-- 索引补全：登录/域名大小写不敏感查询、审计/发票/线索列表排序
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email));
CREATE INDEX IF NOT EXISTS idx_tenants_custom_domain_lower ON tenants(lower(custom_domain));
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created ON audit_logs(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created ON audit_logs(action, created_at);
CREATE INDEX IF NOT EXISTS idx_invoices_created ON invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_leads_status_created ON leads(status, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at);
CREATE INDEX IF NOT EXISTS idx_staff_tenant_zone ON staff(tenant_id, zone_id);
CREATE INDEX IF NOT EXISTS idx_zones_tenant_sort ON zones(tenant_id, sort);
