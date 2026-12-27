import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../../lib/api';
import { daysUntil, formatDate, formatDateTime } from '../../lib/format';
import type {
  AdminPlanListResponse,
  AdminTenantListResponse,
  Plan,
} from '../../types';
import { BuildingIcon, RefreshIcon, SearchIcon } from '../../components/Icons';
import { Pagination, RouteStatusBadge, TenantStatusBadge } from '../../components/AdminUI';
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

function expiryInfo(t: AdminTenantListResponse['items'][number]): {
  date: string;
  hint: string;
  tone: string;
} {
  const raw =
    t.status === 'trial' ? (t.trial_ends_at ?? t.period_ends_at) : t.period_ends_at;
  if (!raw) return { date: '—', hint: '', tone: 'text-zinc-400' };
  const days = daysUntil(raw);
  if (days === null) return { date: formatDate(raw), hint: '', tone: 'text-zinc-400' };
  if (days < 0) return { date: formatDate(raw), hint: `已过期 ${-days} 天`, tone: 'text-red-600' };
  if (days === 0) return { date: formatDate(raw), hint: '今天到期', tone: 'text-amber-600' };
  if (days <= 7) return { date: formatDate(raw), hint: `还剩 ${days} 天`, tone: 'text-amber-600' };
  return { date: formatDate(raw), hint: `还剩 ${days} 天`, tone: 'text-zinc-500' };
}

export function AdminTenantsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') ?? '';
  const status = searchParams.get('status') ?? '';
  const plan = searchParams.get('plan') ?? '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [searchInput, setSearchInput] = useState(search);
  const [data, setData] = useState<AdminTenantListResponse | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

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
      if (search) qs.set('search', search);
      if (status) qs.set('status', status);
      if (plan) qs.set('plan', plan);
      if (page > 1) qs.set('page', String(page));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const res = await api.get<AdminTenantListResponse>(`/api/admin/tenants${suffix}`);
      setData(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, status, plan, page]);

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
        // plan filter is optional; ignore failures
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    updateParams({ search: searchInput.trim() || null });
  };

  const hasFilters = Boolean(search || status || plan);

  return (
    <>
      <PageHeader
        title="租户管理"
        description="搜索、筛选并查看所有入驻店铺"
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
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="搜索店名 / slug / 店长邮箱"
              data-testid="tenants-search"
              className={`${inputClass} pl-9`}
            />
          </div>
          <div className="w-36 shrink-0">
            <select
              value={status}
              onChange={(e) => updateParams({ status: e.target.value || null })}
              data-testid="tenants-status-filter"
              className={inputClass}
            >
              <option value="">全部状态</option>
              <option value="trial">试用中</option>
              <option value="active">生效中</option>
              <option value="suspended">已停用</option>
              <option value="cancelled">已取消</option>
            </select>
          </div>
          <div className="w-40 shrink-0">
            <select
              value={plan}
              onChange={(e) => updateParams({ plan: e.target.value || null })}
              data-testid="tenants-plan-filter"
              className={inputClass}
            >
              <option value="">全部套餐</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}（{p.id}）
                </option>
              ))}
            </select>
          </div>
          <button type="submit" data-testid="tenants-search-btn" className={btnPrimary}>
            搜索
          </button>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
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
        <LoadingBlock label="正在加载租户列表…" />
      ) : error && !data ? (
        <ErrorBlock message={error} onRetry={() => void load()} />
      ) : data ? (
        <Card>
          {data.items.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                icon={<BuildingIcon className="h-10 w-10" />}
                title={hasFilters ? '没有符合条件的租户' : '还没有租户'}
                description={
                  hasFilters
                    ? '试试调整搜索关键词或筛选条件。'
                    : '新店铺通过 /signup 注册后会显示在这里。'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 text-xs text-zinc-500">
                    <th className="px-4 py-3 font-medium sm:px-5">店铺</th>
                    <th className="px-3 py-3 font-medium">店长邮箱</th>
                    <th className="px-3 py-3 font-medium">套餐</th>
                    <th className="px-3 py-3 font-medium">状态</th>
                    <th className="px-3 py-3 font-medium">子域名路由</th>
                    <th className="px-3 py-3 font-medium">到期</th>
                    <th className="px-3 py-3 font-medium">技师</th>
                    <th className="px-3 py-3 font-medium">创建时间</th>
                    <th className="px-4 py-3 font-medium sm:px-5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.items.map((t) => {
                    const exp = expiryInfo(t);
                    return (
                      <tr
                        key={t.id}
                        data-testid={`tenant-row-${t.slug}`}
                        className="transition hover:bg-zinc-50/70"
                      >
                        <td className="px-4 py-3 sm:px-5">
                          <Link
                            to={`/tenants/${t.id}`}
                            className="font-medium text-zinc-900 hover:text-indigo-700"
                          >
                            {t.name}
                          </Link>
                          <p className="mt-0.5 font-mono text-xs text-zinc-500">{t.slug}</p>
                        </td>
                        <td className="px-3 py-3 text-xs text-zinc-600">
                          {t.owner_email ?? '—'}
                        </td>
                        <td className="px-3 py-3">
                          <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
                            {t.plan}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <TenantStatusBadge status={t.status} />
                        </td>
                        <td className="px-3 py-3">
                          <RouteStatusBadge status={t.route_status} error={t.route_error} />
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-xs text-zinc-700">{exp.date}</p>
                          {exp.hint ? (
                            <p className={`mt-0.5 text-[11px] ${exp.tone}`}>{exp.hint}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-zinc-700">{t.staff_count}</td>
                        <td className="px-3 py-3 text-xs text-zinc-500">
                          {formatDateTime(t.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right sm:px-5">
                          <Link
                            to={`/tenants/${t.id}`}
                            className="text-xs font-medium text-indigo-600 transition hover:underline"
                          >
                            详情 →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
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
