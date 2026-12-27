import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ApiError, errorMessage } from '../../lib/api';
import { ROLE_LABEL } from '../../lib/format';
import { AlertCircle, EyeIcon, EyeOffIcon, SpinnerIcon } from '../../components/Icons';
import { FullScreenLoader, inputClass } from '../../components/UI';

function adminLoginErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'invalid_credentials') return '邮箱或密码错误，请重新输入';
    if (err.code === 'rate_limited') return '尝试次数过多，请 1 分钟后再试';
    if (err.code === 'account_disabled') return '账号已被停用，请联系平台负责人';
    if (err.code === 'invalid_request') return '请输入有效的邮箱和密码';
    if (err.code === 'role_mismatch') return '该账号不是平台管理员，请使用平台管理员账号登录';
  }
  return errorMessage(err);
}

export function AdminLoginPage() {
  const { loading, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <FullScreenLoader label="正在检查登录状态…" />;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('请输入邮箱和密码');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await login(trimmedEmail, password, { role: 'platform' });
    } catch (err) {
      setError(adminLoginErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-zinc-50 lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-zinc-900 p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-indigo-500/25 blur-3xl" />
        <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-600 text-base font-bold shadow-lg shadow-indigo-900/40">
            控
          </div>
          <div>
            <p className="text-base font-semibold">总控后台</p>
            <p className="text-xs text-zinc-400">KL Album 平台管理中心</p>
          </div>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            管理每一家入驻店铺
            <br />
            与平台的每一次变更
          </h1>
          <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
            <li>· 租户列表、套餐与到期时间管理</li>
            <li>· 停用 / 恢复、延长试用、一键代登录</li>
            <li>· 套餐配置、官网线索与审计日志</li>
            <li>· Telegram 机器人通知与订阅管理</li>
          </ul>
        </div>
        <p className="relative text-xs text-zinc-500">仅限平台管理员账号登录</p>
      </div>

      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-600 text-base font-bold text-white shadow-lg shadow-indigo-600/20">
              控
            </div>
            <div>
              <p className="text-base font-semibold text-zinc-900">总控后台</p>
              <p className="text-xs text-zinc-500">KL Album 平台管理中心</p>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-zinc-900">登录总控后台</h2>
          <p className="mt-1.5 text-sm text-zinc-500">使用平台管理员账号登录</p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium text-zinc-700">
                管理员邮箱
              </label>
              <input
                id="admin-email"
                name="email"
                type="email"
                autoComplete="username"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@klalbum.my"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-sm font-medium text-zinc-700"
              >
                密码
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  className={`${inputClass} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 transition hover:text-zinc-600"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? (
                    <EyeOffIcon className="h-4.5 w-4.5" />
                  ) : (
                    <EyeIcon className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? <SpinnerIcon className="h-4 w-4" /> : null}
              {submitting ? '登录中…' : '登录总控后台'}
            </button>
          </form>

          {import.meta.env.DEV ? (
            <div className="mt-6 rounded-xl border border-dashed border-zinc-300 bg-white px-3.5 py-3 text-xs leading-5 text-zinc-500">
              <p className="font-medium text-zinc-700">本地演示账号</p>
              <p className="mt-0.5 font-mono">admin@klalbum.my / Admin@12345</p>
            </div>
          ) : null}

          <div className="mt-8 flex items-center justify-center gap-4 text-xs text-zinc-400">
            <a href="/app/login" className="hover:text-zinc-600 hover:underline">
              商家后台登录
            </a>
            <span>·</span>
            <a href="/signup" className="hover:text-zinc-600 hover:underline">
              免费注册试用
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminForbidden() {
  const { auth, logout } = useAuth();
  const role = auth?.user.role;
  const isMerchant = role === 'owner' || role === 'frontdesk';
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="text-base font-semibold text-zinc-900">该账号无法进入总控后台</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-500">
          当前登录账号（{auth?.user.email}）的角色为
          {role ? ROLE_LABEL[role] : '未知'}，总控后台仅支持平台管理员账号。
        </p>
        <div className="mt-4 space-y-2">
          {isMerchant ? (
            <a
              href="/app/"
              className="block w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700"
            >
              前往商家后台
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            退出并切换账号
          </button>
        </div>
      </div>
    </div>
  );
}
