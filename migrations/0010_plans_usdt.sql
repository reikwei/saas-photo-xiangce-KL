-- 套餐改版：USDT 三档（basic / pro / premium）+ 门店上限 store_max
ALTER TABLE plans ADD COLUMN store_max INTEGER NOT NULL DEFAULT 1;

INSERT INTO plans (id, name, price_month, price_year, staff_max, photo_max, video_max, zone_max, custom_domain, staff_portal, languages, store_max) VALUES
  ('basic', '基础版', 20, 200, 10, 3, 0, 1, 0, 0, 'en', 1),
  ('pro', '专业版', 50, 500, 30, 5, 2, 5, 0, 0, 'zh,en', 1),
  ('premium', '旗舰版', 99, 990, 100, 10, 5, 10, 1, 0, 'zh,en,ms', 3)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  price_month = excluded.price_month,
  price_year = excluded.price_year,
  staff_max = excluded.staff_max,
  photo_max = excluded.photo_max,
  video_max = excluded.video_max,
  zone_max = excluded.zone_max,
  custom_domain = excluded.custom_domain,
  staff_portal = excluded.staff_portal,
  languages = excluded.languages,
  store_max = excluded.store_max;

UPDATE tenants SET plan = 'premium' WHERE plan = 'multi';
UPDATE invoices SET plan_id = 'premium' WHERE plan_id = 'multi';
DELETE FROM plans WHERE id = 'multi';
