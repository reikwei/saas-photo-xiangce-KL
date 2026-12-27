import { LEAD_STATUS_LABEL, ROUTE_STATUS_LABEL, TENANT_STATUS_LABEL } from '../lib/format';
import type { TenantRouteStatus, TenantStatus } from '../types';
import { ChevronDownIcon, ChevronUpIcon } from './Icons';

const tenantStatusClass: Record<TenantStatus, string> = {
  trial: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  suspended: 'bg-red-50 text-red-700 ring-red-600/20',
  cancelled: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20',
};

export function TenantStatusBadge({ status }: { status: TenantStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tenantStatusClass[status] ?? 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'}`}
    >
      {TENANT_STATUS_LABEL[status] ?? status}
    </span>
  );
}

const routeStatusClass: Record<TenantRouteStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  pending: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  failed: 'bg-red-50 text-red-700 ring-red-600/20',
};

export function RouteStatusBadge({
  status,
  error,
}: {
  status: TenantRouteStatus;
  error?: string | null;
}) {
  return (
    <span
      title={error || undefined}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${routeStatusClass[status] ?? 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'}`}
    >
      {ROUTE_STATUS_LABEL[status] ?? status}
    </span>
  );
}

const leadStatusClass: Record<string, string> = {
  new: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  contacted: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  converted: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  lost: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20',
};

export function LeadStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${leadStatusClass[status] ?? 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'}`}
    >
      {LEAD_STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function AuditDetail({ detail }: { detail: string | null }) {
  if (!detail) return <span className="text-zinc-400">—</span>;
  let pretty = detail;
  try {
    pretty = JSON.stringify(JSON.parse(detail), null, 2);
  } catch {
    // keep raw text when detail is not valid JSON
  }
  return (
    <details className="group">
      <summary className="cursor-pointer select-none text-xs font-medium text-indigo-600 hover:underline">
        查看详情
      </summary>
      <pre className="mt-1.5 max-h-60 max-w-md overflow-auto whitespace-pre-wrap break-all rounded-lg bg-zinc-50 p-2 font-mono text-[11px] leading-4 text-zinc-700">
        {pretty}
      </pre>
    </details>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize && page <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 px-4 py-3 text-xs text-zinc-500 sm:px-5">
      <span>
        共 {total} 条 · 第 {page} / {totalPages} 页
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="pagination-prev"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronUpIcon className="h-3.5 w-3.5 -rotate-90" />
          上一页
        </button>
        <button
          type="button"
          data-testid="pagination-next"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          下一页
          <ChevronDownIcon className="h-3.5 w-3.5 -rotate-90" />
        </button>
      </div>
    </div>
  );
}
