-- 相册访问密码（4 位数字，默认 1234；商家后台只能修改，不能关闭）
ALTER TABLE shop_settings ADD COLUMN gate_password TEXT NOT NULL DEFAULT '1234';
