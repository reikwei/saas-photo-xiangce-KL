import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AppShopResponse, ShopSettings, ShopTenant } from '../types';
import { AlbumLinks } from '../components/AlbumLinks';
import { TelegramSettingsCard } from '../components/TelegramSettings';
import { AccountSettingsCard } from '../components/AccountSettings';
import { AlertTriangleIcon, FlagIcon, LinkIcon } from '../components/Icons';
import {
  Card,
  ErrorBlock,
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

export function SettingsPage() {
  const { auth, readOnly } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [tenant, setTenant] = useState<ShopTenant | null>(null);
  const [savingLang, setSavingLang] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<AppShopResponse>('/api/app/shop');
      setShop(res.shop);
      setTenant(res.tenant);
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

  const currentLangs = (shop?.lang ?? 'zh,en')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => LANG_ORDER.includes(s));

  const toggleLang = async (code: string) => {
    if (!shop || savingLang || readOnly) return;
    if (!planLangs.includes(code)) {
      toast.error('当前套餐不支持该语言');
      return;
    }
    const has = currentLangs.includes(code);
    if (has && currentLangs.length === 1) {
      toast.error('至少保留一种语言');
      return;
    }
    const next = has ? currentLangs.filter((l) => l !== code) : [...currentLangs, code];
    next.sort((a, b) => LANG_ORDER.indexOf(a) - LANG_ORDER.indexOf(b));
    setSavingLang(true);
    try {
      const res = await api.patch<{ shop: ShopSettings }>('/api/app/shop', {
        lang: next.join(','),
      });
      setShop(res.shop);
      toast.success('语言设置已保存');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingLang(false);
    }
  };

  if (loading && !shop) {
    return (
      <>
        <PageHeader title="设置" description="相册链接、语言、Telegram 通知与账号设置" />
        <LoadingBlock label="正在加载设置…" />
      </>
    );
  }

  if (error && !shop) {
    return (
      <>
        <PageHeader title="设置" description="相册链接、语言、Telegram 通知与账号设置" />
        <ErrorBlock message={error} onRetry={() => void load()} />
      </>
    );
  }

  if (!shop || !tenant) return null;

  return (
    <>
      <PageHeader title="设置" description="相册链接、语言、Telegram 通知与账号设置" />

      {readOnly ? (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangleIcon className="h-4.5 w-4.5 shrink-0 text-red-600" />
          只读模式：店铺已停用或到期，无法修改设置。
        </div>
      ) : null}

      <div className="space-y-5">
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <LinkIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">相册链接</h2>
              <p className="text-xs text-zinc-500">复制链接分享给顾客，或用于生成二维码</p>
            </div>
          </div>
          <AlbumLinks slug={tenant.slug} />
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">相册语言（双语开关）</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                开启的语言会显示在相册语言切换中，顾客可自行切换
              </p>
            </div>
            {savingLang ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                <Spinner className="h-3.5 w-3.5" />
                保存中…
              </span>
            ) : null}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {LANG_OPTIONS.map((opt) => {
              const allowed = planLangs.includes(opt.code);
              const checked = currentLangs.includes(opt.code);
              return (
                <label
                  key={opt.code}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                    !allowed
                      ? 'cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400'
                      : readOnly || savingLang
                        ? 'cursor-not-allowed border-zinc-200 bg-white text-zinc-500'
                        : checked
                          ? 'cursor-pointer border-emerald-500 bg-emerald-50/60 text-zinc-800'
                          : 'cursor-pointer border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                  }`}
                  title={!allowed ? '当前套餐不支持该语言' : undefined}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={readOnly || savingLang || !allowed}
                    onChange={() => void toggleLang(opt.code)}
                    data-lang={opt.code}
                    className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  {opt.label}
                  {!allowed ? <span className="text-[11px]">（多门店版可用）</span> : null}
                </label>
              );
            })}
          </div>
          <p className="mt-2.5 text-xs text-zinc-400">
            当前套餐支持：{planLangs.join(' / ')}；修改会立即同步到相册。
          </p>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <FlagIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">举报入口说明</h2>
              <p className="text-xs text-zinc-500">相册页底部已内置举报入口</p>
            </div>
          </div>
          <div className="mt-4 space-y-2 rounded-xl bg-zinc-50 p-3.5 text-xs leading-5 text-zinc-600">
            <p>
              顾客在相册页底部可以点击「举报」，填写举报原因与补充说明（可选关联具体技师），提交后会记录到平台线索中，由平台审核处理。
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>举报原因必填（1–200 字），补充说明最多 1000 字</li>
              <li>同一 IP 每分钟最多提交 10 次，防止恶意刷举报</li>
              <li>涉及违规内容时，平台可一键下架对应技师或暂停相册</li>
            </ul>
            <p className="text-zinc-400">
              相册地址：{`https://${tenant.slug}.welotg.com`}；如需修改店铺名称、地址、主题或水印，请前往「店铺信息」。
            </p>
          </div>
        </Card>

        <TelegramSettingsCard />

        <AccountSettingsCard accent="emerald" allowEmailChange={false} />
      </div>
    </>
  );
}
