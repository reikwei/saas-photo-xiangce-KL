import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../../lib/api';
import { AUDIT_ACTION_LABEL, formatDateTime } from '../../lib/format';
import type { AdminAuditListResponse } from '../../types';
import { ClipboardIcon, RefreshIcon } from '../../components/Icons';
import { AuditDetail, Pagination } from '../../components/AdminUI';
import {
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  inputClass,
  LoadingBlock,
  PageHeader,
  Spinner,
} from '../../components/UI';

export function AdminAuditPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tenantId = searchParams.get('tenant_id') ?? '';
  const action = searchParams.get('action') ?? '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [tenantInput, setTenantInput] = useState(tenantId);
  const [data, setData] = useState<AdminAuditListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTenantInput(tenantId);
  }, [tenantId]);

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
      if (tenantId) qs.set('tenant_id', tenantId);
      if (action) qs.set('action', action);
      if (page > 1) qs.set('page', String(page));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const res = await api.get<AdminAuditListResponse>(`/api/admin/audit${suffix}`);
      setData(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tenantId, action, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleTenantSubmit = (e: FormEvent) => {
    e.preventDefault();
    updateParams({ tenant_id: tenantInput.trim() || null });
  };

  const hasFilters = Boolean(tenantId || action);

  return (
    <>
      <PageHeader
        title="审计日志"
        description="平台与租户的所有关键操作记录"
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

      <Card className="mb-4 p-3.5 sm:p-4">
        <form onSubmit={handleTenantSubmit} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={tenantInput}
            onChange={(e) => setTenantInput(e.target.value)}
            placeholder="按租户 ID 过滤（tn_...）"
            data-testid="audit-tenant-filter"
            className={`${inputClass} min-w-[220px] flex-1`}
          />
          <div className="w-56 shrink-0">
            <select
              value={action}
              onChange={(e) => updateParams({ action: e.target.value || null })}
              data-testid="audit-action-filter"
              className={inputClass}
            >
              <option value="">全部操作</option>
              {Object.entries(AUDIT_ACTION_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}（{value}）
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={btnPrimary}>
            筛选
          </button>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setTenantInput('');
                setSearchParams(new URLSearchParams(), { replace: true });
              }}
              className={btnSecondary}
            >
              清除筛选
            </button>
          ) : null}
        </form>
      </Card>

      {loading && !data ? (
        <LoadingBlock label="正在加载审计日志…" />
      ) : error && !data ? (
        <ErrorBlock message={error} onRetry={() => void load()} />
      ) : data ? (
        <Card>
          {data.items.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                icon={<ClipboardIcon className="h-10 w-10" />}
                title={hasFilters ? '没有符合条件的审计记录' : '还没有审计记录'}
                description="注册、修改租户、停用恢复、代登录等操作都会记录在这里。"
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                    <th className="px-4 py-3 font-medium sm:px-5">时间</th>
                    <th className="px-3 py-3 font-medium">操作</th>
                    <th className="px-3 py-3 font-medium">租户</th>
                    <th className="px-3 py-3 font-medium">操作人</th>
                    <th className="px-3 py-3 font-medium">目标</th>
                    <th className="px-4 py-3 font-medium sm:px-5">详情</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.items.map((item) => (
                    <tr key={item.id} data-testid="audit-row" className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500 sm:px-5">
                        {formatDateTime(item.created_at)}
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-xs font-medium text-zinc-800">
                          {AUDIT_ACTION_LABEL[item.action] ?? item.action}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-400">{item.action}</p>
                      </td>
                      <td className="px-3 py-3 text-xs text-zinc-600">
                        {item.tenant_id ? (
                          <Link
                            to={`/tenants/${item.tenant_id}`}
                            className="text-indigo-600 hover:underline"
                          >
                            {item.tenant_name ?? item.tenant_id}
                          </Link>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-zinc-600">
                        {item.user_email ?? item.user_id ?? '系统'}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-zinc-500">
                        {item.target ?? '—'}
                      </td>
                      <td className="px-4 py-3 sm:px-5">
                        <AuditDetail detail={item.detail} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            page={data.page}
            pageSize={data.page_size}
            total={data.total}
            onChange={(p) => updateParams({ page: String(p) })}
          />
        </Card>
      ) : null}
    </>
  );
}
