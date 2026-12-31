import type { AdminShopSettings, ShopSettings, Tenant } from '@kl-album/shared';
import type { Env } from '../env';

// 商家端 / 总控端共用的 shop_settings 读取（原 app.ts 与 admin.ts 各有一份回退默认值）
export async function loadShop(
  env: Pick<Env, 'DB'>,
  tenant: Pick<Tenant, 'id' | 'name'>,
): Promise<ShopSettings> {
  const row = await env.DB.prepare('SELECT * FROM shop_settings WHERE tenant_id = ?')
    .bind(tenant.id)
    .first<ShopSettings>();
  if (row) return row;
  return {
    tenant_id: tenant.id,
    shop_name: tenant.name,
    address: null,
    map_url: null,
    whatsapp: null,
    telegram: null,
    wechat: null,
    qq: null,
    hours: null,
    theme: 'dark',
    watermark: 0,
    watermark_text: null,
    gate_password: '1234',
    lang: 'zh,en',
    area: null,
    listed: 0,
    cover_media_id: null,
    updated_at: null,
  };
}

// 总控接口不下发相册访问密码明文，只返回是否已设置
export function toAdminShop(shop: ShopSettings): AdminShopSettings {
  const { gate_password: gatePassword, ...rest } = shop;
  return { ...rest, gate_password_set: Boolean(gatePassword) };
}
