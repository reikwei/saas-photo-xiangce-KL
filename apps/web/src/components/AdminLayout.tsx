import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  BuildingIcon,
  ClipboardIcon,
  HomeIcon,
  InboxIcon,
  LogoutIcon,
  MenuIcon,
  PackageIcon,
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
  { to: '/plans', label: '套餐配置', icon: <PackageIcon className="h-4.5 w-4.5" /> },
  { to: '/leads', label: '官网线索', icon: <InboxIcon className="h-4.5 w-4.5" /> },
  { to: '/audit', label: '审计日志', icon: <ClipboardIcon className="h-4.5 w-4.5" /> },
  { to: '/telegram', label: 'Telegram 通知', icon: <TelegramIcon className="h-4.5 w-4.5" /> },
];

function pageTitle(pathname: string): string {
  if (pathname === '/' || pathname === '') return '平台概览';
  if (pathname === '/tenants') return '租户管理';
  if (pathname.startsWith('/tenants/')) return '租户详情';
  if (pathname === '/plans') return '套餐配置';
  if (pathname === '/leads') return '官网线索';
  if (pathname === '/audit') return '审计日志';
  if (pathname === '/telegram') return 'Telegram 通知';
  return '总控后台';
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-4 py-5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-600 text-sm font-bold text-white shadow-lg shadow-indigo-900/30">
        控
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-white">总控后台</p>
        <p className="truncate text-[11px] text-zinc-400">KL Album 平台管理</p>
      </div>
    </div>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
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
      <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/30 text-xs font-semibold text-indigo-100">
          {displayName.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-zinc-100">{displayName}</p>
          <p className="truncate text-[11px] text-zinc-400">{auth.user.email}</p>
        </div>
      </div>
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

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.title = `${pageTitle(location.pathname)} · 总控后台`;
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
  };

  const displayName = auth?.user.name || auth?.user.email || '';
  const title = pageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-zinc-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-zinc-900 md:flex">
        <Brand />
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
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                  {displayName.slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden leading-tight sm:block">
                  <p className="max-w-[140px] truncate text-xs font-medium text-zinc-800">
                    {displayName}
                  </p>
                  <p className="text-[10px] text-zinc-500">{auth?.user.email}</p>
                </div>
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
