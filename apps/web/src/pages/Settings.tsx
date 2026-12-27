import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { ROLE_LABEL } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AppShopResponse, ShopSettings, ShopTenant } from '../types';
import { AlbumLinks } from '../components/AlbumLinks';
import { TelegramSettingsCard } from '../components/TelegramSettings';
import { AccountSettingsCard } from '../components/AccountSettings';
import {
  CardIcon,
  ChevronRightIcon,
  FlagIcon,
  LinkIcon,
  LogoutIcon,
  ShieldIcon,
  StoreIcon,
  ZonesIcon,
} from '../components/Icons';
import {
  MobileCard,
  MobileError,
  PageSkeleton,
  ReadOnlyNotice,
} from '../components/MobileUI';
import { Spinner } from '../components/UI';

const LANG_OPTIONS = [
  { code: 'zh', label: '中文' },
  { code: 'en', label: 'English' },
  { code: 'ms', label: 'Bahasa Melayu' },
];

const LANG_ORDER = ['zh', 'en', 'ms'];

export function SettingsPage() {
  const { auth, readOnly, isOwner, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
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

  useEffect(() => {
    if (location.hash !== '#account' || loading || !shop) return;
    const el = document.getElementById('account');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash, loading, shop]);

  const handleLogout = async () => {
    const wasImpersonated = Boolean(auth?.impersonated);
    await logout();
    if (wasImpersonated) {
      window.location.assign('/admin');
      return;
    }
    navigate('/login', { replace: true });
  };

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
    return <PageSkeleton cards={4} />;
  }

  if (error && !shop) {
    return <MobileError message={error} onRetry={() => void load()} />;
  }

  if (!shop || !tenant) return null;

  const displayName = auth?.user.name?.trim() || auth?.user.email || '';
  const quickLinks = [
    ...(isOwner
      ? [
          {
            to: '/team',
            label: '团队账号',
            icon: <ShieldIcon className="h-4 w-4" />,
            iconClass: 'bg-sky-50 text-sky-600',
            testId: 'me-link-team',
          },
          {
            to: '/billing',
            label: '套餐账单',
            icon: <CardIcon className="h-4 w-4" />,
            iconClass: 'bg-amber-50 text-amber-600',
            testId: 'me-link-billing',
          },
        ]
      : []),
    {
      to: '/zones',
      label: '分区管理',
      icon: <ZonesIcon className="h-4 w-4" />,
      iconClass: 'bg-emerald-50 text-emerald-600',
      testId: 'me-link-zones',
    },
    {
      to: '/shop',
      label: '店铺信息',
      icon: <StoreIcon className="h-4 w-4" />,
      iconClass: 'bg-zinc-100 text-zinc-600',
      testId: 'me-link-shop',
    },
  ];

  return (
    <div className="space-y-3">
      {readOnly ? (
        <ReadOnlyNotice>只读模式：店铺已停用或到期，无法修改设置。</ReadOnlyNotice>
      ) : null}

      <MobileCard className="p-4">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-zinc-900">{displayName}</p>
          <p className="mt-0.5 truncate text-xs text-zinc-500">
            {auth ? ROLE_LABEL[auth.user.role] : ''} · {auth?.user.email}
          </p>
          <p className="mt-0.5 truncate text-xs text-zinc-400">{tenant.name}</p>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          data-testid="logout-btn"
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white text-sm font-medium text-red-600 transition active:bg-red-50"
        >
          <LogoutIcon className="h-4 w-4" />
          退出登录
        </button>
      </MobileCard>

      <MobileCard>
        <div className="divide-y divide-zinc-100">
          {quickLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              data-testid={item.testId}
              className="flex h-14 items-center gap-3 px-4 transition active:bg-zinc-50"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}
              >
                {item.icon}
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium text-zinc-800">{item.label}</span>
              <ChevronRightIcon className="h-4 w-4 shrink-0 text-zinc-300" />
            </Link>
          ))}
        </div>
      </MobileCard>

      <MobileCard className="p-4">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <LinkIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-zinc-900">相册链接</h2>
          </div>
        </div>
        <AlbumLinks slug={tenant.slug} />
      </MobileCard>

      <MobileCard className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-zinc-900">相册语言（双语开关）</h2>
          </div>
          {savingLang ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
              <Spinner className="h-3.5 w-3.5" />
              保存中…
            </span>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {LANG_OPTIONS.map((opt) => {
            const allowed = planLangs.includes(opt.code);
            const checked = currentLangs.includes(opt.code);
            return (
              <label
                key={opt.code}
                className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-sm transition ${
                  !allowed
                    ? 'cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400'
                    : readOnly || savingLang
                      ? 'cursor-not-allowed border-zinc-200 bg-white text-zinc-500'
                      : checked
                        ? 'cursor-pointer border-emerald-500 bg-emerald-50/60 text-zinc-800'
                        : 'cursor-pointer border-zinc-200 bg-white text-zinc-600 active:bg-zinc-50'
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
        <p className="mt-2.5 text-xs leading-5 text-zinc-400">
          当前套餐支持：{planLangs.join(' / ')}；修改会立即同步到相册。
        </p>
      </MobileCard>

      <MobileCard className="p-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <FlagIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-zinc-900">举报入口说明</h2>
          </div>
        </div>
        <div className="mt-3 space-y-2 rounded-xl bg-zinc-50 p-3.5 text-xs leading-5 text-zinc-600">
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
      </MobileCard>

      <TelegramSettingsCard />

      <div id="account" className="scroll-mt-20">
        <AccountSettingsCard accent="emerald" allowEmailChange={false} mobile />
      </div>
    </div>
  );
}
