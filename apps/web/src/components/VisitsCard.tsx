import type { AppVisitsDay, AppVisitsResponse } from '../types';
import { MobileCard, SkeletonBlock } from './MobileUI';

const CHART_W = 300;
const CHART_H = 96;
const PAD_X = 4;
const PAD_TOP = 8;
const PAD_BOTTOM = 18;

function shortDate(date: string): string {
  return date.slice(5);
}

function TrendChart({ days }: { days: AppVisitsDay[] }) {
  const max = Math.max(1, ...days.map((day) => Math.max(day.home_view, day.detail_view)));
  const plotW = CHART_W - PAD_X * 2;
  const plotH = CHART_H - PAD_TOP - PAD_BOTTOM;
  const slot = plotW / Math.max(1, days.length);
  const barW = Math.max(2, Math.min(6, slot * 0.28));
  const baseY = PAD_TOP + plotH;
  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      className="mt-2 h-24 w-full"
      role="img"
      aria-label="近 15 天访问趋势"
      data-testid="visits-trend"
    >
      <line x1={PAD_X} y1={baseY} x2={CHART_W - PAD_X} y2={baseY} stroke="#e4e4e7" strokeWidth="1" />
      {days.map((day, index) => {
        const x = PAD_X + slot * index + slot / 2;
        const homeH = day.home_view > 0 ? Math.max(1, (day.home_view / max) * plotH) : 0;
        const detailH = day.detail_view > 0 ? Math.max(1, (day.detail_view / max) * plotH) : 0;
        return (
          <g key={day.date} data-date={day.date}>
            <title>{`${day.date} 访问 ${day.home_view} / 详情 ${day.detail_view} / 访客 ${day.uv}`}</title>
            <rect
              x={x - barW - 0.5}
              y={baseY - homeH}
              width={barW}
              height={homeH}
              rx={1}
              fill="#10b981"
            />
            <rect
              x={x + 0.5}
              y={baseY - detailH}
              width={barW}
              height={detailH}
              rx={1}
              fill="#f59e0b"
            />
          </g>
        );
      })}
      {days.length > 0 ? (
        <>
          <text x={PAD_X} y={CHART_H - 4} fontSize="8" fill="#a1a1aa">
            {shortDate(days[0].date)}
          </text>
          <text
            x={CHART_W - PAD_X}
            y={CHART_H - 4}
            fontSize="8"
            fill="#a1a1aa"
            textAnchor="end"
          >
            {shortDate(days[days.length - 1].date)}
          </text>
        </>
      ) : null}
    </svg>
  );
}

export function VisitsCard({
  data,
  loading,
  error,
  onRetry,
}: {
  data: AppVisitsResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <MobileCard data-testid="visits-card" className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-zinc-900">访问数据</h2>
          <p className="mt-0.5 text-xs leading-5 text-zinc-500">客人打开相册和查看技师详情</p>
        </div>
        <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500">
          近 15 天
        </span>
      </div>

      {loading && !data ? (
        <div className="mt-4 space-y-3" data-testid="visits-loading">
          <div className="grid grid-cols-3 gap-2">
            <SkeletonBlock className="h-16" />
            <SkeletonBlock className="h-16" />
            <SkeletonBlock className="h-16" />
          </div>
          <SkeletonBlock className="h-24" />
        </div>
      ) : error && !data ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/60 px-3 py-2.5 text-xs text-red-700">
          <span>访问数据暂时无法加载</span>
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 rounded-lg border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700"
          >
            重试
          </button>
        </div>
      ) : data ? (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div
              className="rounded-xl bg-emerald-50 px-2 py-2.5 text-center"
              data-testid="visits-today-home"
            >
              <p className="text-xl font-bold leading-none tabular-nums text-emerald-700">
                {data.today.home_view}
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-emerald-800/70">今日访问</p>
            </div>
            <div
              className="rounded-xl bg-amber-50 px-2 py-2.5 text-center"
              data-testid="visits-today-detail"
            >
              <p className="text-xl font-bold leading-none tabular-nums text-amber-700">
                {data.today.detail_view}
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-amber-800/70">今日详情</p>
            </div>
            <div
              className="rounded-xl bg-zinc-50 px-2 py-2.5 text-center"
              data-testid="visits-total-all"
            >
              <p className="text-xl font-bold leading-none tabular-nums text-zinc-900">
                {data.total.all}
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-zinc-500">累计访问</p>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-3 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              访问
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              详情
            </span>
            <span className="ml-auto tabular-nums">
              累计 首页 {data.total.home_view} · 详情 {data.total.detail_view}
            </span>
          </div>

          <TrendChart days={data.trend} />

          <div className="mt-3 border-t border-zinc-100 pt-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-700">近 15 天技师详情 Top 10</h3>
              <span className="text-[11px] text-zinc-400">谁被看得最多</span>
            </div>
            {data.top_staff.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-400" data-testid="visits-top-empty">
                暂无技师详情访问
              </p>
            ) : (
              <ol className="mt-2 space-y-2" data-testid="visits-top-staff">
                {data.top_staff.map((item, index) => {
                  const maxViews = data.top_staff[0]?.views || 1;
                  const width = Math.max(4, Math.round((item.views / maxViews) * 100));
                  return (
                    <li
                      key={item.staff_id}
                      className="flex items-center gap-2"
                      data-testid="visits-top-row"
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          index < 3
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-zinc-100 text-zinc-500'
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="w-9 shrink-0 truncate rounded-md bg-zinc-100 px-1 py-0.5 text-center font-mono text-[10px] font-medium text-zinc-600">
                        {item.code || '—'}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-800">
                        {item.name?.trim() || '未命名'}
                      </span>
                      <span className="relative hidden h-1.5 w-16 overflow-hidden rounded-full bg-zinc-100 sm:block">
                        <span
                          className="absolute inset-y-0 left-0 rounded-full bg-amber-400"
                          style={{ width: `${width}%` }}
                        />
                      </span>
                      <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums text-zinc-700">
                        {item.views}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </>
      ) : null}
    </MobileCard>
  );
}
