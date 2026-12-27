import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import {
  CYCLE_LABEL,
  daysUntil,
  formatDate,
  formatDateTime,
  formatMoney,
  INVOICE_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  TENANT_STATUS_LABEL,
} from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type { AppBillingResponse, Invoice, Plan } from '../types';
import { AlertTriangleIcon, CardIcon, CheckIcon } from '../components/Icons';
import {
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../components/UI';

const tenantStatusBadge: Record<string, string> = {
  trial: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  suspended: 'bg-red-50 text-red-700 ring-red-600/20',
  cancelled: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20',
};

const invoiceStatusBadge: Record<string, string> = {
  unpaid: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  void: 'bg-zinc-100 text-zinc-500 ring-zinc-500/20',
};

function langLabel(langs: string): string {
  const map: Record<string, string> = { zh: '中文', en: '英文', ms: '马来语' };
  return langs
    .split(',')
    .map((l) => map[l.trim()] ?? l.trim())
    .join(' / ');
}

function planFeatures(plan: Plan): { label: string; value: string }[] {
  return [
    { label: '技师数', value: `最多 ${plan.staff_max} 位` },
    { label: '照片 / 人', value: `${plan.photo_max} 张` },
    { label: '视频 / 人', value: plan.video_max > 0 ? `${plan.video_max} 条` : '不支持' },
    { label: '分区数', value: plan.zone_max >= 999 ? '不限' : `${plan.zone_max} 个` },
    { label: '自定义域名', value: plan.custom_domain ? '支持' : '不支持' },
    { label: '技师自助端', value: plan.staff_portal ? '支持' : '不支持' },
    { label: '语言', value: langLabel(plan.languages) },
  ];
}

export function BillingPage() {
  const { readOnly } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<AppBillingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [renewing, setRenewing] = useState<'month' | 'year' | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AppBillingResponse>('/api/app/billing');
      setData(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRenew = async (cycle: 'month' | 'year') => {
    if (!data || renewing || readOnly) return;
    const amount = cycle === 'month' ? data.plan.price_month : data.plan.price_year;
    const cycleLabel = cycle === 'month' ? '月付' : '年付';
    const ok = await confirm({
      title: `确认${cycleLabel}续费？`,
      message: `将为当前套餐「${data.plan.name}」生成一张 ${formatMoney(amount)} 的待付款账单。生成后请通过线下转账 / DuitNow 付款，平台确认收款后会延长有效期。`,
      confirmText: `生成${cycleLabel}账单`,
    });
    if (!ok) return;
    setRenewing(cycle);
    try {
      const res = await api.post<{ invoice: Invoice }>('/api/app/billing/renew', { cycle });
      setData((prev) =>
        prev ? { ...prev, invoices: [res.invoice, ...prev.invoices] } : prev,
      );
      setHighlightId(res.invoice.id);
      toast.success(`已生成${cycleLabel}续费账单 ${formatMoney(res.invoice.amount)}，请按账单付款`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRenewing(null);
    }
  };

  if (loading && !data) {
    return (
      <>
        <PageHeader title="套餐账单" description="查看当前套餐、到期时间与续费账单" />
        <LoadingBlock label="正在加载账单信息…" />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title="套餐账单" description="查看当前套餐、到期时间与续费账单" />
        <ErrorBlock message={error} onRetry={() => void load()} />
      </>
    );
  }

  if (!data) return null;

  const { plan, tenant, invoices, plans } = data;
  const highlightedInvoice = highlightId
    ? (invoices.find((inv) => inv.id === highlightId) ?? null)
    : null;
  const expiry = tenant.status === 'trial' ? (tenant.trial_ends_at ?? tenant.period_ends_at) : tenant.period_ends_at;
  const days = daysUntil(expiry);
  const expiryText =
    days === null
      ? '未设置到期时间'
      : days < 0
        ? `已过期 ${-days} 天`
        : days === 0
          ? '今天到期'
          : `还剩 ${days} 天`;

  return (
    <>
      <PageHeader title="套餐账单" description="查看当前套餐、到期时间与续费账单" />

      {readOnly ? (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangleIcon className="h-4.5 w-4.5 shrink-0 text-red-600" />
          店铺已停用或到期，当前为只读模式；续费账单生成后请尽快付款以恢复编辑。
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-4 sm:p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-zinc-500">当前套餐</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-zinc-900">{plan.name}</h2>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                    tenantStatusBadge[tenant.status] ?? tenantStatusBadge.cancelled
                  }`}
                >
                  {TENANT_STATUS_LABEL[tenant.status] ?? tenant.status}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-zinc-500">
                {formatMoney(plan.price_month)} / 月 · {formatMoney(plan.price_year)} / 年
              </p>
            </div>
            <div className="rounded-xl bg-zinc-50 px-3.5 py-2.5 text-right">
              <p className="text-[11px] text-zinc-500">
                {tenant.status === 'trial' ? '试用到期' : '套餐到期'}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-zinc-900">{formatDate(expiry)}</p>
              <p
                className={`mt-0.5 text-xs ${
                  days !== null && days <= 7 ? 'font-medium text-amber-600' : 'text-zinc-500'
                }`}
              >
                {expiryText}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-4 sm:grid-cols-4">
            {[
              { label: '技师上限', value: `${plan.staff_max} 位` },
              { label: '照片 / 人', value: `${plan.photo_max} 张` },
              { label: '视频 / 人', value: plan.video_max > 0 ? `${plan.video_max} 条` : '不支持' },
              { label: '分区数', value: plan.zone_max >= 999 ? '不限' : `${plan.zone_max} 个` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-zinc-50 px-3 py-2.5">
                <p className="text-[11px] text-zinc-500">{item.label}</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900">{item.value}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CardIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">续费</h2>
              <p className="text-xs text-zinc-500">生成待付款账单</p>
            </div>
          </div>
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => void handleRenew('month')}
              disabled={readOnly || renewing !== null}
              data-testid="renew-month-btn"
              title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
              className={`${btnSecondary} w-full justify-between px-3.5 py-2.5`}
            >
              <span className="font-medium">月付续费</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-900">
                {renewing === 'month' ? <Spinner className="h-4 w-4" /> : null}
                {formatMoney(plan.price_month)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleRenew('year')}
              disabled={readOnly || renewing !== null}
              data-testid="renew-year-btn"
              title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
              className={`${btnPrimary} w-full justify-between px-3.5 py-2.5`}
            >
              <span className="font-medium">年付续费（更划算）</span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {renewing === 'year' ? <Spinner className="h-4 w-4" /> : null}
                {formatMoney(plan.price_year)}
              </span>
            </button>
          </div>
          <p className="mt-3 text-xs leading-5 text-zinc-500">
            续费仅生成待付款账单，不会立即延长有效期。请通过线下转账 / DuitNow 付款，平台确认收款后自动延长。
          </p>
        </Card>
      </div>

      {highlightedInvoice ? (
        <Card className="mt-5 border-emerald-200 bg-emerald-50/40 p-4 sm:p-5" data-testid="payment-instructions">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-emerald-900">付款说明</h2>
              <p className="mt-1 text-sm text-emerald-800">
                已生成{CYCLE_LABEL[highlightedInvoice.cycle] ?? highlightedInvoice.cycle}账单{' '}
                <span className="font-semibold">{formatMoney(highlightedInvoice.amount)}</span>
                （账单编号 <span className="font-mono text-xs">{highlightedInvoice.id}</span>）。
              </p>
            </div>
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
              待付款
            </span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5">
              <p className="text-xs font-medium text-zinc-500">付款方式 1</p>
              <p className="mt-0.5 text-sm font-semibold text-zinc-900">银行转账（Bank Transfer）</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5">
              <p className="text-xs font-medium text-zinc-500">付款方式 2</p>
              <p className="mt-0.5 text-sm font-semibold text-zinc-900">DuitNow</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-emerald-900">
            请按账单金额通过银行转账或 DuitNow 付款，并联系平台确认收款；平台在总控标记已付后，会自动延长租户有效期。
          </p>
        </Card>
      ) : null}

      <Card className="mt-5">
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-semibold text-zinc-900">发票记录</h2>
          <span className="text-xs text-zinc-400">共 {invoices.length} 张</span>
        </div>
        {invoices.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={<CardIcon className="h-9 w-9" />}
              title="暂无账单"
              description="点击上方「月付续费」或「年付续费」即可生成续费账单。"
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                  <th className="px-4 py-2.5 font-medium sm:px-5">账单编号</th>
                  <th className="px-3 py-2.5 font-medium">套餐</th>
                  <th className="px-3 py-2.5 font-medium">周期</th>
                  <th className="px-3 py-2.5 font-medium">金额</th>
                  <th className="px-3 py-2.5 font-medium">服务期间</th>
                  <th className="px-3 py-2.5 font-medium">状态</th>
                  <th className="px-3 py-2.5 font-medium">付款方式</th>
                  <th className="px-4 py-2.5 font-medium sm:px-5">支付时间</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {invoices.map((inv) => {
                  const planName = plans.find((p) => p.id === inv.plan_id)?.name ?? inv.plan_id;
                  const highlighted = inv.id === highlightId;
                  return (
                    <tr
                      key={inv.id}
                      data-testid={`billing-invoice-${inv.id}`}
                      className={highlighted ? 'bg-emerald-50/60' : undefined}
                    >
                      <td className="px-4 py-3 font-mono text-xs text-zinc-600 sm:px-5" title={inv.id}>
                        {inv.id.length > 14 ? `${inv.id.slice(0, 14)}…` : inv.id}
                      </td>
                      <td className="px-3 py-3 text-zinc-800">{planName}</td>
                      <td className="px-3 py-3 text-xs text-zinc-700">
                        {CYCLE_LABEL[inv.cycle] ?? inv.cycle ?? '月付'}
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums text-zinc-900">
                        {formatMoney(inv.amount)}
                      </td>
                      <td className="px-3 py-3 text-xs text-zinc-600">
                        {formatDate(inv.period_start)} → {formatDate(inv.period_end)}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                            invoiceStatusBadge[inv.status] ?? invoiceStatusBadge.void
                          }`}
                        >
                          {INVOICE_STATUS_LABEL[inv.status] ?? inv.status}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs text-zinc-600">
                        {inv.method ? (PAYMENT_METHOD_LABEL[inv.method] ?? inv.method) : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-500 sm:px-5">
                        {inv.paid_at ? formatDateTime(inv.paid_at) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="mt-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-900">套餐对比</h2>
            <p className="mt-0.5 text-xs text-zinc-500">价格单位：马来西亚林吉特（MYR）</p>
          </div>
          <p className="text-xs text-zinc-400">开通费 RM 300（含代录 10 名技师与远程培训）</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((p) => {
            const current = p.id === plan.id;
            return (
              <Card
                key={p.id}
                className={`relative flex flex-col p-4 sm:p-5 ${
                  current ? 'ring-2 ring-emerald-500' : ''
                }`}
              >
                {current ? (
                  <span className="absolute right-4 top-4 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-medium text-white">
                    当前套餐
                  </span>
                ) : null}
                <h3 className="text-base font-bold text-zinc-900">{p.name}</h3>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold tabular-nums text-zinc-900">
                    {formatMoney(p.price_month)}
                  </span>
                  <span className="text-xs text-zinc-500">/ 月</span>
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  年付 {formatMoney(p.price_year)}（约省 2 个月）
                </p>
                <ul className="mt-4 flex-1 space-y-2 border-t border-zinc-100 pt-4 text-sm">
                  {planFeatures(p).map((f) => {
                    const negative = f.value === '不支持';
                    return (
                      <li key={f.label} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-zinc-500">{f.label}</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            negative ? 'text-zinc-400' : 'text-zinc-800'
                          }`}
                        >
                          {!negative ? <CheckIcon className="h-3.5 w-3.5 text-emerald-500" /> : null}
                          {f.value}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-zinc-400">
          需要升级或降级套餐？请联系平台客服处理，当前套餐变更后配额立即生效。
        </p>
      </div>
    </>
  );
}
