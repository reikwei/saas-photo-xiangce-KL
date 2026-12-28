import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../../lib/api';
import { LEAD_STATUS_LABEL, formatDateTime } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import type { AdminLeadListResponse, Lead } from '../../types';
import { InboxIcon, PhoneIcon, RefreshIcon } from '../../components/Icons';
import { LeadStatusBadge, Pagination } from '../../components/AdminUI';
import {
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  inputClass,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../../components/UI';

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: '', label: '全部' },
  { value: 'new', label: '新线索' },
  { value: 'contacted', label: '已联系' },
  { value: 'converted', label: '已转化' },
  { value: 'lost', label: '已流失' },
];

export function AdminLeadsPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [data, setData] = useState<AdminLeadListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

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

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      if (page > 1) qs.set('page', String(page));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const res = await api.get<AdminLeadListResponse>(`/api/admin/leads${suffix}`);
      setData(res);
      window.dispatchEvent(new CustomEvent('admin:leads-changed', { detail: res.new_count }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatusChange = async (lead: Lead, nextStatus: string) => {
    if (updatingId) return;
    setUpdatingId(lead.id);
    try {
      const res = await api.patch<{ lead: Lead }>(`/api/admin/leads/${lead.id}`, {
        status: nextStatus,
      });
      setData((prev) =>
        prev
          ? { ...prev, items: prev.items.map((l) => (l.id === lead.id ? res.lead : l)) }
          : prev,
      );
      window.dispatchEvent(new CustomEvent('admin:leads-changed'));
      toast.success(`线索状态已更新为「${LEAD_STATUS_LABEL[res.lead.status] ?? res.lead.status}」`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="官网线索"
        description="来自官网与相册举报的线索，跟进并更新状态"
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
              data-testid={`leads-filter-${f.value || 'all'}`}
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
        <LoadingBlock label="正在加载线索…" />
      ) : error && !data ? (
        <ErrorBlock message={error} onRetry={() => void load()} />
      ) : data ? (
        <>
          {data.items.length === 0 ? (
            <EmptyState
              icon={<InboxIcon className="h-10 w-10" />}
              title={status ? '该状态下没有线索' : '还没有线索'}
              description="官网表单提交或相册举报后会显示在这里。"
            />
          ) : (
            <div className="space-y-3">
              {data.items.map((lead) => (
                <Card
                  key={lead.id}
                  data-testid={`lead-item-${lead.id}`}
                  className={`p-4 sm:p-5 ${lead.status === 'new' ? 'ring-1 ring-red-200' : ''}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-semibold text-zinc-900">{lead.shop_name}</h2>
                        <LeadStatusBadge status={lead.status} />
                        {lead.status === 'new' ? (
                          <span
                            data-testid={`lead-new-${lead.id}`}
                            className="inline-flex items-center gap-1 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 ring-1 ring-inset ring-red-600/20"
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                            新线索
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        联系人：{lead.contact || '—'} · {formatDateTime(lead.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label htmlFor={`lead-status-${lead.id}`} className="text-xs text-zinc-500">
                        状态
                      </label>
                      <div className="w-28 shrink-0">
                        <select
                          id={`lead-status-${lead.id}`}
                          data-testid={`lead-status-${lead.id}`}
                          value={lead.status}
                          disabled={updatingId === lead.id}
                          onChange={(e) => void handleStatusChange(lead, e.target.value)}
                          className={`${inputClass} py-1.5 text-xs`}
                        >
                          {Object.entries(LEAD_STATUS_LABEL).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-600">
                    {lead.phone ? (
                      <span className="inline-flex items-center gap-1.5">
                        <PhoneIcon className="h-3.5 w-3.5 text-zinc-400" />
                        {lead.phone}
                      </span>
                    ) : null}
                    {lead.email ? <span>{lead.email}</span> : null}
                    {!lead.phone && !lead.email ? <span className="text-zinc-400">未留联系方式</span> : null}
                  </div>

                  {lead.message ? (
                    <p className="mt-3 whitespace-pre-wrap rounded-xl bg-zinc-50 px-3.5 py-2.5 text-sm leading-6 text-zinc-700">
                      {lead.message}
                    </p>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
          {data.total > data.page_size || data.page > 1 ? (
            <Card className="mt-4">
              <Pagination
                page={data.page}
                pageSize={data.page_size}
                total={data.total}
                onChange={(p) => updateParams({ page: String(p) })}
              />
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );
}
