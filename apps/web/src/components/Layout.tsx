import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { daysUntil, formatDate, ROLE_LABEL } from '../lib/format';
import {
  AlertTriangleIcon,
  CardIcon,
  HomeIcon,
  Info,
  LogoutIcon,
  MenuIcon,
  SettingsIcon,
  ShieldIcon,
  StoreIcon,
  UsersIcon,
  XIcon,
  ZonesIcon,
} from './Icons';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  ownerOnly?: boolean;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: '今日概览', icon: <HomeIcon className="h-4.5 w-4.5" />, end: true },
  { to: '/staff', label: '技师管理', icon: <UsersIcon className="h-4.5 w-4.5" /> },
  { to: '/zones', label: '分区管理', icon: <ZonesIcon className="h-4.5 w-4.5" /> },
  { to: '/shop', label: '店铺信息', icon: <StoreIcon className="h-4.5 w-4.5" /> },
  { to: '/team', label: '团队账号', icon: <ShieldIcon className="h-4.5 w-4.5" />, ownerOnly: true },
  { to: '/billing', label: '套餐账单', icon: <CardIcon className="h-4.5 w-4.5" />, ownerOnly: true },
  { to: '/settings', label: '设置', icon: <SettingsIcon className="h-4.5 w-4.5" /> },
];

function pageTitle(pathname: string): string {
  if (pathname === '/' || pathname === '') return '今日概览';
  if (pathname === '/staff') return '技师管理';
  if (pathname === '/staff/new') return '新增技师';
  if (pathname.startsWith('/staff/')) return '编辑技师';
  if (pathname === '/zones') return '分区管理';
  if (pathname === '/shop') return '店铺信息';
  if (pathname === '/team') return '团队账号';
  if (pathname === '/billing') return '套餐账单';
  if (pathname === '/settings') return '设置';
  return '商家后台';
}

function Brand({ shopName }: { shopName: string }) {
  return (
    <div className="flex items-center gap-2.5 px-4 py-5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-sm font-bold text-white shadow-lg shadow-emerald-900/30">
        相
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-white">相册后台</p>
        <p className="truncate text-[11px] text-zinc-400">{shopName}</p>
      </div>
    </div>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { isOwner } = useAuth();
  const items = NAV_ITEMS.filter((item) => !item.ownerOnly || isOwner);
  return (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          data-nav={item.to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              isActive
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
            }`
          }
        >
          {item.icon}
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

function UserFooter({ onLogout }: { onLogout: () => void }) {
  const { auth } = useAuth();
  if (!auth) return null;
  const displayName = auth.user.name || auth.user.email;
  return (
    <div className="border-t border-white/10 p-3">
      <Link
        to="/settings"
        data-testid="user-footer-link"
        title="账号设置（修改密码）"
        className="flex items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-white/5"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-xs font-semibold text-zinc-100">
          {displayName.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-zinc-100">{displayName}</p>
          <p className="truncate text-[11px] text-zinc-400">
            {ROLE_LABEL[auth.user.role]} · {auth.user.email}
          </p>
        </div>
        <span className="shrink-0 text-xs text-zinc-500">账号设置 ›</span>
      </Link>
      <button
        type="button"
        onClick={onLogout}
        className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-zinc-400 transition hover:bg-white/5 hover:text-red-300"
      >
        <LogoutIcon className="h-4 w-4" />
        退出登录
      </button>
    </div>
  );
}

function ImpersonationBanner() {
  const { auth, logout } = useAuth();
  if (!auth?.impersonated) return null;
  const handleExit = async () => {
    await logout();
    window.location.assign('/admin');
  };
  return (
    <div
      data-testid="impersonation-banner"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-300 bg-amber-100 px-4 py-2.5 text-sm text-amber-950 sm:px-6"
    >
      <ShieldIcon className="h-4.5 w-4.5 shrink-0 text-amber-700" />
      <span className="flex-1">
        正在以「{auth.tenant?.name ?? '当前店铺'}」店长身份代登录（操作人：
        {auth.impersonatedBy || '平台管理员'}），所有操作会记入审计日志。
      </span>
      <button
        type="button"
        onClick={() => void handleExit()}
        data-testid="exit-impersonation-btn"
        className="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-amber-700"
      >
        退出代登录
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
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900 sm:px-6"
    >
      <Info className="h-4.5 w-4.5 shrink-0 text-sky-600" />
      <span className="flex-1">
        {notice.route_status === 'failed'
          ? `子域名 https://${notice.slug}.welotg.com 自动开通失败，请联系平台处理；可先用 https://p.welotg.com/${notice.slug} 访问相册。`
          : `子域名 https://${notice.slug}.welotg.com 正在开通中，稍候生效；可先用 https://p.welotg.com/${notice.slug} 访问相册。`}
      </span>
      <button
        type="button"
        onClick={() => setNotice(null)}
        className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-sky-700"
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
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 sm:px-6">
      <AlertTriangleIcon className="h-4.5 w-4.5 shrink-0 text-red-600" />
      <span className="flex-1">
        店铺已停用或已到期，当前为<strong className="font-semibold">只读模式</strong>，无法修改数据。
      </span>
      {isOwner ? (
        <Link
          to="/billing"
          className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-red-700"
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
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:px-6">
      <AlertTriangleIcon className="h-4.5 w-4.5 shrink-0 text-amber-600" />
      <span className="flex-1">
        {label}
        {days < 0 ? '已到期' : '即将到期'}：{timing}（到期日 {formatDate(expiry)}）。请及时续费，避免相册暂停服务。
      </span>
      {isOwner ? (
        <Link
          to="/billing"
          className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-amber-600"
        >
          去续费
        </Link>
      ) : null}
    </div>
  );
}

export function Layout() {
  const { auth, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    const wasImpersonated = Boolean(auth?.impersonated);
    await logout();
    if (wasImpersonated) {
      window.location.assign('/admin');
      return;
    }
    navigate('/login', { replace: true });
  };

  const shopName = auth?.tenant?.name || '商家后台';
  const displayName = auth?.user.name || auth?.user.email || '';
  const title = pageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-zinc-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-zinc-900 md:flex">
        <Brand shopName={shopName} />
        <NavList />
        <UserFooter onLogout={() => void handleLogout()} />
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-zinc-900/60 animate-fade-in"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative flex h-full w-64 max-w-[82vw] flex-col bg-zinc-900 shadow-2xl animate-slide-in-left">
            <div className="flex items-center justify-between pr-2">
              <Brand shopName={shopName} />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white"
                aria-label="关闭菜单"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <NavList onNavigate={() => setDrawerOpen(false)} />
            <UserFooter onLogout={() => void handleLogout()} />
          </div>
        </div>
      ) : null}

      <div className="md:pl-60">
        <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/85 backdrop-blur">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                data-testid="menu-btn"
                className="rounded-lg p-2 text-zinc-600 transition hover:bg-zinc-100 md:hidden"
                aria-label="打开菜单"
              >
                <MenuIcon className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-900">{title}</p>
                <p className="truncate text-[11px] text-zinc-500 md:hidden">{shopName}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <span className="hidden items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 sm:inline-flex">
                <StoreIcon className="h-3.5 w-3.5 text-zinc-500" />
                {shopName}
              </span>
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-700">
                  {displayName.slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden leading-tight sm:block">
                  <p className="max-w-[120px] truncate text-xs font-medium text-zinc-800">
                    {displayName}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {auth ? ROLE_LABEL[auth.user.role] : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                data-testid="logout-btn"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900"
              >
                <LogoutIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">登出</span>
              </button>
            </div>
          </div>
        </header>

        <SignupRouteNoticeBanner />
        <ImpersonationBanner />
        <SuspendedBanner />
        <ExpiryBanner />

        <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
