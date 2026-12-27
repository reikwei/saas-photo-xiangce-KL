-- 0005_telegram_bindings.sql — M3 追加：Telegram 绑定（平台 tenant_id='' + 商家租户绑定）

CREATE TABLE IF NOT EXISTS telegram_bindings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  chat_id TEXT NOT NULL,
  username TEXT,
  first_name TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  fail_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_ok_at TEXT,
  unbound_at TEXT,
  UNIQUE(tenant_id, chat_id)
);

INSERT OR IGNORE INTO telegram_bindings (id, tenant_id, chat_id, username, first_name, status, created_at)
  SELECT 'tb_' || lower(hex(randomblob(16))), '', chat_id, username, first_name, 'active', created_at
  FROM telegram_chats;
