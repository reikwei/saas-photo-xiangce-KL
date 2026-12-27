import type { ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { AdminLayout } from './components/AdminLayout';
import { FullScreenLoader } from './components/UI';
import { AlertCircle } from './components/Icons';
import { LoginPage } from './pages/Login';
import { DashboardPage } from './pages/Dashboard';
import { StaffListPage } from './pages/StaffList';
import { StaffEditPage } from './pages/StaffEdit';
import { ZonesPage } from './pages/Zones';
import { ShopPage } from './pages/Shop';
import { TeamPage } from './pages/Team';
import { BillingPage } from './pages/Billing';
import { SettingsPage } from './pages/Settings';
import { SignupPage } from './pages/Signup';
import { AdminLoginPage, AdminForbidden } from './pages/admin/AdminLogin';
import { AdminOverviewPage } from './pages/admin/AdminOverview';
import { AdminTenantsPage } from './pages/admin/AdminTenants';
import { AdminTenantDetailPage } from './pages/admin/AdminTenantDetail';
import { AdminPlansPage } from './pages/admin/AdminPlans';
import { AdminLeadsPage } from './pages/admin/AdminLeads';
import { AdminAuditPage } from './pages/admin/AdminAudit';
import { AdminSystemPage } from './pages/admin/AdminSystem';
import { AdminTelegramPage } from './pages/admin/AdminTelegram';
import { AdminInvoicesPage } from './pages/admin/AdminInvoices';
import { AdminAccountPage } from './pages/admin/AdminAccount';
import { SiteApp } from './site/SiteApp';

function ForbiddenAccount() {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const isStaff = auth?.user.role === 'staff';
  const isPlatform = auth?.user.role === 'platform';
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="text-base font-semibold text-zinc-900">该账号无法进入商家后台</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-500">
          {isStaff
            ? '技师账号暂不支持登录商家后台（M1 仅支持店长与前台账号）。'
            : '平台管理员请使用总控后台；商家后台仅支持店长与前台账号。'}
        </p>
        {isPlatform ? (
          <button
            type="button"
            onClick={() => window.location.assign('/admin')}
            className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-xl bg-indigo-600 px-4 text-base font-medium text-white transition active:bg-indigo-700"
          >
            前往总控后台
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            void logout().then(() => navigate('/login', { replace: true }));
          }}
          className="mt-2 inline-flex h-12 w-full items-center justify-center rounded-xl bg-zinc-900 px-4 text-base font-medium text-white transition active:bg-zinc-800"
        >
          退出并切换账号
        </button>
      </div>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { auth, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader label="正在检查登录状态…" />;
  if (!auth) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (auth.user.role !== 'owner' && auth.user.role !== 'frontdesk') {
    return <ForbiddenAccount />;
  }
  return <>{children}</>;
}

function OwnerRoute({ children }: { children: ReactNode }) {
  const { isOwner } = useAuth();
  if (!isOwner) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function MerchantRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="staff" element={<StaffListPage />} />
        <Route path="staff/new" element={<StaffEditPage />} />
        <Route path="staff/:id" element={<StaffEditPage />} />
        <Route path="zones" element={<ZonesPage />} />
        <Route path="shop" element={<ShopPage />} />
        <Route
          path="team"
          element={
            <OwnerRoute>
              <TeamPage />
            </OwnerRoute>
          }
        />
        <Route
          path="billing"
          element={
            <OwnerRoute>
              <BillingPage />
            </OwnerRoute>
          }
        />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function AdminGate() {
  const { auth, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader label="正在检查登录状态…" />;
  if (!auth) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (auth.user.role !== 'platform') return <AdminForbidden />;
  return <Outlet />;
}

function AdminLoginRoute() {
  const { auth, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader label="正在检查登录状态…" />;
  if (auth) {
    if (auth.user.role !== 'platform') return <AdminForbidden />;
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />;
  }
  return <AdminLoginPage />;
}

function AdminRoutes() {
  return (
    <Routes>
      <Route path="login" element={<AdminLoginRoute />} />
      <Route element={<AdminGate />}>
        <Route element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="tenants" element={<AdminTenantsPage />} />
          <Route path="tenants/:id" element={<AdminTenantDetailPage />} />
          <Route path="invoices" element={<AdminInvoicesPage />} />
          <Route path="account" element={<AdminAccountPage />} />
          <Route path="plans" element={<AdminPlansPage />} />
          <Route path="leads" element={<AdminLeadsPage />} />
          <Route path="audit" element={<AdminAuditPage />} />
          <Route path="system" element={<AdminSystemPage />} />
          <Route path="telegram" element={<AdminTelegramPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}

export function App({ basename = '/app', website = false }: { basename?: string; website?: boolean }) {
  if (website) return <SiteApp />;
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          {basename === '/admin' ? (
            <AdminRoutes />
          ) : basename === '/signup' ? (
            <SignupPage />
          ) : (
            <MerchantRoutes />
          )}
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
