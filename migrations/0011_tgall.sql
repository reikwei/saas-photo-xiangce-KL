-- 聚合相册 tgall：商家区域/商圈 + 是否加入平台聚合曝光
ALTER TABLE shop_settings ADD COLUMN area TEXT;
ALTER TABLE shop_settings ADD COLUMN listed INTEGER NOT NULL DEFAULT 0;
