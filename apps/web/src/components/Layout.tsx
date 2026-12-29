import { useEffect, useState, type ComponentType, type SVGProps } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { daysUntil, formatDate } from '../lib/format';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  HomeIcon,
  Info,
  ShieldIcon,
  StoreIcon,
  UserIcon,
  UsersIcon,
} from './Icons';

interface TabItem {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
}

const TABS: TabItem[] = [
  { to: '/', label: '今日', icon: HomeIcon, end: true },
  { to: '/staff', label: '技师', icon: UsersIcon },
  { to: '/shop', label: '店铺', icon: StoreIcon },
  { to: '/settings', label: '我的', icon: UserIcon },
];

function pageTitle(pathname: string): string {
  if (pathname === '/' || pathname === '') return '今日概览';
  if (pathname === '/staff') return '技师管理';
  if (pathname === '/staff/new') return '新增技师';
  if (pathname.startsWith('/staff/')) return '编辑技师';
  if (pathname === '/zones') return '分类管理';
  if (pathname === '/shop') return '店铺信息';
  if (pathname === '/team') return '团队账号';
  if (pathname === '/billing') return '套餐账单';
  if (pathname === '/settings') return '我的';
  return '商家后台';
}

function isSubPage(pathname: string): boolean {
  return (
    pathname === '/staff/new' ||
    (pathname.startsWith('/staff/') && pathname !== '/staff') ||
    pathname === '/zones' ||
    pathname === '/team' ||
    pathname === '/billing'
  );
}

function backTarget(pathname: string): string {
  if (pathname === '/staff/new' || pathname.startsWith('/staff/')) return '/staff';
  if (pathname === '/zones') return '/shop';
  if (pathname === '/team' || pathname === '/billing') return '/settings';
  return '/';
}

function ImpersonationBanner() {
  const { auth, logout } = useAuth();
  const [exiting, setExiting] = useState(false);
  if (!auth?.impersonated) return null;
  const handleExit = async () => {
    if (exiting) return;
    setExiting(true);
    try {
      const res = await api.post<{ ok: boolean; redirect?: string }>(
        '/api/auth/exit-impersonation',
      );
      window.location.assign(res.redirect || '/admin/');
    } catch {
      await logout();
      window.location.assign('/admin/');
    }
  };
  return (
    <div
      data-testid="impersonation-banner"
      className="flex items-start gap-2 border-b border-amber-300 bg-amber-100 px-4 py-2.5 text-xs leading-5 text-amber-950"
    >
      <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
      <span className="min-w-0 flex-1">
        正在以「{auth.tenant?.name ?? '当前店铺'}」店长身份代登录（操作人：
        {auth.impersonatedBy || '平台管理员'}），所有操作会记入审计日志。
      </span>
      <button
        type="button"
        onClick={() => void handleExit()}
        disabled={exiting}
        data-testid="exit-impersonation-btn"
        className="inline-flex h-8 shrink-0 items-center rounded-lg bg-amber-600 px-2.5 text-xs font-medium text-white transition active:bg-amber-700 disabled:opacity-60"
      >
        返回管理后台
      </button>
    </div>
  );
}

function SignupRouteNoticeBanner() {
  const [notice, setNotice] = useState<{ slug: string; route_status: string } | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('kl_signup_route_notice');
      if (!raw) return;
      sessionStorage.removeItem('kl_signup_route_notice');
      const parsed = JSON.parse(raw) as { slug?: unknown; route_status?: unknown };
      if (
        typeof parsed.slug === 'string' &&
        typeof parsed.route_status === 'string' &&
        parsed.route_status !== 'active'
      ) {
        setNotice({ slug: parsed.slug, route_status: parsed.route_status });
      }
    } catch {
      // ignore malformed or unavailable sessionStorage
    }
  }, []);
  if (!notice) return null;
  return (
    <div
      data-testid="signup-route-notice"
      className="flex items-start gap-2 border-b border-sky-200 bg-sky-50 px-4 py-2.5 text-xs leading-5 text-sky-900"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
      <span className="min-w-0 flex-1">
        {notice.route_status === 'failed'
          ? `子域名 https://${notice.slug}.welotg.com 自动开通失败，请联系平台处理；可先用 https://p.welotg.com/${notice.slug} 访问相册。`
          : `子域名 https://${notice.slug}.welotg.com 正在开通中，稍候生效；可先用 https://p.welotg.com/${notice.slug} 访问相册。`}
      </span>
      <button
        type="button"
        onClick={() => setNotice(null)}
        className="inline-flex h-8 shrink-0 items-center rounded-lg bg-sky-600 px-2.5 text-xs font-medium text-white transition active:bg-sky-700"
      >
        知道了
      </button>
    </div>
  );
}

function SuspendedBanner() {
  const { suspended, isOwner } = useAuth();
  if (!suspended) return null;
  return (
    <div className="flex items-start gap-2 border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs leading-5 text-red-800">
      <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
      <span className="min-w-0 flex-1">
        店铺已停用或已到期，当前为<strong className="font-semibold">只读模式</strong>，无法修改数据。
      </span>
      {isOwner ? (
        <Link
          to="/billing"
          className="inline-flex h-8 shrink-0 items-center rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white transition active:bg-red-700"
        >
          去续费
        </Link>
      ) : null}
    </div>
  );
}

function ExpiryBanner() {
  const { auth, isOwner, suspended } = useAuth();
  const tenant = auth?.tenant;
  if (!tenant || suspended) return null;
  if (tenant.status === 'suspended' || tenant.status === 'cancelled') return null;
  const expiry =
    tenant.status === 'trial'
      ? (tenant.trial_ends_at ?? tenant.period_ends_at)
      : tenant.period_ends_at;
  if (!expiry) return null;
  const days = daysUntil(expiry);
  if (days === null || days > 7) return null;

  const label = tenant.status === 'trial' ? '试用' : '套餐';
  let timing: string;
  if (days < 0) timing = `已过期 ${-days} 天`;
  else if (days === 0) timing = '今天到期';
  else timing = `还剩 ${days} 天`;

  return (
    <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs leading-5 text-amber-900">
      <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <span className="min-w-0 flex-1">
        {label}
        {days < 0 ? '已到期' : '即将到期'}：{timing}（到期日 {formatDate(expiry)}）。请及时续费，避免相册暂停服务。
      </span>
      {isOwner ? (
        <Link
          to="/billing"
          className="inline-flex h-8 shrink-0 items-center rounded-lg bg-amber-500 px-2.5 text-xs font-medium text-white transition active:bg-amber-600"
        >
          去续费
        </Link>
      ) : null}
    </div>
  );
}

function TabBar({ pathname }: { pathname: string }) {
  return (
    <nav
      data-testid="tabbar"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <div className="grid h-[60px] grid-cols-4">
        {TABS.map((tab) => {
          const active = tab.end
            ? pathname === tab.to
            : pathname === tab.to || pathname.startsWith(`${tab.to}/`);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              data-tab={tab.to}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                active ? 'text-emerald-600' : 'text-zinc-400 active:text-zinc-600'
              }`}
            >
              <Icon className={`h-[22px] w-[22px] ${active ? 'stroke-[2.1]' : ''}`} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Layout() {
  const { auth } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const shopName = auth?.tenant?.name || '商家后台';
  const displayName = auth?.user.name || auth?.user.email || '';
  const title = pageTitle(location.pathname);
  const subPage = isSubPage(location.pathname);
  const showTabBar = !subPage;

  return (
    <div className="min-h-dvh bg-zinc-200/70">
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-zinc-50 shadow-xl shadow-zinc-900/10">
        <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="flex h-14 items-center gap-2 px-3">
            {subPage ? (
              <button
                type="button"
                onClick={() => navigate(backTarget(location.pathname))}
                data-testid="appbar-back"
                aria-label="返回"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-700 transition active:bg-zinc-100"
              >
                <ArrowLeftIcon className="h-5 w-5" />
              </button>
            ) : null}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <p
                data-testid="appbar-title"
                className="truncate text-[17px] font-semibold leading-tight text-zinc-900"
              >
                {title}
              </p>
              <span className="max-w-[120px] shrink-0 truncate rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                {shopName}
              </span>
            </div>
            {!subPage ? (
              <Link
                to="/settings#account"
                data-testid="appbar-account"
                aria-label="当前账号"
                className="inline-flex h-10 max-w-[104px] shrink-0 items-center justify-center truncate rounded-full bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition active:bg-emerald-100"
              >
                {displayName}
              </Link>
            ) : (
              <span className="h-10 w-10 shrink-0" aria-hidden="true" />
            )}
          </div>
        </header>

        <SignupRouteNoticeBanner />
        <ImpersonationBanner />
        <SuspendedBanner />
        <ExpiryBanner />

        <main
          className={`flex-1 px-4 pt-4 ${
            showTabBar
              ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]'
              : 'pb-8'
          }`}
        >
          <Outlet />
        </main>

        {showTabBar ? <TabBar pathname={location.pathname} /> : null}
      </div>
    </div>
  );
}
