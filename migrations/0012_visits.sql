-- 相册访问统计：原始明细（保留 30 天）+ 按日聚合（长期保留）
CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  staff_id TEXT,
  ip_hash TEXT NOT NULL,
  chan TEXT,
  sid TEXT,
  hour_bucket TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_visits_dedup
  ON visits (tenant_id, event_type, COALESCE(staff_id, ''), ip_hash, hour_bucket);

CREATE INDEX IF NOT EXISTS idx_visits_tenant_created
  ON visits (tenant_id, created_at);

CREATE INDEX IF NOT EXISTS idx_visits_tenant_event_hour
  ON visits (tenant_id, event_type, hour_bucket);

CREATE INDEX IF NOT EXISTS idx_visits_tenant_hour
  ON visits (tenant_id, hour_bucket);

CREATE INDEX IF NOT EXISTS idx_visits_hour
  ON visits (hour_bucket);

CREATE TABLE IF NOT EXISTS visit_daily (
  tenant_id TEXT NOT NULL,
  date TEXT NOT NULL,
  home_pv INTEGER NOT NULL DEFAULT 0,
  detail_pv INTEGER NOT NULL DEFAULT 0,
  uv INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, date)
);
