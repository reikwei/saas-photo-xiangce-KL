-- 店铺级封面：商家从已上传图片中选一张作为全店分享封面（相册分享页 og:image），为空时使用默认图
-- 注意：不设外键，删除图片时由接口同步清空 cover_media_id；og.ts 关联查询也会校验租户与图片类型
ALTER TABLE shop_settings ADD COLUMN cover_media_id TEXT;
