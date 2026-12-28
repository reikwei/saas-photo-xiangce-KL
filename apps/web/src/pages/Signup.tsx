import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../lib/api';
import { formatDate } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import type { CaptchaResponse, SignupResponse, SlugCheckResponse } from '../types';
import {
  AlertCircle,
  CheckCircle2,
  EyeIcon,
  EyeOffIcon,
  RefreshIcon,
  SpinnerIcon,
} from '../components/Icons';
import { RouteStatusBadge } from '../components/AdminUI';

const FIELD_ERROR_TEXT: Record<string, Record<string, string>> = {
  shop_name: { required: '请输入店名', too_long: '店名不能超过 60 个字' },
  contact_name: { required: '请输入联系人', too_long: '联系人不能超过 40 个字' },
  whatsapp: {
    required: '请输入 WhatsApp 号码',
    invalid_whatsapp: '请输入 WhatsApp 号码（含国家区号，如 +60 12-345 6789、+86 138 0013 8000）',
  },
  email: { required: '请输入邮箱', invalid_email: '邮箱格式不正确' },
  password: {
    required: '请输入密码',
    too_short: '密码至少 8 位',
    too_long: '密码不能超过 20 位',
    weak_password: '密码需同时包含字母和数字',
  },
  captcha_code: {
    required: '请输入验证码',
    invalid: '验证码错误或已过期，请重新输入',
  },
  slug: {
    invalid_slug: '子域名需为 5–20 位小写字母/数字，可含连字符（不能开头/结尾/连续）',
    reserved_slug: '该子域名为系统保留词，请换一个',
  },
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isValidSlugFormat(slug: string): boolean {
  return slug.length >= 5 && slug.length <= 20 && SLUG_RE.test(slug);
}

function randomSlug(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const arr = new Uint32Array(6);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

interface SlugCheckState {
  state: 'idle' | 'checking' | 'available' | 'unavailable';
  reason?: string;
  checkedSlug?: string;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 text-xs text-red-600">
      {message}
    </p>
  );
}

function BrandHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[430px] items-center justify-between gap-2 px-4">
        <a href="https://photo.welotg.com/" className="flex min-w-0 items-center gap-2">
          <img
            src="/app/logo.png"
            alt="樱花相册"
            className="h-8 w-8 shrink-0 rounded-lg object-cover shadow-sm"
          />
          <span className="truncate text-sm font-bold text-zinc-900">樱花相册</span>
        </a>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href="https://photo.welotg.com/"
            className="text-xs font-medium text-zinc-600 transition hover:text-zinc-900"
          >
            官网首页
          </a>
          <a
            href="/app/login"
            className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50"
          >
            登录商家后台
          </a>
        </div>
      </div>
    </header>
  );
}

export function SignupPage() {
  const { auth, loading } = useAuth();
  const [shopName, setShopName] = useState('');
  const [contactName, setContactName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [slug, setSlug] = useState('');
  const [randomCooldown, setRandomCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);

  const [captchaId, setCaptchaId] = useState('');
  const [captchaSvg, setCaptchaSvg] = useState('');
  const [captchaCode, setCaptchaCode] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [captchaLoadError, setCaptchaLoadError] = useState<string | null>(null);
  const captchaSeq = useRef(0);
  const captchaInitialized = useRef(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [slugCheck, setSlugCheck] = useState<SlugCheckState>({ state: 'idle' });
  const slugSeq = useRef(0);

  const [result, setResult] = useState<SignupResponse | null>(null);
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    document.title = '免费注册试用 · 樱花相册';
  }, []);

  useEffect(() => {
    if (loading || !auth) return;
    if (auth.user.role === 'platform') window.location.replace('/admin/');
    else window.location.replace('/app/');
  }, [auth, loading]);

  const loadCaptcha = async () => {
    const seq = ++captchaSeq.current;
    setCaptchaLoading(true);
    setCaptchaLoadError(null);
    try {
      const res = await api.get<CaptchaResponse>('/api/signup/captcha');
      if (seq !== captchaSeq.current) return;
      setCaptchaId(res.id);
      setCaptchaSvg(res.svg);
    } catch (err) {
      if (seq !== captchaSeq.current) return;
      setCaptchaId('');
      setCaptchaSvg('');
      setCaptchaLoadError(
        err instanceof ApiError && err.code === 'rate_limited'
          ? '验证码获取过于频繁，请稍后再试'
          : '验证码加载失败，点击图片重试',
      );
    } finally {
      if (seq === captchaSeq.current) setCaptchaLoading(false);
    }
  };

  useEffect(() => {
    if (loading || auth || captchaInitialized.current) return;
    captchaInitialized.current = true;
    void loadCaptcha();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, auth]);

  useEffect(() => {
    if (randomCooldown <= 0) return;
    const id = window.setTimeout(() => setRandomCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [randomCooldown]);

  useEffect(() => {
    const raw = slug.trim().toLowerCase();
    const seq = ++slugSeq.current;
    if (!raw) {
      setSlugCheck({ state: 'idle' });
      return;
    }
    if (!isValidSlugFormat(raw)) {
      setSlugCheck({ state: 'unavailable', reason: 'invalid', checkedSlug: raw });
      return;
    }
    setSlugCheck({ state: 'checking' });
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.get<SlugCheckResponse>(
          `/api/signup/check-slug?slug=${encodeURIComponent(raw)}`,
        );
        if (seq !== slugSeq.current) return;
        if (res.available) {
          setSlugCheck({ state: 'available', checkedSlug: raw });
        } else {
          setSlugCheck({
            state: 'unavailable',
            reason: res.reason ?? 'invalid',
            checkedSlug: raw,
          });
        }
      } catch (err) {
        if (seq !== slugSeq.current) return;
        if (err instanceof ApiError && err.code === 'rate_limited') {
          setSlugCheck({ state: 'unavailable', reason: 'rate_limited', checkedSlug: raw });
        } else {
          setSlugCheck({ state: 'idle' });
        }
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [slug]);

  const enterApp = () => {
    if (result && result.route_status !== 'active') {
      try {
        sessionStorage.setItem(
          'kl_signup_route_notice',
          JSON.stringify({ slug: result.tenant.slug, route_status: result.route_status }),
        );
      } catch {
        // ignore unavailable sessionStorage
      }
    }
    window.location.assign('/app/');
  };

  useEffect(() => {
    if (!result) return;
    if (countdown <= 0) {
      enterApp();
      return;
    }
    const id = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, countdown]);

  const clearFieldError = (key: string) => {
    setFormError(null);
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const refreshCaptcha = () => {
    setCaptchaCode('');
    clearFieldError('captcha_code');
    void loadCaptcha();
  };

  const validateForm = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    const shop = shopName.trim();
    if (!shop) errs.shop_name = FIELD_ERROR_TEXT.shop_name.required;
    else if (shop.length > 60) errs.shop_name = FIELD_ERROR_TEXT.shop_name.too_long;

    const contact = contactName.trim();
    if (!contact) errs.contact_name = FIELD_ERROR_TEXT.contact_name.required;
    else if (contact.length > 40) errs.contact_name = FIELD_ERROR_TEXT.contact_name.too_long;

    const wa = whatsapp.trim();
    if (!wa) errs.whatsapp = FIELD_ERROR_TEXT.whatsapp.required;
    else {
      const digits = wa.replace(/[\s\-+().]/g, '');
      if (!/^[1-9]\d{6,14}$/.test(digits)) errs.whatsapp = FIELD_ERROR_TEXT.whatsapp.invalid_whatsapp;
    }

    const em = email.trim().toLowerCase();
    if (!em) errs.email = FIELD_ERROR_TEXT.email.required;
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) errs.email = FIELD_ERROR_TEXT.email.invalid_email;

    if (!password) errs.password = FIELD_ERROR_TEXT.password.required;
    else if (password.length < 8) errs.password = FIELD_ERROR_TEXT.password.too_short;
    else if (password.length > 20) errs.password = FIELD_ERROR_TEXT.password.too_long;
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errs.password = FIELD_ERROR_TEXT.password.weak_password;
    }

    const s = slug.trim().toLowerCase();
    if (s) {
      if (s.length < 5 || s.length > 20) {
        errs.slug = '子域名需为 5–20 位';
      } else if (!SLUG_RE.test(s)) {
        errs.slug = FIELD_ERROR_TEXT.slug.invalid_slug;
      }
    }

    const code = captchaCode.trim();
    if (!captchaId) errs.captcha_code = '验证码加载失败，请点击图片刷新';
    else if (!code) errs.captcha_code = '请输入验证码';
    else if (code.length !== 4) errs.captcha_code = '请输入 4 位验证码';

    return errs;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const errs = validateForm();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError('请检查表单中标红的字段');
      return;
    }
    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, string> = {
        shop_name: shopName.trim(),
        contact_name: contactName.trim(),
        whatsapp: whatsapp.trim(),
        email: email.trim().toLowerCase(),
        password,
        captcha_id: captchaId,
        captcha_code: captchaCode.trim(),
      };
      const s = slug.trim().toLowerCase();
      if (s) payload.slug = s;
      const res = await api.post<SignupResponse>('/api/signup', payload);
      setResult(res);
    } catch (err) {
      setCaptchaCode('');
      if (err instanceof ApiError) {
        if (err.code === 'captcha_invalid') {
          setFieldErrors({ captcha_code: '验证码错误或已过期，请重新输入' });
          setFormError(null);
        } else if (err.code === 'validation_failed' && err.fields) {
          const mapped: Record<string, string> = {};
          for (const [key, code] of Object.entries(err.fields)) {
            mapped[key] = FIELD_ERROR_TEXT[key]?.[code] ?? `校验失败（${code}）`;
          }
          setFieldErrors(mapped);
          setFormError('请检查表单中标红的字段');
        } else if (err.code === 'email_taken') {
          setFieldErrors({ email: '该邮箱已注册，请直接登录或换一个邮箱' });
          setFormError('该邮箱已注册');
        } else if (err.code === 'slug_taken') {
          setFieldErrors({ slug: '该子域名已被占用，请换一个' });
          setFormError('该子域名已被占用');
        } else if (err.code === 'rate_limited') {
          setFormError('注册请求过于频繁，请 1 小时后再试');
        } else {
          setFormError(errorMessage(err));
        }
      } else {
        setFormError(errorMessage(err));
      }
      void loadCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 shadow-sm outline-none transition placeholder:text-zinc-400 focus:border-red-500 focus:ring-2 focus:ring-red-500/20';

  if (loading || auth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf9f6] px-4">
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <SpinnerIcon className="h-4 w-4" />
          {auth ? '正在跳转…' : '正在检查登录状态…'}
        </div>
      </div>
    );
  }

  if (result) {
    const { tenant, album_url, route_status } = result;
    return (
      <div className="flex min-h-screen flex-col bg-[#faf9f6]">
        <BrandHeader />

        <main className="flex flex-1 justify-center px-4 py-6">
          <div className="w-full max-w-[430px]" data-testid="signup-success">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-zinc-900">注册成功！</h1>
                <p className="mt-1.5 text-sm text-zinc-500">
                  「{tenant.name}」已创建，14 天免费试用已开始，已自动登录店长账号。
                </p>
              </div>

              <dl className="mt-6 space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-zinc-500">店铺子域名</dt>
                  <dd className="font-mono text-xs font-medium text-zinc-800">{tenant.slug}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-zinc-500">相册地址</dt>
                  <dd className="break-all text-right">
                    <a
                      href={album_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-xs text-red-700 hover:underline"
                    >
                      {album_url}
                    </a>
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-zinc-500">试用到期</dt>
                  <dd className="text-xs text-zinc-700">{formatDate(tenant.trial_ends_at)}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-zinc-500">子域名路由</dt>
                  <dd>
                    <RouteStatusBadge status={route_status} />
                  </dd>
                </div>
              </dl>

              {route_status === 'active' ? (
                <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                  子域名已开通，相册可立即访问。
                </p>
              ) : route_status === 'pending' ? (
                <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm leading-6 text-amber-900">
                  子域名路由正在开通中，稍候生效。
                </p>
              ) : (
                <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800">
                  子域名自动开通失败，请联系平台处理。
                </p>
              )}

              <div className="mt-6 flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="signup-enter-app"
                  onClick={enterApp}
                  className="inline-flex flex-1 items-center justify-center rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700"
                >
                  进入商家后台
                </button>
                <a
                  href={album_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50"
                >
                  打开相册
                </a>
              </div>
              <p className="mt-3 text-center text-xs text-zinc-400">
                {countdown > 0 ? `${countdown} 秒后自动进入商家后台…` : '正在进入商家后台…'}
              </p>
            </div>
          </div>
        </main>

        <footer className="border-t border-zinc-200 bg-white px-4 py-6 text-center text-xs text-zinc-500">
          <p>© 2026 樱花相册 Sakura Album.</p>
          <p className="mt-1 text-[11px] text-zinc-400">让技师展示更简单，让门店经营更轻松。</p>
        </footer>
      </div>
    );
  }

  const slugPreview = slug.trim().toLowerCase() || 'your-shop';
  const slugHint = (() => {
    if (slugCheck.state === 'checking') {
      return <p className="mt-1.5 text-xs text-zinc-500">正在检查子域名可用性…</p>;
    }
    if (slugCheck.state === 'available') {
      return (
        <p data-testid="slug-status" className="mt-1.5 text-xs text-emerald-600">
          ✓ 子域名可用
        </p>
      );
    }
    if (slugCheck.state === 'unavailable') {
      const text =
        slugCheck.reason === 'reserved'
          ? '该子域名为系统保留词，请换一个'
          : slugCheck.reason === 'taken'
            ? '该子域名已被占用，请换一个'
            : slugCheck.reason === 'rate_limited'
              ? '查询太频繁，请稍后再试'
              : '格式不合法：5–20 位小写字母/数字，可含连字符（不能开头/结尾/连续）';
      return (
        <p data-testid="slug-status" className="mt-1.5 text-xs text-red-600">
          {text}
        </p>
      );
    }
    return (
      <p className="mt-1.5 text-xs text-zinc-400">
        留空将自动生成 6 位子域名；也可手动填写 5–20 位小写字母/数字。
      </p>
    );
  })();

  return (
    <div className="flex min-h-screen flex-col bg-[#faf9f6]">
      <BrandHeader />

      <main className="flex flex-1 justify-center px-4 py-6">
        <div className="w-full max-w-[430px]">
          <div className="mb-4 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">免费注册试用</h1>
            <p className="mt-1.5 text-sm text-zinc-500">3 分钟创建你的私有相册</p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div>
                <label htmlFor="signup-shop-name" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  店名 <span className="text-red-500">*</span>
                </label>
                <input
                  id="signup-shop-name"
                  type="text"
                  value={shopName}
                  onChange={(e) => {
                    setShopName(e.target.value);
                    clearFieldError('shop_name');
                  }}
                  placeholder="如：康乐养生馆"
                  maxLength={60}
                  className={inputCls}
                />
                <FieldError message={fieldErrors.shop_name} />
              </div>

              <div>
                <label htmlFor="signup-contact-name" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  联系人 <span className="text-red-500">*</span>
                </label>
                <input
                  id="signup-contact-name"
                  type="text"
                  value={contactName}
                  onChange={(e) => {
                    setContactName(e.target.value);
                    clearFieldError('contact_name');
                  }}
                  placeholder="如：陈店长"
                  maxLength={40}
                  className={inputCls}
                />
                <FieldError message={fieldErrors.contact_name} />
              </div>

              <div>
                <label htmlFor="signup-whatsapp" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  WhatsApp 号码 <span className="text-red-500">*</span>
                </label>
                <input
                  id="signup-whatsapp"
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => {
                    setWhatsapp(e.target.value);
                    clearFieldError('whatsapp');
                  }}
                  placeholder="如：+60 12-345 6789、+86 138 0013 8000"
                  className={inputCls}
                />
                <FieldError message={fieldErrors.whatsapp} />
                {!fieldErrors.whatsapp ? (
                  <p className="mt-1.5 text-xs text-zinc-400">
                    支持任意国家区号，如 +60 12-345 6789、+86 138 0013 8000
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="signup-email" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  登录邮箱 <span className="text-red-500">*</span>
                </label>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  placeholder="your@email.com"
                  className={inputCls}
                />
                <FieldError message={fieldErrors.email} />
              </div>

              <div>
                <label htmlFor="signup-password" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  登录密码 <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError('password');
                    }}
                    placeholder="8–20 位，包含字母和数字"
                    className={`${inputCls} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 transition hover:text-zinc-600"
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    {showPassword ? (
                      <EyeIcon className="h-4.5 w-4.5" />
                    ) : (
                      <EyeOffIcon className="h-4.5 w-4.5" />
                    )}
                  </button>
                </div>
                <FieldError message={fieldErrors.password} />
                {!fieldErrors.password ? (
                  <p className="mt-1.5 text-xs text-zinc-400">登录密码 8–20 位</p>
                ) : null}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="signup-slug" className="block text-sm font-medium text-zinc-700">
                    店铺子域名（可选）
                  </label>
                  <button
                    type="button"
                    data-testid="slug-random"
                    disabled={randomCooldown > 0}
                    onClick={() => {
                      if (randomCooldown > 0) return;
                      setSlug(randomSlug());
                      clearFieldError('slug');
                      setRandomCooldown(5);
                    }}
                    className="text-xs font-medium text-red-600 transition hover:underline disabled:cursor-not-allowed disabled:text-zinc-400 disabled:no-underline"
                  >
                    {randomCooldown > 0 ? `随机生成（${randomCooldown}s）` : '随机生成'}
                  </button>
                </div>
                <div className="flex items-center rounded-xl border border-zinc-300 bg-white shadow-sm transition focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-500/20">
                  <span className="pl-3.5 text-xs text-zinc-400">https://</span>
                  <input
                    id="signup-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlug(e.target.value);
                      clearFieldError('slug');
                    }}
                    placeholder="留空自动生成"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400"
                  />
                  <span className="pr-3.5 text-xs text-zinc-400">.welotg.com</span>
                </div>
                {fieldErrors.slug ? <FieldError message={fieldErrors.slug} /> : slugHint}
                <p className="mt-1.5 break-all text-xs text-zinc-400">
                  相册预览：<span className="font-mono">https://{slugPreview}.welotg.com</span>
                </p>
              </div>

              <div>
                <label htmlFor="signup-captcha" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  验证码 <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="signup-captcha"
                    data-testid="signup-captcha-input"
                    type="text"
                    inputMode="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={4}
                    value={captchaCode}
                    onChange={(e) => {
                      setCaptchaCode(e.target.value.replace(/\s/g, '').toUpperCase());
                      clearFieldError('captcha_code');
                    }}
                    placeholder="请输入验证码"
                    className={`${inputCls} min-w-0 flex-1`}
                  />
                  <button
                    type="button"
                    data-testid="signup-captcha-refresh"
                    onClick={refreshCaptcha}
                    aria-label="刷新验证码"
                    title="点击刷新验证码"
                    className="relative h-[42px] w-[120px] shrink-0 overflow-hidden rounded-xl border border-zinc-300 bg-white shadow-sm transition hover:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                  >
                    {captchaSvg ? (
                      <img
                        data-testid="signup-captcha-img"
                        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(captchaSvg)}`}
                        alt="验证码"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-xs text-zinc-400">
                        {captchaLoading ? '加载中…' : '点击重试'}
                      </span>
                    )}
                    {captchaLoading && captchaSvg ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs text-zinc-500">
                        刷新中…
                      </span>
                    ) : null}
                    <span className="pointer-events-none absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white/90 text-zinc-500 shadow-sm">
                      <RefreshIcon className="h-3 w-3" />
                    </span>
                  </button>
                </div>
                <FieldError message={fieldErrors.captcha_code} />
                {!fieldErrors.captcha_code ? (
                  captchaLoadError ? (
                    <p className="mt-1.5 text-xs text-red-600">{captchaLoadError}</p>
                  ) : (
                    <p className="mt-1.5 text-xs text-zinc-400">点击图片可刷新，不区分大小写</p>
                  )
                ) : null}
              </div>

              <button
                type="submit"
                data-testid="signup-submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
              >
                {submitting ? <SpinnerIcon className="h-4 w-4" /> : null}
                {submitting ? '正在开通店铺…' : '免费注册，开始 14 天试用'}
              </button>
              <p className="text-center text-xs leading-5 text-zinc-400">
                注册即表示同意平台服务条款；试用 14 天，无需信用卡。
              </p>
            </form>
          </div>
        </div>
      </main>

      <footer className="border-t border-zinc-200 bg-white px-4 py-6 text-center text-xs text-zinc-500">
        <p>© 2026 樱花相册 Sakura Album.</p>
        <p className="mt-1 text-[11px] text-zinc-400">让技师展示更简单，让门店经营更轻松。</p>
      </footer>
    </div>
  );
}
