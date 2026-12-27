import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AppShopResponse, ShopSettings, ShopTenant } from '../types';
import { AlbumLinks } from '../components/AlbumLinks';
import { AlertTriangleIcon, StoreIcon } from '../components/Icons';
import {
  btnPrimary,
  Card,
  ErrorBlock,
  inputClass,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../components/UI';

const LANG_OPTIONS = [
  { code: 'zh', label: '中文' },
  { code: 'en', label: 'English' },
  { code: 'ms', label: 'Bahasa Melayu' },
];

const LANG_ORDER = ['zh', 'en', 'ms'];

interface ShopForm {
  shop_name: string;
  address: string;
  map_url: string;
  whatsapp: string;
  hours: string;
  theme: 'dark' | 'light';
  watermark: boolean;
  langs: string[];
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
    hours: shop.hours ?? '',
    theme: shop.theme === 'light' ? 'light' : 'dark',
    watermark: shop.watermark === 1,
    langs: langs.length > 0 ? langs : ['zh', 'en'],
  };
}

export function ShopPage() {
  const { auth, readOnly } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [tenant, setTenant] = useState<ShopTenant | null>(null);
  const [form, setForm] = useState<ShopForm | null>(null);
  const [errors, setErrors] = useState<{ shop_name?: string; whatsapp?: string; map_url?: string; lang?: string }>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<AppShopResponse>('/api/app/shop');
      setShop(res.shop);
      setTenant(res.tenant);
      setForm(formFromShop(res.shop));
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
    if (key === 'shop_name' || key === 'whatsapp' || key === 'map_url') {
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
    if (whatsapp && !/^60\d{6,12}$/.test(whatsapp)) {
      nextErrors.whatsapp = 'WhatsApp 需以 60 开头，6–12 位数字，例如 60123456789';
    }
    const mapUrl = form.map_url.trim();
    if (mapUrl && !/^https?:\/\//i.test(mapUrl)) {
      nextErrors.map_url = '地图链接需以 http:// 或 https:// 开头';
    }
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
        whatsapp: whatsapp || null,
        hours: form.hours.trim() || null,
        theme: form.theme,
        watermark: form.watermark ? 1 : 0,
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
    return (
      <>
        <PageHeader title="店铺信息" description="店名、联系方式、营业时间与相册展示设置" />
        <LoadingBlock label="正在加载店铺信息…" />
      </>
    );
  }

  if (error && !form) {
    return (
      <>
        <PageHeader title="店铺信息" description="店名、联系方式、营业时间与相册展示设置" />
        <ErrorBlock message={error} onRetry={() => void load()} />
      </>
    );
  }

  if (!form || !tenant) return null;

  return (
    <>
      <PageHeader
        title="店铺信息"
        description="店名、联系方式、营业时间与相册展示设置"
      />

      {readOnly ? (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangleIcon className="h-4.5 w-4.5 shrink-0 text-red-600" />
          只读模式：店铺已停用或到期，无法保存修改。
        </div>
      ) : null}

      <Card className="mb-5 p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <StoreIcon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">相册地址</h2>
            <p className="text-xs text-zinc-500">把地址发给顾客或印在二维码上，即可打开今日在岗相册</p>
          </div>
        </div>
        <AlbumLinks slug={tenant.slug} />
      </Card>

      <form onSubmit={handleSubmit} noValidate>
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900">基本信息</h2>
            {shop?.updated_at ? (
              <span className="text-xs text-zinc-400">最近更新：{formatDateTime(shop.updated_at)}</span>
            ) : null}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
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
                className={`${inputClass} ${errors.shop_name ? 'border-red-400' : ''}`}
              />
              {errors.shop_name ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.shop_name}</p>
              ) : null}
            </div>

            <div className="sm:col-span-2">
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
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="shop-whatsapp" className="mb-1.5 block text-sm font-medium text-zinc-700">
                WhatsApp 号码
              </label>
              <input
                id="shop-whatsapp"
                type="tel"
                inputMode="numeric"
                maxLength={14}
                value={form.whatsapp}
                onChange={(e) => update('whatsapp', e.target.value)}
                disabled={readOnly}
                placeholder="60123456789"
                className={`${inputClass} ${errors.whatsapp ? 'border-red-400' : ''}`}
              />
              {errors.whatsapp ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.whatsapp}</p>
              ) : (
                <p className="mt-1.5 text-xs text-zinc-400">需以 60 开头，6–12 位数字，例如 60123456789</p>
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
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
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
                className={`${inputClass} ${errors.map_url ? 'border-red-400' : ''}`}
              />
              {errors.map_url ? (
                <p className="mt-1.5 text-xs text-red-600">{errors.map_url}</p>
              ) : (
                <p className="mt-1.5 text-xs text-zinc-400">顾客点击相册中的地址会打开此链接</p>
              )}
            </div>
          </div>

          <div className="mt-6 border-t border-zinc-100 pt-5">
            <h2 className="text-sm font-semibold text-zinc-900">相册展示</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-medium text-zinc-700">主题风格</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'dark', label: '深色', desc: '黑金质感', swatch: 'bg-zinc-900' },
                      { value: 'light', label: '浅色', desc: '清爽明亮', swatch: 'bg-zinc-100 border border-zinc-300' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('theme', opt.value)}
                      disabled={readOnly}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-60 ${
                        form.theme === opt.value
                          ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20'
                          : 'border-zinc-200 bg-white hover:border-zinc-300'
                      }`}
                    >
                      <span className={`h-8 w-8 shrink-0 rounded-lg ${opt.swatch}`} />
                      <span>
                        <span className="block text-sm font-medium text-zinc-800">{opt.label}</span>
                        <span className="block text-[11px] text-zinc-400">{opt.desc}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-zinc-700">照片水印</p>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-zinc-800">开启水印</p>
                    <p className="mt-0.5 text-xs text-zinc-400">在相册照片上显示店铺水印</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.watermark}
                    aria-label="照片水印"
                    onClick={() => update('watermark', !form.watermark)}
                    disabled={readOnly}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${
                      form.watermark ? 'bg-emerald-600' : 'bg-zinc-300'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                        form.watermark ? 'left-[22px]' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-medium text-zinc-700">相册语言</p>
                <div className="flex flex-wrap gap-2">
                  {LANG_OPTIONS.map((opt) => {
                    const allowed = planLangs.includes(opt.code);
                    const checked = form.langs.includes(opt.code);
                    return (
                      <label
                        key={opt.code}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                          !allowed
                            ? 'cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400'
                            : checked
                              ? 'cursor-pointer border-emerald-500 bg-emerald-50/60 text-zinc-800'
                              : 'cursor-pointer border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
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
                        {!allowed ? <span className="text-[11px]">（多门店版可用）</span> : null}
                      </label>
                    );
                  })}
                </div>
                {errors.lang ? <p className="mt-1.5 text-xs text-red-600">{errors.lang}</p> : null}
                <p className="mt-2 text-xs text-zinc-400">
                  当前套餐支持：{planLangs.join(' / ')}；相册会按顾客语言显示对应文案。
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
            <button
              type="submit"
              disabled={saving || readOnly}
              title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
              data-testid="shop-save-btn"
              className={btnPrimary}
            >
              {saving ? <Spinner className="h-4 w-4" /> : null}
              {saving ? '保存中…' : '保存店铺信息'}
            </button>
          </div>
        </Card>
      </form>
    </>
  );
}
