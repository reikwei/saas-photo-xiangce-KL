import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError, errorMessage } from '../lib/api';
import { AlertCircle, EyeIcon, EyeOffIcon, SpinnerIcon } from '../components/Icons';
import { FullScreenLoader, inputClass } from '../components/UI';

function loginErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'invalid_credentials') return '邮箱或密码错误，请重新输入';
    if (err.code === 'rate_limited') return '尝试次数过多，请 1 分钟后再试';
    if (err.code === 'account_disabled') return '账号已被停用，请联系店长';
    if (err.code === 'invalid_request') return '请输入有效的邮箱和密码';
  }
  return errorMessage(err);
}

export function LoginPage() {
  const { auth, loading, login, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <FullScreenLoader label="正在检查登录状态…" />;

  const roleAllowed = auth && (auth.user.role === 'owner' || auth.user.role === 'frontdesk');
  if (roleAllowed) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />;
  }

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
      await login(trimmedEmail, password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (err) {
      setError(loginErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (auth && !roleAllowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-base font-semibold text-zinc-900">该账号无法进入商家后台</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-500">
            当前登录账号（{auth.user.email}）的角色为
            {auth.user.role === 'staff' ? '技师' : '平台管理员'}，商家后台仅支持店长与前台账号。
          </p>
          {auth.user.role === 'platform' ? (
            <button
              type="button"
              onClick={() => window.location.assign('/admin')}
              className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              前往总控后台
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-2 w-full rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            退出并切换账号
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen bg-zinc-50 lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-zinc-900 p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-teal-500/15 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-base font-bold shadow-lg shadow-emerald-900/40">
            相
          </div>
          <div>
            <p className="text-base font-semibold">相册后台</p>
            <p className="text-xs text-zinc-400">吉隆坡商家技师相册管理</p>
          </div>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-3xl font-bold leading-snug tracking-tight">
            今日在岗、上钟状态，
            <br />
            一部手机就能管好。
          </h1>
          <p className="mt-4 text-sm leading-6 text-zinc-400">
            技师状态一键切换、照片视频上传、分区与店铺信息维护，顾客扫码即可看到最新在岗相册。
          </p>
          <ul className="mt-8 space-y-3 text-sm text-zinc-300">
            {['快捷切换空闲 / 上钟 / 等待 / 休息', '上钟自动计时，支持加钟与提前下钟', '技师照片与视频按套餐配额管理'].map(
              (item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                    ✓
                  </span>
                  {item}
                </li>
              ),
            )}
          </ul>
        </div>
        <p className="relative text-xs text-zinc-500">© 2026 相册SaaS · Kuala Lumpur</p>
      </div>

      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-base font-bold text-white shadow-lg shadow-emerald-600/20">
              相
            </div>
            <div>
              <p className="text-base font-semibold text-zinc-900">相册后台</p>
              <p className="text-xs text-zinc-500">吉隆坡商家技师相册管理</p>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-zinc-900">登录商家后台</h2>
          <p className="mt-1.5 text-sm text-zinc-500">使用店长或前台账号登录</p>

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
              <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-zinc-700">
                邮箱
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-sm font-medium text-zinc-700"
              >
                密码
              </label>
              <div className="relative">
                <input
                  id="login-password"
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
                  {showPassword ? <EyeOffIcon className="h-4.5 w-4.5" /> : <EyeIcon className="h-4.5 w-4.5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? <SpinnerIcon className="h-4 w-4" /> : null}
              {submitting ? '登录中…' : '登录'}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-zinc-500">
            还没有账号？{' '}
            <a href="/signup" className="font-medium text-emerald-600 hover:underline">
              免费注册试用（14 天）
            </a>
          </p>

          {import.meta.env.DEV ? (
            <div className="mt-6 rounded-xl border border-dashed border-zinc-300 bg-white px-3.5 py-3 text-xs leading-5 text-zinc-500">
              <p className="font-medium text-zinc-700">本地演示账号</p>
              <p className="mt-0.5 font-mono">owner@demo.kl / Demo@12345</p>
            </div>
          ) : null}

          <p className="mt-8 text-center text-xs text-zinc-400">
            忘记密码请联系店长在「团队账号」中重置
          </p>
        </div>
      </div>
    </div>
  );
}
