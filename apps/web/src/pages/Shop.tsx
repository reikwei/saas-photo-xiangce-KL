import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  AppShopResponse,
  AppStaffListResponse,
  ShopSettings,
  ShopTenant,
} from '../types';
import { AlbumLinks } from '../components/AlbumLinks';
import { CustomDomainCard } from '../components/CustomDomainCard';
import {
  CardIcon,
  ChevronRightIcon,
  ShieldIcon,
  StoreIcon,
  ZonesIcon,
} from '../components/Icons';
import {
  FixedActionBar,
  mBtnPrimary,
  mInput,
  MobileCard,
  MobileError,
  MobileSwitch,
  PageSkeleton,
  ReadOnlyNotice,
} from '../components/MobileUI';
import { Spinner } from '../components/UI';

const LANG_OPTIONS = [
  { code: 'zh', label: '中文' },
  { code: 'en', label: '英文' },
  { code: 'ms', label: '马来语' },
];

const LANG_ORDER = ['zh', 'en', 'ms'];

interface ShopForm {
  shop_name: string;
  address: string;
  map_url: string;
  whatsapp: string;
  telegram: string;
  wechat: string;
  qq: string;
  hours: string;
  theme: 'dark' | 'light';
  watermark: boolean;
  watermark_text: string;
  gate_password: string;
  area: string;
  listed: boolean;
  cover_media_id: string | null;
  langs: string[];
}

interface CoverOption {
  id: string;
  url: string;
  staffLabel: string;
}

function formFromShop(shop: ShopSettings): ShopForm {
  const langs = shop.lang
    .split(',')
    .map((s) => s.trim())
    .filter((s) => LANG_ORDER.includes(s));
  return {
    shop_name: shop.shop_name ?? '',
    address: shop.address ?? '',
    map_url: shop.map_url ?? '',
    whatsapp: shop.whatsapp ?? '',
    telegram: shop.telegram ? `@${shop.telegram}` : '',
    wechat: shop.wechat ?? '',
    qq: shop.qq ?? '',
    hours: shop.hours ?? '',
    theme: shop.theme === 'light' ? 'light' : 'dark',
    watermark: shop.watermark === 1,
    watermark_text: shop.watermark_text ?? '',
    gate_password: shop.gate_password ?? '1234',
    area: shop.area ?? '',
    listed: shop.listed === 1,
    cover_media_id: shop.cover_media_id ?? null,
    langs: langs.length > 0 ? langs : ['zh', 'en'],
  };
}

export function ShopPage() {
  const { auth, readOnly, isOwner } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [tenant, setTenant] = useState<ShopTenant | null>(null);
  const [form, setForm] = useState<ShopForm | null>(null);
  const [coverOptions, setCoverOptions] = useState<CoverOption[]>([]);
  const [errors, setErrors] = useState<{
    shop_name?: string;
    whatsapp?: string;
    telegram?: string;
    wechat?: string;
    qq?: string;
    map_url?: string;
    gate_password?: string;
    area?: string;
    lang?: string;
  }>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, staffRes] = await Promise.all([
        api.get<AppShopResponse>('/api/app/shop'),
        api.get<AppStaffListResponse>('/api/app/staff').catch(() => null),
      ]);
      setShop(res.shop);
      setTenant(res.tenant);
      setForm(formFromShop(res.shop));
      setCoverOptions(
        (staffRes?.items ?? []).flatMap((st) =>
          st.media
            .filter((m) => m.type === 'image')
            .map((m) => ({ id: m.id, url: m.url, staffLabel: st.name || st.code })),
        ),
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const planLangs = (auth?.plan?.languages ?? 'zh,en')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const update = <K extends keyof ShopForm>(key: K, value: ShopForm[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    if (
      key === 'shop_name' ||
      key === 'whatsapp' ||
      key === 'telegram' ||
      key === 'wechat' ||
      key === 'qq' ||
      key === 'map_url' ||
      key === 'gate_password' ||
      key === 'area'
    ) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const toggleLang = (code: string) => {
    if (!form || readOnly) return;
    if (!planLangs.includes(code)) return;
    const has = form.langs.includes(code);
    if (has && form.langs.length === 1) {
      toast.error('至少保留一种语言');
      return;
    }
    const next = has ? form.langs.filter((l) => l !== code) : [...form.langs, code];
    next.sort((a, b) => LANG_ORDER.indexOf(a) - LANG_ORDER.indexOf(b));
    update('langs', next);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || saving || readOnly) return;
    const nextErrors: typeof errors = {};
    const shopName = form.shop_name.trim();
    if (!shopName) nextErrors.shop_name = '请填写店铺名称';
    else if (shopName.length > 100) nextErrors.shop_name = '店铺名称最多 100 个字符';
    const whatsapp = form.whatsapp.trim();
    const whatsappDigits = whatsapp.replace(/[\s\-+().]/g, '');
    if (whatsapp && !/^[1-9]\d{6,14}$/.test(whatsappDigits)) {
      nextErrors.whatsapp = '请输入 WhatsApp 号码（含国家区号，如 +60 12-345 6789、+86 138 0013 8000）';
    }
    const telegram = form.telegram.trim();
    if (telegram && !/^@?[A-Za-z][A-Za-z0-9_]{4,31}$/.test(telegram)) {
      nextErrors.telegram = 'Telegram 账号格式不正确，例如 @kanglekl';
    }
    const wechat = form.wechat.trim();
    if (wechat.length > 64) {
      nextErrors.wechat = '微信号最多 64 个字符';
    }
    const qq = form.qq.trim();
    if (qq && !/^[1-9][0-9]{4,10}$/.test(qq)) {
      nextErrors.qq = 'QQ 号格式不正确：5–11 位数字，不能以 0 开头';
    }
    const mapUrl = form.map_url.trim();
    if (mapUrl && !/^https?:\/\//i.test(mapUrl)) {
      nextErrors.map_url = '地图链接需以 http:// 或 https:// 开头';
    }
    const gatePassword = form.gate_password.trim();
    if (!/^\d{4}$/.test(gatePassword)) {
      nextErrors.gate_password = '访问密码需为 4 位数字，例如 1234';
    }
    const area = form.area.trim();
    if (area.length > 30) nextErrors.area = '区域 / 商圈最多 30 个字符';
    if (form.langs.length === 0) nextErrors.lang = '至少选择一种语言';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const res = await api.patch<{ shop: ShopSettings }>('/api/app/shop', {
        shop_name: shopName,
        address: form.address.trim() || null,
        map_url: mapUrl || null,
        whatsapp: whatsappDigits || null,
        telegram: telegram || null,
        wechat: wechat || null,
        qq: qq || null,
        hours: form.hours.trim() || null,
        theme: form.theme,
        watermark: form.watermark ? 1 : 0,
        watermark_text: form.watermark_text.trim() || null,
        gate_password: gatePassword,
        area: area || null,
        listed: form.listed ? 1 : 0,
        cover_media_id: form.cover_media_id,
        lang: form.langs.join(','),
      });
      setShop(res.shop);
      setForm(formFromShop(res.shop));
      toast.success('店铺信息已保存');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <PageSkeleton cards={3} />;
  }

  if (error && !form) {
    return <MobileError message={error} onRetry={() => void load()} />;
  }

  if (!form || !tenant) return null;

  const selectedCover = form.cover_media_id
    ? coverOptions.find((o) => o.id === form.cover_media_id) ?? null
    : null;

  return (
    <div className="space-y-3 pb-20">
      {readOnly ? (
        <ReadOnlyNotice>只读模式：店铺已停用或到期，无法保存修改。</ReadOnlyNotice>
      ) : null}

      <MobileCard className="p-4">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <StoreIcon className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-zinc-900">相册地址</h2>
          </div>
        </div>
        <AlbumLinks slug={tenant.slug} shopName={tenant.name} />
        <div className="mt-4 border-t border-zinc-100 pt-4">
          <label
            htmlFor="shop-gate-password"
            className="mb-1.5 block text-sm font-medium text-zinc-700"
          >
            相册访问密码
          </label>
          <input
            id="shop-gate-password"
            data-testid="shop-gate-password"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={form.gate_password}
            onChange={(e) => update('gate_password', e.target.value.replace(/\D/g, '').slice(0, 4))}
            disabled={readOnly}
            placeholder="1234"
            className={`${mInput} ${errors.gate_password ? 'border-red-400' : ''}`}
          />
          {errors.gate_password ? (
            <p className="mt-1.5 text-xs text-red-600">{errors.gate_password}</p>
          ) : (
            <p className="mt-1.5 text-xs leading-5 text-zinc-400">
              客人访问相册输入 4 位数字密码才能查看；
              <br />
              不能关闭，只能修改（默认 1234）。
            </p>
          )}
        </div>
      </MobileCard>

      <MobileCard className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-zinc-900">加入聚合曝光</h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              开启后店铺会出现在平台聚合页 photo.welotg.com/tgall，客人输入密码后可见；所有套餐都可开启。
            </p>
          </div>
          <MobileSwitch
            checked={form.listed}
            onChange={(next) => update('listed', next)}
            disabled={readOnly}
            label="加入聚合曝光"
          />
        </div>
      </MobileCard>

      {auth?.tenant?.plan === 'premium' ? <CustomDomainCard /> : null}

      <MobileCard>
        <div className="border-b border-zinc-100 px-4 py-3">
          <h2 className="text-[15px] font-semibold text-zinc-900">更多管理</h2>
        </div>
        <div className="divide-y divide-zinc-100">
          <Link
            to="/zones"
            data-testid="shop-link-zones"
            className="flex h-14 items-center gap-3 px-4 transition active:bg-zinc-50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ZonesIcon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1 text-sm font-medium text-zinc-800">分类管理</span>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-zinc-300" />
          </Link>
          {isOwner ? (
            <>
              <Link
                to="/team"
                data-testid="shop-link-team"
                className="flex h-14 items-center gap-3 px-4 transition active:bg-zinc-50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <ShieldIcon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium text-zinc-800">团队账号</span>
                <ChevronRightIcon className="h-4 w-4 shrink-0 text-zinc-300" />
              </Link>
              <Link
                to="/billing"
                data-testid="shop-link-billing"
                className="flex h-14 items-center gap-3 px-4 transition active:bg-zinc-50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <CardIcon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium text-zinc-800">套餐账单</span>
                <ChevronRightIcon className="h-4 w-4 shrink-0 text-zinc-300" />
              </Link>
            </>
          ) : null}
        </div>
      </MobileCard>

      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <MobileCard className="p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-zinc-900">基本信息</h2>
            {shop?.updated_at ? (
              <span className="text-[11px] text-zinc-400">更新于 {formatDateTime(shop.updated_at)}</span>
            ) : null}
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="shop-name" className="mb-1.5 block text-sm font-medium text-zinc-700">
                店铺名称 <span className="text-red-500">*</span>
              </label>
              <input
                id="shop-name"
                type="text"
                maxLength={100}
                value={form.shop_name}
                onChange={(e) => update('shop_name', e.target.value)}
                disabled={readOnly}
                placeholder="例如 康乐养生馆"
                className={`${mInput} ${errors.shop_name ? 'border-red-400' : ''}`}
              />
              {errors.shop_name ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.shop_name}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="shop-address" className="mb-1.5 block text-sm font-medium text-zinc-700">
                地址
              </label>
              <input
                id="shop-address"
                type="text"
                maxLength={300}
                value={form.address}
                onChange={(e) => update('address', e.target.value)}
                disabled={readOnly}
                placeholder="例如 No. 88, Jalan Bukit Bintang, 55100 Kuala Lumpur"
                className={mInput}
              />
            </div>

            <div>
              <label htmlFor="shop-area" className="mb-1.5 block text-sm font-medium text-zinc-700">
                区域 / 商圈
              </label>
              <input
                id="shop-area"
                data-testid="shop-area"
                type="text"
                maxLength={30}
                value={form.area}
                onChange={(e) => update('area', e.target.value)}
                disabled={readOnly}
                placeholder="例如 武吉免登 / Bukit Bintang"
                className={`${mInput} ${errors.area ? 'border-red-400' : ''}`}
              />
              {errors.area ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.area}</p>
              ) : (
                <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                  用于平台聚合页按区域 / 商圈筛选，最多 30 个字符，可留空。
                </p>
              )}
            </div>

            <div>
              <label htmlFor="shop-whatsapp" className="mb-1.5 block text-sm font-medium text-zinc-700">
                WhatsApp 号码
              </label>
              <input
                id="shop-whatsapp"
                type="tel"
                inputMode="tel"
                maxLength={24}
                value={form.whatsapp}
                onChange={(e) => update('whatsapp', e.target.value)}
                disabled={readOnly}
                placeholder="如 +60 12-345 6789"
                className={`${mInput} ${errors.whatsapp ? 'border-red-400' : ''}`}
              />
              {errors.whatsapp ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.whatsapp}</p>
              ) : (
                <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                  填写后相册详情页会显示 WhatsApp 图标，客人点击直达 WhatsApp 预约。
                </p>
              )}
            </div>

            <div>
              <label htmlFor="shop-telegram" className="mb-1.5 block text-sm font-medium text-zinc-700">
                Telegram 账号
              </label>
              <input
                id="shop-telegram"
                type="text"
                maxLength={33}
                value={form.telegram}
                onChange={(e) => update('telegram', e.target.value)}
                disabled={readOnly}
                placeholder="@xxxx"
                className={`${mInput} ${errors.telegram ? 'border-red-400' : ''}`}
              />
              {errors.telegram ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.telegram}</p>
              ) : (
                <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                  填写后相册详情页会显示 Telegram 图标，客人点击直达 Telegram 私聊。
                </p>
              )}
            </div>

            <div>
              <label htmlFor="shop-wechat" className="mb-1.5 block text-sm font-medium text-zinc-700">
                微信号
              </label>
              <input
                id="shop-wechat"
                data-testid="shop-wechat"
                type="text"
                maxLength={64}
                value={form.wechat}
                onChange={(e) => update('wechat', e.target.value)}
                disabled={readOnly}
                placeholder="例如 kangle_kl"
                className={`${mInput} ${errors.wechat ? 'border-red-400' : ''}`}
              />
              {errors.wechat ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.wechat}</p>
              ) : (
                <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                  填写后相册详情页会显示微信图标，客人点击自动复制微信号。
                </p>
              )}
            </div>

            <div>
              <label htmlFor="shop-qq" className="mb-1.5 block text-sm font-medium text-zinc-700">
                QQ 号
              </label>
              <input
                id="shop-qq"
                data-testid="shop-qq"
                type="text"
                inputMode="numeric"
                maxLength={11}
                value={form.qq}
                onChange={(e) => update('qq', e.target.value)}
                disabled={readOnly}
                placeholder="例如 123456789"
                className={`${mInput} ${errors.qq ? 'border-red-400' : ''}`}
              />
              {errors.qq ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.qq}</p>
              ) : (
                <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                  5–11 位数字，不能以 0 开头；填写后相册详情页会显示 QQ 图标，客人点击自动复制 QQ 号。
                </p>
              )}
            </div>

            <div>
              <label htmlFor="shop-hours" className="mb-1.5 block text-sm font-medium text-zinc-700">
                营业时间
              </label>
              <input
                id="shop-hours"
                type="text"
                maxLength={100}
                value={form.hours}
                onChange={(e) => update('hours', e.target.value)}
                disabled={readOnly}
                placeholder="例如 10:00 - 02:00"
                className={mInput}
              />
            </div>

            <div>
              <label htmlFor="shop-map" className="mb-1.5 block text-sm font-medium text-zinc-700">
                地图链接
              </label>
              <input
                id="shop-map"
                type="url"
                maxLength={500}
                value={form.map_url}
                onChange={(e) => update('map_url', e.target.value)}
                disabled={readOnly}
                placeholder="https://maps.google.com/?q=..."
                className={`${mInput} ${errors.map_url ? 'border-red-400' : ''}`}
              />
              {errors.map_url ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.map_url}</p>
              ) : (
                <p className="mt-1.5 text-xs text-zinc-400">顾客点击相册中的地址会打开此链接</p>
              )}
            </div>
          </div>
        </MobileCard>

        <MobileCard className="p-4" data-testid="shop-cover-card">
          <h2 className="text-[15px] font-semibold text-zinc-900">分享封面</h2>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            顾客把相册链接分享到 WhatsApp / Telegram / 微信时显示的预览图。从已上传的照片中选一张；不设置则显示平台默认图。
          </p>

          {form.cover_media_id ? (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
              {selectedCover ? (
                <img
                  src={selectedCover.url}
                  alt="当前分享封面"
                  className="h-14 w-14 shrink-0 rounded-lg border border-emerald-100 object-cover"
                />
              ) : (
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-[11px] text-zinc-400">
                  已失效
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-zinc-800">当前封面</p>
                <p className="truncate text-xs text-zinc-500">
                  {selectedCover ? selectedCover.staffLabel : '所选图片已不存在，请重新选择或清除'}
                </p>
              </div>
              <button
                type="button"
                data-testid="shop-cover-clear"
                onClick={() => update('cover_media_id', null)}
                disabled={readOnly}
                className="inline-flex h-9 shrink-0 items-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition active:bg-zinc-50 disabled:opacity-60"
              >
                清除
              </button>
            </div>
          ) : (
            <p className="mt-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
              未设置封面，将使用平台默认图。
            </p>
          )}

          {coverOptions.length > 0 ? (
            <div className="mt-3 grid max-h-72 grid-cols-3 gap-2 overflow-y-auto">
              {coverOptions.map((img) => {
                const active = form.cover_media_id === img.id;
                return (
                  <button
                    key={img.id}
                    type="button"
                    data-testid="shop-cover-option"
                    data-media-id={img.id}
                    aria-pressed={active}
                    title={img.staffLabel}
                    onClick={() => update('cover_media_id', active ? null : img.id)}
                    disabled={readOnly}
                    className={`relative aspect-square overflow-hidden rounded-xl border transition active:scale-[0.99] disabled:opacity-60 ${
                      active
                        ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                        : 'border-zinc-200 active:border-emerald-400'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={`${img.staffLabel} 的照片`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    {active ? (
                      <span className="absolute inset-x-0 bottom-0 bg-emerald-600/90 py-0.5 text-center text-[11px] font-medium text-white">
                        当前封面
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-xs leading-5 text-zinc-400">
              还没有上传照片，请先到「技师」页面为技师上传照片后再选择分享封面。
            </p>
          )}
        </MobileCard>

        <MobileCard className="p-4">
          <h2 className="text-[15px] font-semibold text-zinc-900">相册展示</h2>
          <div className="mt-4 space-y-5">
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-700">主题风格</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'dark', label: '深色', swatch: 'bg-zinc-900' },
                    { value: 'light', label: '浅色', swatch: 'bg-zinc-100 border border-zinc-300' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update('theme', opt.value)}
                    disabled={readOnly}
                    className={`flex h-14 items-center gap-2.5 rounded-xl border px-3 text-left transition active:scale-[0.99] disabled:opacity-60 ${
                      form.theme === opt.value
                        ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20'
                        : 'border-zinc-200 bg-white active:bg-zinc-50'
                    }`}
                  >
                    <span className={`h-8 w-8 shrink-0 rounded-lg ${opt.swatch}`} />
                    <span className="text-sm font-medium text-zinc-800">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-zinc-700">照片水印</p>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3.5 py-2">
                <p className="text-sm font-medium text-zinc-800">开启水印</p>
                <MobileSwitch
                  checked={form.watermark}
                  onChange={(next) => update('watermark', next)}
                  disabled={readOnly}
                  label="照片水印"
                />
              </div>
              {form.watermark ? (
                <div className="mt-3">
                  <label
                    htmlFor="shop-watermark-text"
                    className="mb-1.5 block text-sm font-medium text-zinc-700"
                  >
                    水印文字
                  </label>
                  <input
                    id="shop-watermark-text"
                    type="text"
                    maxLength={16}
                    value={form.watermark_text}
                    onChange={(e) => update('watermark_text', e.target.value)}
                    disabled={readOnly}
                    placeholder={form.shop_name || tenant.name}
                    className={mInput}
                  />
                  <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                    默认显示店铺名，最多 16 个字符；水印显示在照片左下角，视频不加水印。
                  </p>
                </div>
              ) : null}
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-zinc-700">相册语言</p>
              <div className="flex flex-wrap gap-2">
                {LANG_OPTIONS.map((opt) => {
                  const allowed = planLangs.includes(opt.code);
                  const checked = form.langs.includes(opt.code);
                  return (
                    <label
                      key={opt.code}
                      className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-sm transition ${
                        !allowed
                          ? 'cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400'
                          : checked
                            ? 'cursor-pointer border-emerald-500 bg-emerald-50/60 text-zinc-800'
                            : 'cursor-pointer border-zinc-200 bg-white text-zinc-600 active:bg-zinc-50'
                      }`}
                      title={!allowed ? '当前套餐不支持该语言' : undefined}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={readOnly || !allowed}
                        onChange={() => toggleLang(opt.code)}
                        className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      {opt.label}
                      {!allowed ? <span className="text-[11px]">（旗舰版可用）</span> : null}
                    </label>
                  );
                })}
              </div>
              {errors.lang ? <p className="mt-1.5 text-xs text-red-600">{errors.lang}</p> : null}
              <p className="mt-2 text-xs leading-5 text-zinc-400">
                当前套餐支持：{planLangs.join(' / ')}；相册会按顾客语言显示对应文案。
              </p>
            </div>
          </div>
        </MobileCard>

        <FixedActionBar aboveTab>
          <button
            type="submit"
            disabled={saving || readOnly}
            title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
            data-testid="shop-save-btn"
            className={mBtnPrimary}
          >
            {saving ? <Spinner className="h-4 w-4" /> : null}
            {saving ? '保存中…' : '保存店铺信息'}
          </button>
        </FixedActionBar>
      </form>
    </div>
  );
}
