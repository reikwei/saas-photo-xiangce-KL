-- seed.sql — 演示租户 tn_demo（可重复执行）
-- 账号：owner@demo.kl / Demo@12345（owner），admin@klalbum.my / Admin@12345（platform）

DELETE FROM media WHERE tenant_id = 'tn_demo';
DELETE FROM staff WHERE tenant_id = 'tn_demo';
DELETE FROM zones WHERE tenant_id = 'tn_demo';
DELETE FROM shop_settings WHERE tenant_id = 'tn_demo';
DELETE FROM channels WHERE tenant_id = 'tn_demo';
DELETE FROM invoices WHERE tenant_id = 'tn_demo';
DELETE FROM tenants WHERE id = 'tn_demo';
DELETE FROM audit_logs WHERE tenant_id = 'tn_demo';
DELETE FROM users WHERE tenant_id = 'tn_demo' OR id IN ('us_owner', 'us_admin') OR email IN ('owner@demo.kl', 'admin@klalbum.my');
DELETE FROM plans;

INSERT INTO tenants (id, slug, name, plan, status, trial_ends_at, period_ends_at, custom_domain, route_status) VALUES
  ('tn_demo', 'demo', '康乐养生馆', 'pro', 'active', NULL, '2027-12-31T23:59:59.000Z', NULL, 'active');

INSERT INTO plans (id, name, price_month, price_year, staff_max, photo_max, video_max, zone_max, custom_domain, staff_portal, languages, store_max) VALUES
  ('basic', '基础版', 20, 200, 10, 3, 0, 1, 0, 0, 'en', 1),
  ('pro', '专业版', 50, 500, 30, 5, 2, 5, 0, 0, 'zh,en', 1),
  ('premium', '旗舰版', 99, 990, 100, 10, 5, 10, 1, 0, 'zh,en,ms', 3);

INSERT INTO zones (id, tenant_id, name, sort) VALUES
  ('zn_a', 'tn_demo', 'A区', 0),
  ('zn_s', 'tn_demo', 'S区', 1),
  ('zn_t', 'tn_demo', 'T区', 2);

INSERT INTO staff (id, tenant_id, code, name, zone_id, bio, status, end_time, outcall, sort, active) VALUES
  ('st_a01', 'tn_demo', 'A01', '林小雨', 'zn_a', '手法轻柔，擅长精油推背与肩颈放松，欢迎预约。', 'free', NULL, 0, 0, 1),
  ('st_a02', 'tn_demo', 'A02', '陈美琪', 'zn_a', '十年经验，精通泰式古法按摩与足底反射疗法。', 'busy', strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now', '+35 minutes'), 0, 1, 1),
  ('st_a03', 'tn_demo', 'A03', '黄丽娜', 'zn_a', '擅长淋巴排毒与热石护理，服务细致耐心。', 'wait', NULL, 0, 2, 1),
  ('st_s01', 'tn_demo', 'S01', '张婉婷', 'zn_s', '可上门服务，专业中式推拿与经络调理。', 'free', NULL, 1, 3, 1),
  ('st_s02', 'tn_demo', 'S02', '李思思', 'zn_s', '擅长头部按摩与采耳，缓解疲劳放松身心。', 'busy', strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now', '+50 minutes'), 0, 4, 1),
  ('st_s03', 'tn_demo', 'S03', '王雅琳', 'zn_s', '泰式拉伸与芳香精油护理，力道适中。', 'free', NULL, 0, 5, 1),
  ('st_s04', 'tn_demo', 'S04', '赵佳怡', 'zn_s', '今日休息，欢迎预约其他技师。', 'off', NULL, 0, 6, 1),
  ('st_t01', 'tn_demo', 'T01', '周晓彤', 'zn_t', '可外出服务，擅长产后修复与经络疏通。', 'free', NULL, 1, 7, 1),
  ('st_t02', 'tn_demo', 'T02', '吴静怡', 'zn_t', '专业足疗与肩颈理疗，手法沉稳有力。', 'busy', strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now', '+25 minutes'), 0, 8, 1),
  ('st_t03', 'tn_demo', 'T03', '郑欣妍', 'zn_t', '可上门服务，擅长热石与精油全身按摩。', 'wait', NULL, 1, 9, 1);

INSERT INTO users (id, tenant_id, email, password_hash, name, role, staff_id, active) VALUES
  ('us_owner', 'tn_demo', 'owner@demo.kl', 'pbkdf2$100000$U1dGQ5uRfh6XLB7f/ABMPQ==$kktnRnHgUYXCFm0dABUUUaNz63NlizqW82f/FiR96VU=', '店长', 'owner', NULL, 1),
  ('us_admin', NULL, 'admin@klalbum.my', 'pbkdf2$100000$NEDPElmMV/lUFwIkHg9wvA==$dpvIgRpBf5hCDulJWIjrzmbYEgJjZ8ewq4eepeE2WKw=', '平台管理员', 'platform', NULL, 1);

INSERT INTO shop_settings (tenant_id, shop_name, address, map_url, whatsapp, wechat, qq, hours, theme, watermark, lang, area, listed, updated_at) VALUES
  ('tn_demo', '康乐养生馆', 'No. 88, Jalan Bukit Bintang, 55100 Kuala Lumpur', 'https://maps.google.com/?q=Bukit+Bintang+Kuala+Lumpur', '60123456789', 'kanglekl', '123456789', '10:00 - 02:00', 'dark', 0, 'zh,en', '武吉免登', 1, strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now'));

INSERT INTO channels (id, tenant_id, code, label) VALUES
  ('ch_s', 'tn_demo', 'S', 'WhatsApp 群'),
  ('ch_x', 'tn_demo', 'X', '小红书');
