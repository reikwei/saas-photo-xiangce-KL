import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../../lib/api';
import {
  AUDIT_ACTION_LABEL,
  CYCLE_LABEL,
  INVOICE_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  ROLE_LABEL,
  TENANT_STATUS_LABEL,
  daysUntil,
  formatDate,
  formatDateTime,
  formatMoney,
  fromDateTimeInput,
  toDateTimeInput,
} from '../../lib/format';
import { useConfirm } from '../../context/ConfirmContext';
import { useToast } from '../../context/ToastContext';
import type {
  AdminDomainBindResponse,
  AdminDomainRemoveResponse,
  AdminDomainStatusResponse,
  AdminPlanListResponse,
  AdminTenantDetailResponse,
  ImpersonateResponse,
  Plan,
  ProvisionRouteResponse,
  TenantStatus,
} from '../../types';
import {
  ArrowLeftIcon,
  CheckCircle2,
  ClockIcon,
  GlobeIcon,
  ImageIcon,
  RefreshIcon,
  ShieldIcon,
  UsersIcon,
  ZonesIcon,
} from '../../components/Icons';
import {
  AuditDetail,
  RouteStatusBadge,
  TenantStatusBadge,
} from '../../components/AdminUI';
import { InvoiceActions } from '../../components/InvoiceActions';
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  Card,
  ErrorBlock,
  inputClass,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../../components/UI';

interface EditForm {
  name: string;
  plan: string;
  status: TenantStatus;
  trial_ends_at: string;
  period_ends_at: string;
}

const STATUS_OPTIONS: TenantStatus[] = ['trial', 'active', 'suspended', 'cancelled'];

const invoiceStatusBadge: Record<string, string> = {
  unpaid: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  void: 'bg-zinc-100 text-zinc-500 ring-zinc-500/20',
};

function domainStatusMeta(status: string | null | undefined): { label: string; cls: string } {
  switch (status) {
    case 'active':
      return { label: '已生效', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' };
    case 'pending':
      return { label: '待验证', cls: 'bg-amber-50 text-amber-800 ring-amber-600/25' };
    case 'manual_required':
      return { label: '需手动配置', cls: 'bg-red-50 text-red-700 ring-red-600/20' };
    default:
      return { label: status || '未绑定', cls: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20' };
  }
}

function issueMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'invalid_request' && err.issues && err.issues.length > 0) {
      return err.issues
        .map((i) => `${i.path ?? '字段'}: ${i.message ?? 'invalid'}`)
        .join('；');
    }
  }
  return errorMessage(err);
}

export function AdminTenantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const confirm = useConfirm();

  const [data, setData] = useState<AdminTenantDetailResponse | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [form, setForm] = useState<EditForm>({
    name: '',
    plan: '',
    status: 'trial',
    trial_ends_at: '',
    period_ends_at: '',
  });
  const [initialForm, setInitialForm] = useState<EditForm | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState<string | null>(null);
  const [domainGuidance, setDomainGuidance] = useState<string | null>(null);
  const [domainStatus, setDomainStatus] = useState<AdminDomainStatusResponse | null>(null);
  const [extendDays, setExtendDays] = useState('10');

  const load = useCallback(
    async (silent = false) => {
      if (!id) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await api.get<AdminTenantDetailResponse>(`/api/admin/tenants/${id}`);
        setData(res);
        const nextForm: EditForm = {
          name: res.tenant.name,
          plan: res.tenant.plan,
          status: res.tenant.status,
          trial_ends_at: toDateTimeInput(res.tenant.trial_ends_at),
          period_ends_at: toDateTimeInput(res.tenant.period_ends_at),
        };
        setForm(nextForm);
        setInitialForm(nextForm);
        setDomainInput(res.tenant.custom_domain ?? '');
        setEditError(null);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get<AdminPlanListResponse>('/api/admin/plans');
        if (!cancelled) setPlans(res.items);
      } catch {
        // plan select falls back to current plan id
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!data || !initialForm || busy) return;
    const payload: Record<string, unknown> = {};
    const name = form.name.trim();
    if (!name) {
      setEditError('店名不能为空');
      return;
    }
    if (name !== initialForm.name) payload.name = name;
    if (form.plan !== initialForm.plan) payload.plan = form.plan;
    if (form.status !== initialForm.status) payload.status = form.status;
    if (form.trial_ends_at !== initialForm.trial_ends_at) {
      payload.trial_ends_at = fromDateTimeInput(form.trial_ends_at);
    }
    if (form.period_ends_at !== initialForm.period_ends_at) {
      payload.period_ends_at = fromDateTimeInput(form.period_ends_at);
    }
    if (Object.keys(payload).length === 0) {
      toast.info('没有修改内容');
      return;
    }
    setEditError(null);
    setBusy('edit');
    try {
      await api.patch(`/api/admin/tenants/${data.tenant.id}`, payload);
      toast.success('租户信息已更新');
      await load(true);
    } catch (err) {
      const msg = issueMessage(err);
      setEditError(msg);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  };

  const handleSuspend = async () => {
    if (!data || busy) return;
    const ok = await confirm({
      title: `停用「${data.tenant.name}」？`,
      message: '停用后该店铺的公开相册会显示暂停服务，商家后台变为只读；可随时恢复。',
      confirmText: '确认停用',
      danger: true,
    });
    if (!ok) return;
    setBusy('suspend');
    try {
      await api.post(`/api/admin/tenants/${data.tenant.id}/suspend`);
      toast.success('已停用该租户');
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleResume = async () => {
    if (!data || busy) return;
    const ok = await confirm({
      title: `恢复「${data.tenant.name}」？`,
      message:
        '恢复后租户状态变为生效中；若原到期时间已过或为空，会自动延长 30 天。',
      confirmText: '确认恢复',
    });
    if (!ok) return;
    setBusy('resume');
    try {
      await api.post(`/api/admin/tenants/${data.tenant.id}/resume`);
      toast.success('已恢复该租户');
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleExtendTrial = async () => {
    if (!data || busy) return;
    const days = Number.parseInt(extendDays, 10);
    if (!Number.isFinite(days) || days < 1 || days > 90) {
      toast.error('延长天数需为 1–90 的整数');
      return;
    }
    setBusy('extend');
    try {
      await api.post(`/api/admin/tenants/${data.tenant.id}/extend-trial`, { days });
      toast.success(`已延长 ${days} 天试用`);
      await load(true);
    } catch (err) {
      toast.error(issueMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleImpersonate = async () => {
    if (!data || busy) return;
    const ownerEmail = data.owner?.email ?? '店长';
    const ok = await confirm({
      title: '代登录该店铺后台？',
      message: `将以店长 ${ownerEmail} 的身份登录「${data.tenant.name}」的商家后台，所有操作会记入审计日志。`,
      confirmText: '确认代登录',
    });
    if (!ok) return;
    setBusy('impersonate');
    try {
      const res = await api.post<ImpersonateResponse>(
        `/api/admin/tenants/${data.tenant.id}/impersonate`,
      );
      window.location.assign(res.redirect || '/app/');
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(null);
    }
  };

  const handleProvisionRoute = async () => {
    if (!data || busy) return;
    setBusy('route');
    try {
      const res = await api.post<ProvisionRouteResponse>(
        `/api/admin/tenants/${data.tenant.id}/provision-route`,
      );
      if (res.route_status === 'active') {
        toast.success('子域名路由已开通');
      } else if (res.route_status === 'failed') {
        toast.error(`路由开通失败：${res.route_error ?? '未知错误'}`);
      } else {
        toast.info('未配置 CF_API_TOKEN，路由保持待开通');
      }
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSaveDomain = async (e: FormEvent) => {
    e.preventDefault();
    if (!data || busy) return;
    const domain = domainInput.trim().toLowerCase();
    if (!domain) {
      setDomainError('请输入自定义域名');
      return;
    }
    setDomainError(null);
    setDomainGuidance(null);
    setBusy('domain');
    try {
      const res = await api.post<AdminDomainBindResponse>(
        `/api/admin/tenants/${data.tenant.id}/domain`,
        { custom_domain: domain },
      );
      if (res.ok) {
        setDomainStatus(null);
        toast.success(`自定义域名已绑定（状态：${res.custom_hostname_status ?? 'pending'}）`);
      } else {
        setDomainGuidance(
          res.guidance || '需在 Cloudflare 控制台为 welotg.com 开通 Cloudflare for SaaS 并设置回退源，然后重试',
        );
        setDomainError(res.error ? `Cloudflare 绑定失败：${res.error}` : 'Cloudflare 绑定失败');
        toast.info('已保存域名，但需要手动完成 Cloudflare for SaaS 配置');
      }
      await load(true);
    } catch (err) {
      const msg = issueMessage(err);
      setDomainError(msg);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  };

  const handleRefreshDomain = async () => {
    if (!data || busy) return;
    setBusy('domain-status');
    try {
      const res = await api.get<AdminDomainStatusResponse>(
        `/api/admin/tenants/${data.tenant.id}/domain/status`,
      );
      setDomainStatus(res);
      setDomainGuidance(null);
      setDomainError(null);
      toast.success(
        `域名状态：${res.custom_hostname_status ?? '未知'}${res.ssl_status ? `（SSL：${res.ssl_status}）` : ''}`,
      );
      await load(true);
    } catch (err) {
      toast.error(issueMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleRemoveDomain = async () => {
    if (!data || busy) return;
    const ok = await confirm({
      title: '移除自定义域名？',
      message:
        '将删除 Cloudflare Custom Hostname（如已创建）并清空该租户的自定义域名配置；{slug}.welotg.com 子域名访问不受影响。',
      confirmText: '确认移除',
      danger: true,
    });
    if (!ok) return;
    setBusy('domain');
    try {
      await api.delete<AdminDomainRemoveResponse>(`/api/admin/tenants/${data.tenant.id}/domain`);
      setDomainStatus(null);
      setDomainGuidance(null);
      setDomainError(null);
      setDomainInput('');
      toast.success('已移除自定义域名');
      await load(true);
    } catch (err) {
      toast.error(issueMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (loading && !data) {
    return (
      <>
        <PageHeader title="租户详情" description="查看并管理单个租户" />
        <LoadingBlock label="正在加载租户详情…" />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title="租户详情" description="查看并管理单个租户" />
        <ErrorBlock message={error} onRetry={() => void load()} />
        <div className="mt-4">
          <Link to="/tenants" className="text-sm font-medium text-indigo-600 hover:underline">
            ← 返回租户列表
          </Link>
        </div>
      </>
    );
  }

  if (!data) return null;

  const { tenant, plan, shop, owner, users, counts, invoices, audit } = data;
  const expiryRaw =
    tenant.status === 'trial' ? (tenant.trial_ends_at ?? tenant.period_ends_at) : tenant.period_ends_at;
  const expiryDays = daysUntil(expiryRaw);
  const expiryHint =
    expiryDays === null
      ? '未设置到期时间'
      : expiryDays < 0
        ? `已过期 ${-expiryDays} 天`
        : expiryDays === 0
          ? '今天到期'
          : `还剩 ${expiryDays} 天`;
  const albumUrl = `https://${tenant.slug}.welotg.com`;
  const fallbackUrl = `https://p.welotg.com/${tenant.slug}`;
  const planOptions = plans.length > 0 ? plans : [plan];

  return (
    <>
      <div className="mb-3">
        <Link
          to="/tenants"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition hover:text-zinc-800"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          返回租户列表
        </Link>
      </div>

      <PageHeader
        title={tenant.name}
        description={`${tenant.slug} · ${tenant.id}`}
        actions={
          <>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={loading || busy !== null}
              className={btnSecondary}
            >
              {loading ? <Spinner className="h-4 w-4" /> : <RefreshIcon className="h-4 w-4" />}
              刷新
            </button>
            <button
              type="button"
              data-testid="impersonate-btn"
              onClick={() => void handleImpersonate()}
              disabled={busy !== null || !owner}
              title={!owner ? '该租户没有可用的店长账号' : undefined}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === 'impersonate' ? (
                <Spinner className="h-4 w-4" />
              ) : (
                <ShieldIcon className="h-4 w-4" />
              )}
              代登录
            </button>
            {tenant.status === 'suspended' ? (
              <button
                type="button"
                data-testid="resume-btn"
                onClick={() => void handleResume()}
                disabled={busy !== null}
                className={btnPrimary}
              >
                {busy === 'resume' ? <Spinner className="h-4 w-4" /> : null}
                恢复租户
              </button>
            ) : (
              <button
                type="button"
                data-testid="suspend-btn"
                onClick={() => void handleSuspend()}
                disabled={busy !== null}
                className={btnDanger}
              >
                {busy === 'suspend' ? <Spinner className="h-4 w-4" /> : null}
                停用租户
              </button>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <TenantStatusBadge status={tenant.status} />
        <RouteStatusBadge status={tenant.route_status} error={tenant.route_error} />
        <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
          {plan.name}（{plan.id}）
        </span>
        <span className="text-xs text-zinc-500">
          到期：{formatDate(expiryRaw)}（{expiryHint}）
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <UsersIcon className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-zinc-900">
            {counts.staff}
            <span className="ml-1 text-sm font-normal text-zinc-400">/ {plan.staff_max}</span>
          </p>
          <p className="mt-0.5 text-sm font-medium text-zinc-700">在岗技师</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <ImageIcon className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-zinc-900">{counts.media}</p>
          <p className="mt-0.5 text-sm font-medium text-zinc-700">媒体文件</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ZonesIcon className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-zinc-900">
            {counts.zones}
            <span className="ml-1 text-sm font-normal text-zinc-400">/ {plan.zone_max}</span>
          </p>
          <p className="mt-0.5 text-sm font-medium text-zinc-700">分类数</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <ClockIcon className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-lg font-bold text-zinc-900">{formatDate(expiryRaw)}</p>
          <p className="mt-0.5 text-sm font-medium text-zinc-700">
            {tenant.status === 'trial' ? '试用到期' : '套餐到期'}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">{expiryHint}</p>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <h2 className="text-sm font-semibold text-zinc-900">编辑租户</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                修改店名、套餐、状态或到期时间；保存后写入审计日志
              </p>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4 p-4 sm:p-5" noValidate>
              {editError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {editError}
                </div>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="tenant-name" className="mb-1.5 block text-sm font-medium text-zinc-700">
                    店名
                  </label>
                  <input
                    id="tenant-name"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    maxLength={60}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tenant-plan" className="mb-1.5 block text-sm font-medium text-zinc-700">
                    套餐
                  </label>
                  <select
                    id="tenant-plan"
                    value={form.plan}
                    onChange={(e) => setForm((f) => ({ ...f, plan: e.target.value }))}
                    className={inputClass}
                  >
                    {planOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}（{p.id} · {formatMoney(p.price_month)}/月）
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tenant-status" className="mb-1.5 block text-sm font-medium text-zinc-700">
                    状态
                  </label>
                  <select
                    id="tenant-status"
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as TenantStatus }))
                    }
                    className={inputClass}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {TENANT_STATUS_LABEL[s]}（{s}）
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tenant-trial-ends" className="mb-1.5 block text-sm font-medium text-zinc-700">
                    试用到期时间
                  </label>
                  <input
                    id="tenant-trial-ends"
                    type="datetime-local"
                    value={form.trial_ends_at}
                    onChange={(e) => setForm((f) => ({ ...f, trial_ends_at: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tenant-period-ends" className="mb-1.5 block text-sm font-medium text-zinc-700">
                    套餐到期时间
                  </label>
                  <input
                    id="tenant-period-ends"
                    type="datetime-local"
                    value={form.period_ends_at}
                    onChange={(e) => setForm((f) => ({ ...f, period_ends_at: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <span className="mb-1.5 block text-sm font-medium text-zinc-700">创建时间</span>
                  <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-600">
                    {formatDateTime(tenant.created_at)}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (initialForm) setForm(initialForm);
                    setEditError(null);
                  }}
                  disabled={busy !== null}
                  className={btnSecondary}
                >
                  重置
                </button>
                <button
                  type="submit"
                  data-testid="tenant-save-btn"
                  disabled={busy !== null}
                  className={btnPrimary}
                >
                  {busy === 'edit' ? <Spinner className="h-4 w-4" /> : null}
                  保存修改
                </button>
              </div>
            </form>
          </Card>

          <Card>
            <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <h2 className="text-sm font-semibold text-zinc-900">子域名与自定义域名</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                相册正式地址为 {'{slug}.welotg.com'}，路径兜底为 p.welotg.com/{'{slug}'}
              </p>
            </div>
            <div className="space-y-4 p-4 sm:p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
                  <p className="text-xs font-medium text-zinc-500">正式相册地址</p>
                  <a
                    href={albumUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block break-all font-mono text-xs text-indigo-600 hover:underline"
                  >
                    {albumUrl}
                  </a>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
                  <p className="text-xs font-medium text-zinc-500">路径兜底地址</p>
                  <a
                    href={fallbackUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block break-all font-mono text-xs text-indigo-600 hover:underline"
                  >
                    {fallbackUrl}
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 p-3">
                <GlobeIcon className="h-4.5 w-4.5 text-zinc-400" />
                <span className="text-sm font-medium text-zinc-700">子域名路由</span>
                <RouteStatusBadge status={tenant.route_status} error={tenant.route_error} />
                {tenant.route_error ? (
                  <span className="w-full break-all text-xs text-red-600 sm:w-auto">
                    {tenant.route_error}
                  </span>
                ) : null}
                <button
                  type="button"
                  data-testid="provision-route-btn"
                  onClick={() => void handleProvisionRoute()}
                  disabled={busy !== null}
                  className={`${btnSecondary} ml-auto`}
                >
                  {busy === 'route' ? <Spinner className="h-4 w-4" /> : <RefreshIcon className="h-4 w-4" />}
                  重新开通路由
                </button>
              </div>

              <form onSubmit={handleSaveDomain} className="space-y-2.5" noValidate>
                <label htmlFor="tenant-domain" className="block text-sm font-medium text-zinc-700">
                  自定义域名（Cloudflare for SaaS）
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="tenant-domain"
                    data-testid="domain-input"
                    type="text"
                    value={domainInput}
                    onChange={(e) => {
                      setDomainInput(e.target.value);
                      setDomainError(null);
                      setDomainGuidance(null);
                    }}
                    placeholder="album.example.com"
                    className={`${inputClass} min-w-[220px] flex-1`}
                  />
                  <button
                    type="submit"
                    data-testid="domain-save-btn"
                    disabled={busy !== null}
                    className={btnPrimary}
                  >
                    {busy === 'domain' ? <Spinner className="h-4 w-4" /> : null}
                    绑定域名
                  </button>
                  {tenant.custom_domain ? (
                    <>
                      <button
                        type="button"
                        data-testid="domain-refresh-btn"
                        onClick={() => void handleRefreshDomain()}
                        disabled={busy !== null}
                        className={btnSecondary}
                      >
                        {busy === 'domain-status' ? (
                          <Spinner className="h-4 w-4" />
                        ) : (
                          <RefreshIcon className="h-4 w-4" />
                        )}
                        刷新状态
                      </button>
                      <button
                        type="button"
                        data-testid="domain-remove-btn"
                        onClick={() => void handleRemoveDomain()}
                        disabled={busy !== null}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-600 shadow-sm transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        移除域名
                      </button>
                    </>
                  ) : null}
                </div>
                {domainError ? (
                  <p data-testid="domain-error" className="text-xs text-red-600">
                    {domainError}
                  </p>
                ) : null}
                {domainGuidance ? (
                  <div
                    data-testid="domain-guidance"
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-900"
                  >
                    <p className="font-medium">需要手动完成 Cloudflare for SaaS 配置</p>
                    <p className="mt-0.5">{domainGuidance}</p>
                    <p className="mt-1 text-amber-800">
                      完成配置后点击「绑定域名」或「刷新状态」重试。
                    </p>
                  </div>
                ) : null}
                {tenant.custom_domain ? (
                  <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50/60 px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                      <span>当前域名：</span>
                      <span className="font-mono text-zinc-800">{tenant.custom_domain}</span>
                      {(() => {
                        const status = domainStatus?.custom_hostname_status ?? tenant.custom_hostname_status;
                        const meta = domainStatusMeta(status);
                        return (
                          <span
                            data-testid="domain-status"
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${meta.cls}`}
                          >
                            {meta.label}
                            {status ? `（${status}）` : ''}
                          </span>
                        );
                      })()}
                    </div>
                    {domainStatus?.ssl_status ? (
                      <p className="text-xs text-zinc-500">
                        SSL 状态：<span className="font-mono">{domainStatus.ssl_status}</span>
                      </p>
                    ) : null}
                    {domainStatus?.verification ? (
                      <div className="text-xs text-zinc-500">
                        <p>域名验证信息：</p>
                        <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-white p-2 font-mono text-[11px] text-zinc-700">
                          {JSON.stringify(domainStatus.verification, null, 2)}
                        </pre>
                      </div>
                    ) : null}
                    {tenant.custom_hostname_id ? (
                      <p className="text-[11px] text-zinc-400">
                        Custom Hostname ID：<span className="font-mono">{tenant.custom_hostname_id}</span>
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">尚未设置自定义域名</p>
                )}
                <p className="text-[11px] leading-4 text-zinc-400">
                  商家在域名商处添加 CNAME 指向回退源后，点击「刷新状态」查看证书与验证进度；绑定后相册会通过
                  GET /api/public/resolve?host= 自动解析到该租户。
                </p>
              </form>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">账号</h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  共 {users.length} 个账号{owner ? ` · 店长 ${owner.email}` : ' · 无可用店长'}
                </p>
              </div>
            </div>
            {users.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500 sm:px-5">暂无账号</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                      <th className="px-4 py-2.5 font-medium sm:px-5">邮箱</th>
                      <th className="px-3 py-2.5 font-medium">姓名</th>
                      <th className="px-3 py-2.5 font-medium">角色</th>
                      <th className="px-3 py-2.5 font-medium">状态</th>
                      <th className="px-4 py-2.5 font-medium sm:px-5">创建时间</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-2.5 text-xs text-zinc-700 sm:px-5">{u.email}</td>
                        <td className="px-3 py-2.5 text-xs text-zinc-600">{u.name || '—'}</td>
                        <td className="px-3 py-2.5 text-xs text-zinc-600">
                          {ROLE_LABEL[u.role] ?? u.role}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                              u.active === 1
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                                : 'bg-zinc-100 text-zinc-500 ring-zinc-500/20'
                            }`}
                          >
                            {u.active === 1 ? '启用' : '停用'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-zinc-500 sm:px-5">
                          {formatDateTime(u.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <h2 className="text-sm font-semibold text-zinc-900">发票记录</h2>
              <p className="mt-0.5 text-xs text-zinc-500">共 {invoices.length} 张</p>
            </div>
            {invoices.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500 sm:px-5">暂无发票</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                      <th className="px-4 py-2.5 font-medium sm:px-5">套餐</th>
                      <th className="px-3 py-2.5 font-medium">周期</th>
                      <th className="px-3 py-2.5 font-medium">金额</th>
                      <th className="px-3 py-2.5 font-medium">期间</th>
                      <th className="px-3 py-2.5 font-medium">状态</th>
                      <th className="px-3 py-2.5 font-medium">付款方式</th>
                      <th className="px-3 py-2.5 font-medium">支付时间</th>
                      <th className="px-4 py-2.5 text-right font-medium sm:px-5">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {invoices.map((inv) => (
                      <tr key={inv.id} data-testid={`tenant-invoice-${inv.id}`}>
                        <td className="px-4 py-2.5 font-mono text-xs text-zinc-600 sm:px-5">
                          {inv.plan_id}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-zinc-700">
                          {CYCLE_LABEL[inv.cycle] ?? inv.cycle ?? '月付'}
                        </td>
                        <td className="px-3 py-2.5 text-xs font-medium text-zinc-800">
                          {formatMoney(inv.amount)}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-zinc-500">
                          {formatDate(inv.period_start)} ~ {formatDate(inv.period_end)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                              invoiceStatusBadge[inv.status] ?? invoiceStatusBadge.void
                            }`}
                          >
                            {INVOICE_STATUS_LABEL[inv.status] ?? inv.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-zinc-600">
                          {inv.method ? (PAYMENT_METHOD_LABEL[inv.method] ?? inv.method) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-zinc-500">
                          {inv.paid_at ? formatDateTime(inv.paid_at) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right sm:px-5">
                          <InvoiceActions invoice={inv} onChanged={() => load(true)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">最近审计</h2>
                <p className="mt-0.5 text-xs text-zinc-500">该租户最近 20 条操作记录</p>
              </div>
              <Link
                to={`/audit?tenant_id=${encodeURIComponent(tenant.id)}`}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                查看全部 →
              </Link>
            </div>
            {audit.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500 sm:px-5">暂无审计记录</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {audit.map((a) => (
                  <li key={a.id} className="px-4 py-3 sm:px-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
                        {a.action}
                      </span>
                      <span className="text-xs font-medium text-zinc-700">
                        {AUDIT_ACTION_LABEL[a.action] ?? a.action}
                      </span>
                      <span className="text-xs text-zinc-400">{formatDateTime(a.created_at)}</span>
                      <span className="text-xs text-zinc-500">{a.user_email ?? '系统'}</span>
                    </div>
                    <div className="mt-1.5">
                      <AuditDetail detail={a.detail} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <h2 className="text-sm font-semibold text-zinc-900">快捷操作</h2>
              <p className="mt-0.5 text-xs text-zinc-500">延长试用、代登录与路由开通</p>
            </div>
            <div className="space-y-4 p-4 sm:p-5">
              <div>
                <label htmlFor="extend-days" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  延长试用（天）
                </label>
                <div className="flex items-center gap-2">
                  <div className="w-20 shrink-0">
                    <input
                      id="extend-days"
                      type="number"
                      min={1}
                      max={90}
                      value={extendDays}
                      onChange={(e) => setExtendDays(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="button"
                    data-testid="extend-trial-btn"
                    onClick={() => void handleExtendTrial()}
                    disabled={busy !== null}
                    className={`${btnPrimary} flex-1 whitespace-nowrap`}
                  >
                    {busy === 'extend' ? <Spinner className="h-4 w-4" /> : null}
                    延长试用
                  </button>
                </div>
                <div className="mt-2 flex gap-1.5">
                  {[7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setExtendDays(String(d))}
                      className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50"
                    >
                      +{d} 天
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] leading-4 text-zinc-400">
                  从当前试用到期时间（或现在）起顺延；已停用的试用租户会恢复为试用中。
                </p>
              </div>

              <div className="border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={() => void handleImpersonate()}
                  disabled={busy !== null || !owner}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShieldIcon className="h-4 w-4" />
                  以店长身份代登录
                </button>
                <p className="mt-1.5 text-[11px] leading-4 text-zinc-400">
                  代登录后进入商家后台，顶部会显示代登录横幅；操作会记入审计日志。
                </p>
              </div>

              <div className="border-t border-zinc-100 pt-4">
                {tenant.status === 'suspended' ? (
                  <button
                    type="button"
                    onClick={() => void handleResume()}
                    disabled={busy !== null}
                    className={`${btnPrimary} w-full`}
                  >
                    恢复租户
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSuspend()}
                    disabled={busy !== null}
                    className={`${btnDanger} w-full`}
                  >
                    停用租户
                  </button>
                )}
                <p className="mt-1.5 text-[11px] leading-4 text-zinc-400">
                  停用后公开相册显示暂停服务，商家后台变为只读。
                </p>
              </div>

              <div className="border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={() => void handleProvisionRoute()}
                  disabled={busy !== null}
                  className={`${btnSecondary} w-full`}
                >
                  {busy === 'route' ? <Spinner className="h-4 w-4" /> : <RefreshIcon className="h-4 w-4" />}
                  重新开通子域名路由
                </button>
                <p className="mt-1.5 text-[11px] leading-4 text-zinc-400">
                  调用 Cloudflare API 添加 {'{slug}.welotg.com/*'} 精确路由。
                </p>
              </div>
            </div>
          </Card>

          <Card>
            <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <h2 className="text-sm font-semibold text-zinc-900">店铺信息</h2>
            </div>
            <dl className="space-y-2.5 p-4 text-sm sm:p-5">
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">店名</dt>
                <dd className="text-right font-medium text-zinc-800">{shop.shop_name}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">WhatsApp</dt>
                <dd className="text-right font-mono text-xs text-zinc-700">
                  {shop.whatsapp ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">Telegram</dt>
                <dd className="text-right font-mono text-xs text-zinc-700">
                  {shop.telegram ? `@${shop.telegram}` : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">微信</dt>
                <dd className="text-right font-mono text-xs text-zinc-700">
                  {shop.wechat ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">QQ</dt>
                <dd className="text-right font-mono text-xs text-zinc-700">{shop.qq ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-zinc-500">地址</dt>
                <dd className="text-right text-xs leading-5 text-zinc-700">{shop.address ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">营业时间</dt>
                <dd className="text-right text-xs text-zinc-700">{shop.hours ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">主题</dt>
                <dd className="text-right text-xs text-zinc-700">{shop.theme}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">语言</dt>
                <dd className="text-right text-xs text-zinc-700">{shop.lang}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
              <h2 className="text-sm font-semibold text-zinc-900">当前套餐</h2>
            </div>
            <dl className="space-y-2.5 p-4 text-sm sm:p-5">
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">套餐</dt>
                <dd className="text-right font-medium text-zinc-800">
                  {plan.name}（{plan.id}）
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">月费 / 年费</dt>
                <dd className="text-right text-xs text-zinc-700">
                  {formatMoney(plan.price_month)} / {formatMoney(plan.price_year)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">技师上限</dt>
                <dd className="text-right text-xs text-zinc-700">{plan.staff_max}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">照片 / 视频</dt>
                <dd className="text-right text-xs text-zinc-700">
                  {plan.photo_max} / {plan.video_max}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">分类上限</dt>
                <dd className="text-right text-xs text-zinc-700">
                  {plan.zone_max >= 999 ? '不限' : plan.zone_max}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">自定义域名</dt>
                <dd className="text-right text-xs text-zinc-700">
                  {plan.custom_domain ? (
                    <CheckCircle2 className="ml-auto h-4 w-4 text-emerald-500" />
                  ) : (
                    '不支持'
                  )}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}
