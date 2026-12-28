import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  BuildingIcon,
  CardIcon,
  ClipboardIcon,
  HomeIcon,
  InboxIcon,
  LogoutIcon,
  MenuIcon,
  PackageIcon,
  SettingsIcon,
  TelegramIcon,
  XIcon,
} from './Icons';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: '平台概览', icon: <HomeIcon className="h-4.5 w-4.5" />, end: true },
  { to: '/tenants', label: '租户管理', icon: <BuildingIcon className="h-4.5 w-4.5" /> },
  { to: '/invoices', label: '发票管理', icon: <CardIcon className="h-4.5 w-4.5" /> },
  { to: '/plans', label: '套餐配置', icon: <PackageIcon className="h-4.5 w-4.5" /> },
  { to: '/leads', label: '官网线索', icon: <InboxIcon className="h-4.5 w-4.5" /> },
  { to: '/audit', label: '审计日志', icon: <ClipboardIcon className="h-4.5 w-4.5" /> },
  { to: '/system', label: '系统配置', icon: <SettingsIcon className="h-4.5 w-4.5" /> },
  { to: '/telegram', label: 'Telegram 通知', icon: <TelegramIcon className="h-4.5 w-4.5" /> },
];

function pageTitle(pathname: string): string {
  if (pathname === '/' || pathname === '') return '平台概览';
  if (pathname === '/tenants') return '租户管理';
  if (pathname.startsWith('/tenants/')) return '租户详情';
  if (pathname === '/invoices') return '发票管理';
  if (pathname === '/account') return '账号设置';
  if (pathname === '/plans') return '套餐配置';
  if (pathname === '/leads') return '官网线索';
  if (pathname === '/audit') return '审计日志';
  if (pathname === '/system') return '系统配置';
  if (pathname === '/telegram') return 'Telegram 通知';
  return '总控后台';
}

function Brand() {
  return (
    <div className="flex items-center px-4 py-5">
      <p className="truncate text-sm font-semibold text-white">樱花相册</p>
    </div>
  );
}

function NavList({
  onNavigate,
  unpaidCount,
  newLeadsCount,
}: {
  onNavigate?: () => void;
  unpaidCount: number;
  newLeadsCount: number;
}) {
  return (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          data-nav={item.to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              isActive
                ? 'bg-indigo-500/15 text-indigo-300'
                : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
            }`
          }
        >
          {item.icon}
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.to === '/invoices' && unpaidCount > 0 ? (
            <span
              data-testid="nav-invoices-badge"
              title={`${unpaidCount} 张未付款发票`}
              className="ml-auto inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white"
            >
              {unpaidCount > 99 ? '99+' : unpaidCount}
            </span>
          ) : null}
          {item.to === '/leads' && newLeadsCount > 0 ? (
            <span
              data-testid="nav-leads-badge"
              title={`${newLeadsCount} 条新线索`}
              className="ml-auto inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white"
            >
              {newLeadsCount > 99 ? '99+' : newLeadsCount}
            </span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  );
}

function UserFooter({ onLogout, onNavigate }: { onLogout: () => void; onNavigate?: () => void }) {
  const { auth } = useAuth();
  if (!auth) return null;
  const displayName = auth.user.name || auth.user.email;
  return (
    <div className="border-t border-white/10 p-3">
      <Link
        to="/account"
        onClick={onNavigate}
        data-testid="admin-account-link"
        title="账号设置"
        className="flex items-center gap-2 rounded-xl px-3 py-2.5 transition hover:bg-white/5"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-zinc-100">{displayName}</p>
          <p className="truncate text-[11px] text-zinc-400">{auth.user.email}</p>
        </div>
        <SettingsIcon className="h-4 w-4 shrink-0 text-zinc-500" />
      </Link>
      <button
        type="button"
        onClick={onLogout}
        data-testid="admin-logout-btn"
        className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-zinc-400 transition hover:bg-white/5 hover:text-red-300"
      >
        <LogoutIcon className="h-4 w-4" />
        退出登录
      </button>
    </div>
  );
}

export function AdminLayout() {
  const { auth, logout } = useAuth();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unpaidCount, setUnpaidCount] = useState(0);
  const [newLeadsCount, setNewLeadsCount] = useState(0);

  const refreshUnpaid = useCallback(async () => {
    try {
      const res = await api.get<{ unpaid_count: number }>('/api/admin/invoices/unpaid-count');
      setUnpaidCount(Number(res.unpaid_count ?? 0));
    } catch {
      // 红点提示为尽力而为，失败不打扰页面
    }
  }, []);

  const refreshNewLeads = useCallback(async () => {
    try {
      const res = await api.get<{ new_count: number }>('/api/admin/leads/new-count');
      setNewLeadsCount(Number(res.new_count ?? 0));
    } catch {
      // 红点提示为尽力而为，失败不打扰页面
    }
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.title = `${pageTitle(location.pathname)} · 樱花相册`;
  }, [location.pathname]);

  useEffect(() => {
    void refreshUnpaid();
    void refreshNewLeads();
    const timer = window.setInterval(() => {
      void refreshUnpaid();
      void refreshNewLeads();
    }, 30000);
    const onUnpaidChanged = (event: Event) => {
      const detail = (event as CustomEvent<number>).detail;
      if (typeof detail === 'number') setUnpaidCount(detail);
      else void refreshUnpaid();
    };
    const onLeadsChanged = (event: Event) => {
      const detail = (event as CustomEvent<number>).detail;
      if (typeof detail === 'number') setNewLeadsCount(detail);
      else void refreshNewLeads();
    };
    window.addEventListener('admin:unpaid-changed', onUnpaidChanged);
    window.addEventListener('admin:leads-changed', onLeadsChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('admin:unpaid-changed', onUnpaidChanged);
      window.removeEventListener('admin:leads-changed', onLeadsChanged);
    };
  }, [location.pathname, refreshUnpaid, refreshNewLeads]);

  const handleLogout = async () => {
    await logout();
  };

  const displayName = auth?.user.name || auth?.user.email || '';
  const title = pageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-zinc-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-zinc-900 md:flex">
        <Brand />
        <NavList unpaidCount={unpaidCount} newLeadsCount={newLeadsCount} />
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
              <Brand />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white"
                aria-label="关闭菜单"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <NavList
              onNavigate={() => setDrawerOpen(false)}
              unpaidCount={unpaidCount}
              newLeadsCount={newLeadsCount}
            />
            <UserFooter onLogout={() => void handleLogout()} onNavigate={() => setDrawerOpen(false)} />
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
                data-testid="admin-menu-btn"
                className="rounded-lg p-2 text-zinc-600 transition hover:bg-zinc-100 md:hidden"
                aria-label="打开菜单"
              >
                <MenuIcon className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-900">{title}</p>
                <p className="truncate text-[11px] text-zinc-500 md:hidden">总控后台</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <span className="hidden items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 sm:inline-flex">
                平台管理员
              </span>
              <div className="hidden leading-tight sm:block">
                <p className="max-w-[140px] truncate text-xs font-medium text-zinc-800">
                  {displayName}
                </p>
                <p className="text-[10px] text-zinc-500">{auth?.user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                data-testid="admin-header-logout-btn"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900"
              >
                <LogoutIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">登出</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
