import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PublicTgallGateResponse, PublicTgallResponse, PublicTgallShop } from '../types';

const PAGE_TITLE = '今日在岗 · 樱花相册';
const ALL_AREAS = '全部';
const VIDEO_URL_RE = /\.(mp4|webm|mov)(\?|#|$)/i;

type Phase = 'loading' | 'gate' | 'list' | 'disabled' | 'error';

interface UnlockResponse {
  ok?: boolean;
  error?: string;
  locked?: boolean;
  retry_after?: number;
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
): Promise<{ status: number; data: T | null }> {
  const res = await fetch(path, { credentials: 'same-origin', ...init });
  let data: T | null = null;
  try {
    data = (await res.json()) as T;
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function ShopThumb({ url, name }: { url: string; name: string }) {
  if (VIDEO_URL_RE.test(url)) {
    return (
      <video
        src={`${url}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        className="h-full w-full object-cover"
      />
    );
  }
  return (
    <img
      src={url}
      alt={name}
      loading="lazy"
      decoding="async"
      className="h-full w-full object-cover"
    />
  );
}

function ShopCard({ shop }: { shop: PublicTgallShop }) {
  const initial = shop.name.trim().charAt(0) || '店';
  return (
    <article
      data-testid="tgall-shop-card"
      className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-zinc-900">{shop.name}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {shop.area ? (
              <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200">
                {shop.area}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
              <span
                className={`h-1.5 w-1.5 rounded-full ${shop.on_duty > 0 ? 'bg-emerald-500' : 'bg-zinc-300'}`}
              />
              在岗 {shop.on_duty} 人
            </span>
          </div>
        </div>
        <a
          href={shop.album_url}
          target="_blank"
          rel="noreferrer"
          data-testid="tgall-shop-album-link"
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white shadow-sm shadow-red-600/20 transition hover:bg-red-700 active:scale-[0.98]"
        >
          查看相册
        </a>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5 px-4 pb-4">
        {shop.thumbnails.length > 0
          ? shop.thumbnails.slice(0, 3).map((url, index) => (
              <div
                key={`${url}-${index}`}
                className="aspect-square overflow-hidden rounded-xl bg-zinc-100"
              >
                <ShopThumb url={url} name={shop.name} />
              </div>
            ))
          : [0, 1, 2].map((index) => (
              <div
                key={index}
                className="flex aspect-square items-center justify-center rounded-xl bg-gradient-to-br from-red-50 to-rose-100 text-2xl font-black text-red-300"
                aria-hidden="true"
              >
                {initial}
              </div>
            ))}
      </div>
    </article>
  );
}

export function TgallPage() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [shops, setShops] = useState<PublicTgallShop[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [activeArea, setActiveArea] = useState(ALL_AREAS);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockLeft, setLockLeft] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    document.title = PAGE_TITLE;
  }, []);

  const loadShops = useCallback(async () => {
    setLoadError(null);
    try {
      const { status, data } = await fetchJson<PublicTgallResponse & { error?: string }>(
        '/api/public/tgall',
      );
      if (status === 200 && data && Array.isArray(data.shops)) {
        setShops(data.shops);
        setAreas(Array.isArray(data.areas) ? data.areas : []);
        setActiveArea(ALL_AREAS);
        setPhase('list');
        return;
      }
      if (status === 401) {
        setPhase('gate');
        return;
      }
      if (status === 403 && data?.error === 'disabled') {
        setPhase('disabled');
        return;
      }
      setLoadError('加载失败，请稍后重试');
      setPhase('error');
    } catch {
      setLoadError('网络异常，请检查网络后重试');
      setPhase('error');
    }
  }, []);

  const loadGate = useCallback(async () => {
    setPhase('loading');
    setLoadError(null);
    try {
      const { status, data } = await fetchJson<PublicTgallGateResponse>('/api/public/tgall/gate');
      if (status !== 200 || !data) {
        setLoadError('加载失败，请稍后重试');
        setPhase('error');
        return;
      }
      if (data.locked) {
        setLockLeft(Math.max(0, Number(data.lock_seconds) || 0));
        setPhase('gate');
        return;
      }
      await loadShops();
    } catch {
      setLoadError('网络异常，请检查网络后重试');
      setPhase('error');
    }
  }, [loadShops]);

  useEffect(() => {
    void loadGate();
  }, [loadGate]);

  useEffect(() => {
    if (lockLeft <= 0) return;
    const timer = window.setInterval(() => {
      setLockLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockLeft > 0]);

  const submitPassword = useCallback(
    async (value: string) => {
      if (submitting || lockLeft > 0) return;
      if (!/^\d{4}$/.test(value)) {
        setErrorMsg('请输入 4 位数字密码');
        return;
      }
      setSubmitting(true);
      setErrorMsg(null);
      try {
        const { status, data } = await fetchJson<UnlockResponse>('/api/public/tgall/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: value }),
        });
        if (status === 200 && data?.ok) {
          setPassword('');
          await loadShops();
          return;
        }
        if (data?.locked) {
          const retry = Number(data.retry_after ?? 0);
          setLockLeft(retry > 0 ? retry : 600);
          setErrorMsg('密码错误次数过多，请稍后再试');
          setPassword('');
          return;
        }
        setErrorMsg(data?.error || '密码错误');
        setPassword('');
      } catch {
        setErrorMsg('网络异常，请稍后重试');
        setPassword('');
      } finally {
        setSubmitting(false);
      }
    },
    [loadShops, lockLeft, submitting],
  );

  const pressDigit = useCallback(
    (digit: string) => {
      if (submitting || lockLeft > 0) return;
      setErrorMsg(null);
      if (password.length >= 4) return;
      const next = password + digit;
      setPassword(next);
      if (next.length === 4) void submitPassword(next);
    },
    [lockLeft, password, submitPassword, submitting],
  );

  const pressBackspace = useCallback(() => {
    if (submitting || lockLeft > 0) return;
    setErrorMsg(null);
    setPassword((prev) => prev.slice(0, -1));
  }, [lockLeft, submitting]);

  useEffect(() => {
    if (phase !== 'gate') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^\d$/.test(event.key)) {
        event.preventDefault();
        pressDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        pressBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, pressBackspace, pressDigit]);

  const filteredShops = useMemo(
    () =>
      activeArea === ALL_AREAS
        ? shops
        : shops.filter((shop) => (shop.area ?? '') === activeArea),
    [activeArea, shops],
  );

  if (phase === 'loading') {
    return (
      <section className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 py-16 text-center">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-red-200 border-t-red-600" />
        <p className="text-sm text-zinc-500">加载中…</p>
      </section>
    );
  }

  if (phase === 'error') {
    return (
      <section className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 py-16 text-center">
        <p className="text-base font-semibold text-zinc-900">{loadError || '加载失败'}</p>
        <button
          type="button"
          onClick={() => void loadGate()}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700"
        >
          重新加载
        </button>
      </section>
    );
  }

  if (phase === 'disabled') {
    return (
      <section className="flex min-h-[60vh] flex-col items-center justify-center gap-2 px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-zinc-900">聚合页已关闭</h1>
        <p className="text-sm text-zinc-500">平台暂时关闭了聚合相册，请稍后再试。</p>
      </section>
    );
  }

  if (phase === 'gate') {
    const locked = lockLeft > 0;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    return (
      <section className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-red-50 via-white to-white px-4 py-8 sm:py-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="flex flex-col items-center text-center">
            <img
              src="/app/logo.png"
              alt="樱花相册"
              className="h-14 w-14 rounded-2xl object-cover shadow-sm"
            />
            <h1 className="mt-4 text-xl font-bold tracking-tight text-zinc-900">
              樱花相册 · 今日在岗
            </h1>
            <p className="mt-1.5 text-sm text-zinc-500">请输入访问密码</p>
          </div>

          <div className="mt-7 flex items-center justify-center gap-3" data-testid="tgall-password-boxes">
            {[0, 1, 2, 3].map((index) => (
              <span
                key={index}
                className={`flex h-14 w-12 items-center justify-center rounded-xl border bg-white text-2xl font-bold text-zinc-900 shadow-sm transition ${
                  password.length === index
                    ? 'border-red-500 ring-2 ring-red-500/20'
                    : 'border-zinc-200'
                }`}
              >
                {password.length > index ? '●' : ''}
              </span>
            ))}
          </div>

          <div className="mt-3 min-h-6 text-center text-sm font-medium text-red-600" role="alert">
            {locked ? (
              <span data-testid="tgall-lock-countdown">
                密码错误次数过多，请 {formatCountdown(lockLeft)} 后再试
              </span>
            ) : errorMsg ? (
              <span data-testid="tgall-gate-error">{errorMsg}</span>
            ) : null}
          </div>

          <div
            className={`mt-4 grid grid-cols-3 gap-2.5 transition ${locked ? 'pointer-events-none opacity-40' : ''}`}
          >
            {keys.map((key) => (
              <button
                key={key}
                type="button"
                data-testid={`tgall-key-${key}`}
                disabled={locked || submitting}
                onClick={() => pressDigit(key)}
                className="h-14 rounded-2xl border border-zinc-200 bg-white text-xl font-semibold text-zinc-900 shadow-sm transition active:scale-[0.97] active:bg-red-50 disabled:opacity-50"
              >
                {key}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                if (locked || submitting) return;
                setErrorMsg(null);
                setPassword('');
              }}
              disabled={locked || submitting}
              className="h-14 rounded-2xl border border-zinc-200 bg-zinc-50 text-sm font-medium text-zinc-500 transition active:scale-[0.97] active:bg-zinc-100 disabled:opacity-50"
            >
              清空
            </button>
            <button
              type="button"
              data-testid="tgall-key-0"
              disabled={locked || submitting}
              onClick={() => pressDigit('0')}
              className="h-14 rounded-2xl border border-zinc-200 bg-white text-xl font-semibold text-zinc-900 shadow-sm transition active:scale-[0.97] active:bg-red-50 disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              data-testid="tgall-key-backspace"
              disabled={locked || submitting}
              onClick={pressBackspace}
              className="h-14 rounded-2xl border border-zinc-200 bg-zinc-50 text-sm font-medium text-zinc-500 transition active:scale-[0.97] active:bg-zinc-100 disabled:opacity-50"
            >
              删除
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-red-50 via-white to-white px-4 py-5 sm:py-8">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-end justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight text-zinc-900">今日在岗</h1>
          <span className="text-xs text-zinc-500">共 {shops.length} 家店铺</span>
        </div>

        {areas.length > 0 ? (
          <div
            className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="tablist"
            aria-label="区域筛选"
          >
            {[ALL_AREAS, ...areas].map((area) => {
              const active = activeArea === area;
              return (
                <button
                  key={area}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`tgall-area-${area}`}
                  onClick={() => setActiveArea(area)}
                  className={`inline-flex h-9 shrink-0 items-center rounded-full px-4 text-sm font-medium transition ${
                    active
                      ? 'bg-red-600 text-white shadow-sm shadow-red-600/20'
                      : 'border border-zinc-200 bg-white text-zinc-600 active:bg-zinc-50'
                  }`}
                >
                  {area}
                </button>
              );
            })}
          </div>
        ) : null}

        {filteredShops.length === 0 ? (
          <div
            data-testid="tgall-empty"
            className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-white/70 px-4 py-14 text-center"
          >
            <p className="text-base font-semibold text-zinc-900">暂无店铺</p>
            <p className="mt-1 text-sm text-zinc-500">该区域暂时没有加入聚合曝光的店铺</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredShops.map((shop) => (
              <ShopCard key={shop.slug} shop={shop} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
