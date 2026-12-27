-- 照片水印自定义文字（默认店铺名，最多 16 个字符）
ALTER TABLE shop_settings ADD COLUMN watermark_text TEXT;
