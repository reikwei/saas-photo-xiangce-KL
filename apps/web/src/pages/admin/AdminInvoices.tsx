import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../../lib/api';
import {
  CYCLE_LABEL,
  INVOICE_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  formatDate,
  formatDateTime,
  formatMoney,
} from '../../lib/format';
import type { AdminInvoiceListResponse } from '../../types';
import { CardIcon, RefreshIcon } from '../../components/Icons';
import { Pagination } from '../../components/AdminUI';
import { InvoiceActions } from '../../components/InvoiceActions';
import {
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../../components/UI';

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: '', label: '全部' },
  { value: 'unpaid', label: '未付' },
  { value: 'paid', label: '已付' },
  { value: 'void', label: '作废' },
];

const invoiceStatusBadge: Record<string, string> = {
  unpaid: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  void: 'bg-zinc-100 text-zinc-500 ring-zinc-500/20',
};

export function AdminInvoicesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [data, setData] = useState<AdminInvoiceListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === '') next.delete(key);
        else next.set(key, value);
      }
      if (!('page' in patch)) next.delete('page');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (status) qs.set('status', status);
        if (page > 1) qs.set('page', String(page));
        const suffix = qs.toString() ? `?${qs.toString()}` : '';
        const res = await api.get<AdminInvoiceListResponse>(`/api/admin/invoices${suffix}`);
        setData(res);
        window.dispatchEvent(
          new CustomEvent('admin:unpaid-changed', { detail: res.unpaid_count }),
        );
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [status, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PageHeader
        title="发票管理"
        description="查看所有租户的续费发票，标记已付后自动延长租户到期日"
        actions={
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            className={btnSecondary}
          >
            {loading ? <Spinner className="h-4 w-4" /> : <RefreshIcon className="h-4 w-4" />}
            刷新
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {STATUS_FILTERS.map((f) => {
          const active = status === f.value;
          return (
            <button
              key={f.value || 'all'}
              type="button"
              data-testid={`invoices-filter-${f.value || 'all'}`}
              onClick={() => updateParams({ status: f.value || null })}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {loading && !data ? (
        <LoadingBlock label="正在加载发票…" />
      ) : error && !data ? (
        <ErrorBlock message={error} onRetry={() => void load()} />
      ) : data ? (
        <>
          {data.items.length === 0 ? (
            <EmptyState
              icon={<CardIcon className="h-10 w-10" />}
              title={status ? '该状态下没有发票' : '还没有发票'}
              description="商家在后台生成续费账单后会显示在这里。"
            />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                      <th className="px-4 py-3 font-medium sm:px-5">租户</th>
                      <th className="px-3 py-3 font-medium">金额</th>
                      <th className="px-3 py-3 font-medium">周期</th>
                      <th className="px-3 py-3 font-medium">期间</th>
                      <th className="px-3 py-3 font-medium">状态</th>
                      <th className="px-3 py-3 font-medium">付款方式</th>
                      <th className="px-3 py-3 font-medium">支付时间</th>
                      <th className="px-3 py-3 font-medium">创建时间</th>
                      <th className="px-4 py-3 text-right font-medium sm:px-5">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {data.items.map((inv) => (
                      <tr
                        key={inv.id}
                        data-testid={`invoice-row-${inv.id}`}
                        className={inv.status === 'unpaid' ? 'bg-red-50/40' : undefined}
                      >
                        <td className="px-4 py-3 sm:px-5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-medium text-zinc-900">
                              {inv.tenant_name ?? '—'}
                            </p>
                            {inv.status === 'unpaid' ? (
                              <span
                                data-testid={`invoice-new-${inv.id}`}
                                className="inline-flex items-center gap-1 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 ring-1 ring-inset ring-red-600/20"
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                                新订单
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                            {inv.tenant_slug ?? inv.tenant_id}
                          </p>
                        </td>
                        <td className="px-3 py-3 font-semibold tabular-nums text-zinc-900">
                          {formatMoney(inv.amount)}
                        </td>
                        <td className="px-3 py-3 text-xs text-zinc-700">
                          {CYCLE_LABEL[inv.cycle] ?? inv.cycle}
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
                        <td className="px-3 py-3 text-xs text-zinc-500">
                          {inv.paid_at ? formatDateTime(inv.paid_at) : '—'}
                        </td>
                        <td className="px-3 py-3 text-xs text-zinc-500">
                          {formatDateTime(inv.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right sm:px-5">
                          <InvoiceActions invoice={inv} onChanged={() => load(true)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={data.page}
                pageSize={data.page_size}
                total={data.total}
                onChange={(p) => updateParams({ page: String(p) })}
              />
            </Card>
          )}
        </>
      ) : null}
    </>
  );
}
