import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../lib/api';
import { copyText } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type {
  AppDomainBindResponse,
  AppDomainRemoveResponse,
  AppDomainResponse,
} from '../types';
import { CheckIcon, CopyIcon, GlobeIcon, RefreshIcon, TrashIcon } from './Icons';
import { MobileCard, mBtnPrimary, mBtnSecondary, mInput } from './MobileUI';
import { Spinner } from './UI';

const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function domainErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'plan_not_allowed':
        return '当前套餐不支持自定义域名，请升级旗舰版';
      case 'domain_taken':
        return '该域名已被其他商家绑定，请更换域名';
      case 'rate_limited':
        return '操作太频繁，请 1 小时后再试';
      case 'forbidden':
        return '仅店长可管理自定义域名';
      case 'tenant_suspended':
        return '店铺已停用或到期，当前为只读模式';
      case 'invalid_request':
        return '域名格式不正确，请检查后重试';
    }
  }
  return errorMessage(err);
}

function statusMeta(status: string | null): { label: string; cls: string } {
  switch (status) {
    case 'active':
      return { label: '已生效', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' };
    case 'pending':
      return { label: '待解析', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20' };
    case 'manual_required':
      return { label: '需人工处理', cls: 'bg-red-50 text-red-700 ring-red-600/20' };
    default:
      return { label: status || '未知', cls: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20' };
  }
}

export function CustomDomainCard() {
  const { auth, isOwner, readOnly } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<AppDomainResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'bind' | 'refresh' | 'remove' | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AppDomainResponse>('/api/app/domain');
      setData(res);
    } catch (err) {
      setError(domainErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const canWrite = isOwner && !readOnly;
  const allowed = data?.allowed ?? false;
  const currentDomain = data?.custom_domain ?? null;
  const status = data?.custom_hostname_status ?? null;
  const cnameTarget = data?.cname_target || 'p.welotg.com';
  const meta = statusMeta(status);

  const handleCopyTarget = async () => {
    const ok = await copyText(cnameTarget);
    if (ok) {
      setCopied(true);
      toast.success('已复制 CNAME 目标');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast.error('复制失败，请手动选择文本复制');
    }
  };

  const handleBind = async (e: FormEvent) => {
    e.preventDefault();
    if (!data || busy || !canWrite) return;
    const domain = domainInput.trim().toLowerCase();
    setFormError(null);
    if (!domain) {
      setFormError('请输入域名，例如 album.yourshop.com');
      return;
    }
    if (!DOMAIN_RE.test(domain)) {
      setFormError('域名格式不正确，请输入完整域名，例如 album.yourshop.com');
      return;
    }
    if (domain === 'welotg.com' || domain.endsWith('.welotg.com')) {
      setFormError('不能使用 welotg.com 的域名，请填写你自己的域名');
      return;
    }
    setBusy('bind');
    try {
      const res = await api.post<AppDomainBindResponse>('/api/app/domain', {
        custom_domain: domain,
      });
      if (res.ok) {
        toast.success('自定义域名已绑定，请按指引添加 CNAME 记录');
        setDomainInput('');
      } else {
        toast.info('域名已保存，等待平台完成配置');
      }
      await load(true);
    } catch (err) {
      const msg = domainErrorMessage(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  };

  const handleRefresh = async () => {
    if (busy) return;
    setBusy('refresh');
    setFormError(null);
    try {
      const res = await api.get<AppDomainResponse>('/api/app/domain');
      setData(res);
      toast.success(`域名状态：${statusMeta(res.custom_hostname_status).label}`);
    } catch (err) {
      toast.error(domainErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleRemove = async () => {
    if (busy || !canWrite) return;
    const ok = await confirm({
      title: '移除自定义域名？',
      message:
        '移除后客人将无法通过该域名打开相册，{slug}.welotg.com 子域名访问不受影响。',
      confirmText: '确认移除',
      danger: true,
    });
    if (!ok) return;
    setBusy('remove');
    setFormError(null);
    try {
      await api.delete<AppDomainRemoveResponse>('/api/app/domain');
      setDomainInput('');
      toast.success('已移除自定义域名');
      await load(true);
    } catch (err) {
      const msg = domainErrorMessage(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  };

  if (auth?.tenant?.plan !== 'premium') return null;

  if (loading && !data) {
    return (
      <MobileCard className="p-4" data-testid="shop-domain-card">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <GlobeIcon className="h-4.5 w-4.5" />
          </span>
          <h2 className="text-[15px] font-semibold text-zinc-900">自定义域名</h2>
        </div>
        <div className="mt-3 flex items-center gap-2 text-sm text-zinc-500">
          <Spinner className="h-4 w-4" />
          正在加载自定义域名配置…
        </div>
      </MobileCard>
    );
  }

  if (error && !data) {
    return (
      <MobileCard className="p-4" data-testid="shop-domain-card">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <GlobeIcon className="h-4.5 w-4.5" />
          </span>
          <h2 className="text-[15px] font-semibold text-zinc-900">自定义域名</h2>
        </div>
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
          {error}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className={`${mBtnSecondary} mt-3`}
        >
          <RefreshIcon className="h-4 w-4" />
          重试
        </button>
      </MobileCard>
    );
  }

  if (!data) return null;

  if (!allowed) {
    return (
      <MobileCard className="p-4" data-testid="shop-domain-card">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
            <GlobeIcon className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-zinc-900">自定义域名</h2>
          </div>
          <span
            data-testid="shop-domain-locked"
            className="inline-flex shrink-0 items-center rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20"
          >
            旗舰版可用
          </span>
        </div>
        <p className="mt-3 text-xs leading-5 text-zinc-500">
          升级旗舰版可绑定自己的域名，例如 album.yourshop.com，客人打开域名即可直达你的相册。
        </p>
      </MobileCard>
    );
  }

  return (
    <MobileCard className="p-4" data-testid="shop-domain-card">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
          <GlobeIcon className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-zinc-900">自定义域名</h2>
        </div>
        <span
          data-testid="shop-domain-status"
          className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${
            currentDomain ? meta.cls : 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'
          }`}
        >
          {currentDomain ? `${meta.label}（${status ?? 'pending'}）` : '未绑定'}
        </span>
      </div>

      {!isOwner ? (
        <div className="mt-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs leading-5 text-zinc-600">
          当前账号为前台只读：可查看自定义域名状态，仅店长可绑定、刷新或移除。
        </div>
      ) : readOnly ? (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-5 text-red-700">
          只读模式：店铺已停用或到期，无法修改自定义域名。
        </div>
      ) : null}

      {currentDomain ? (
        <div className="mt-3 space-y-3">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 px-3.5 py-3">
            <p className="text-[11px] font-medium text-zinc-500">当前域名</p>
            <p className="mt-1 break-all font-mono text-[13px] leading-5 text-zinc-900">
              {currentDomain}
            </p>
            {data.ssl_status ? (
              <p className="mt-1 text-[11px] text-zinc-500">
                SSL 状态：<span className="font-mono">{data.ssl_status}</span>
              </p>
            ) : null}
          </div>

          <div
            data-testid="shop-domain-cname"
            className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-3 text-xs leading-5 text-sky-900"
          >
            <p className="font-medium">请在域名服务商处添加 CNAME 记录</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="break-all rounded-lg bg-white px-2 py-1 font-mono text-[12px] text-zinc-800">
                {currentDomain}
              </span>
              <span className="text-sky-700">→</span>
              <span className="rounded-lg bg-white px-2 py-1 font-mono text-[12px] text-zinc-800">
                {cnameTarget}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyTarget()}
                data-testid="shop-domain-copy-target"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 text-[11px] font-medium text-sky-700 transition active:bg-sky-100"
              >
                {copied ? (
                  <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <CopyIcon className="h-3.5 w-3.5" />
                )}
                {copied ? '已复制' : '复制目标'}
              </button>
            </div>
            <p className="mt-2 text-sky-800">
              证书签发后自动生效（状态 pending → active），通常几分钟到几小时；可稍后点击「刷新状态」查看进度。
            </p>
          </div>

          {status === 'manual_required' ? (
            <div
              data-testid="shop-domain-guidance"
              className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-900"
            >
              <p className="font-medium">域名已保存，等待平台完成配置</p>
              <p className="mt-0.5">
                {data.guidance ||
                  '平台将手动协助完成配置，请稍后点击「刷新状态」查看进度或联系客服。'}
              </p>
            </div>
          ) : null}

          {canWrite ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="shop-domain-refresh"
                onClick={() => void handleRefresh()}
                disabled={busy !== null}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white text-sm font-medium text-zinc-700 transition active:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === 'refresh' ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <RefreshIcon className="h-4 w-4" />
                )}
                刷新状态
              </button>
              <button
                type="button"
                data-testid="shop-domain-remove"
                onClick={() => void handleRemove()}
                disabled={busy !== null}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white text-sm font-medium text-red-600 transition active:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === 'remove' ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <TrashIcon className="h-4 w-4" />
                )}
                移除
              </button>
            </div>
          ) : null}
        </div>
      ) : canWrite ? (
        <form onSubmit={handleBind} noValidate className="mt-3 space-y-2.5">
          <label htmlFor="shop-custom-domain" className="block text-sm font-medium text-zinc-700">
            绑定自己的域名
          </label>
          <input
            id="shop-custom-domain"
            data-testid="shop-custom-domain"
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={253}
            value={domainInput}
            onChange={(e) => {
              setDomainInput(e.target.value);
              setFormError(null);
            }}
            disabled={busy !== null}
            placeholder="album.yourshop.com"
            className={`${mInput} ${formError ? 'border-red-400' : ''}`}
          />
          <button
            type="submit"
            data-testid="shop-domain-bind"
            disabled={busy !== null}
            className={mBtnPrimary}
          >
            {busy === 'bind' ? <Spinner className="h-4 w-4" /> : null}
            {busy === 'bind' ? '绑定中…' : '绑定'}
          </button>
          <p className="text-xs leading-5 text-zinc-400">
            绑定后需在域名服务商处添加 CNAME 记录指向 {cnameTarget}，证书签发后自动生效。
          </p>
        </form>
      ) : (
        <p className="mt-3 text-xs leading-5 text-zinc-500">尚未绑定自定义域名。</p>
      )}

      {formError ? (
        <p data-testid="shop-domain-error" className="mt-2 text-xs text-red-600">
          {formError}
        </p>
      ) : null}
    </MobileCard>
  );
}
