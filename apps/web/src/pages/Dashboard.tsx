import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { effectiveStatus, formatDate, PLAN_NAMES, remainingMinutes, todayLabel } from '../lib/format';
import { useNow } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type {
  AppShopResponse,
  AppStaffItem,
  AppStaffListResponse,
  AppVisitsResponse,
  AppZoneListResponse,
} from '../types';
import { StaffStatusControl } from '../components/StaffStatusControl';
import { StatusBadge } from '../components/StatusBadge';
import { VisitsCard } from '../components/VisitsCard';
import {
  CheckIcon,
  RefreshIcon,
  UsersIcon,
} from '../components/Icons';
import {
  MobileCard,
  MobileEmpty,
  MobileError,
  PageSkeleton,
} from '../components/MobileUI';
import { ProgressBar, Spinner } from '../components/UI';

interface DashboardData {
  staff: AppStaffListResponse;
  zones: AppZoneListResponse;
  shop: AppShopResponse;
}

export function DashboardPage() {
  const { readOnly } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  useNow(15000);
  const now = Date.now();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [visits, setVisits] = useState<AppVisitsResponse | null>(null);
  const [visitsLoading, setVisitsLoading] = useState(true);
  const [visitsError, setVisitsError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [staff, zones, shop] = await Promise.all([
        api.get<AppStaffListResponse>('/api/app/staff'),
        api.get<AppZoneListResponse>('/api/app/zones'),
        api.get<AppShopResponse>('/api/app/shop'),
      ]);
      setData({ staff, zones, shop });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadVisits = useCallback(async (silent = false) => {
    if (!silent) setVisitsLoading(true);
    setVisitsError(null);
    try {
      const res = await api.get<AppVisitsResponse>('/api/app/visits');
      setVisits(res);
    } catch (err) {
      setVisitsError(errorMessage(err));
    } finally {
      setVisitsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadVisits();
  }, [load, loadVisits]);

  const activeStaff = useMemo(
    () => (data ? data.staff.items.filter((s) => s.active === 1) : []),
    [data],
  );

  const stats = useMemo(() => {
    let onDuty = 0;
    let busy = 0;
    let free = 0;
    let wait = 0;
    let off = 0;
    for (const s of activeStaff) {
      const eff = effectiveStatus(s, now);
      if (eff !== 'off') onDuty++;
      if (eff === 'busy') busy++;
      else if (eff === 'free') free++;
      else if (eff === 'wait') wait++;
      else if (eff === 'off') off++;
    }
    return { onDuty, busy, free, wait, off };
  }, [activeStaff, now]);

  const handleStaffUpdated = useCallback((updated: AppStaffItem) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            staff: {
              ...prev.staff,
              items: prev.staff.items.map((s) => (s.id === updated.id ? updated : s)),
            },
          }
        : prev,
    );
  }, []);

  const handleResetFree = async () => {
    const ok = await confirm({
      title: '全部设为空闲？',
      message: '将把所有「上钟」和「等待」中的技师重置为空闲状态，此操作不可撤销。',
      confirmText: '全部空闲',
    });
    if (!ok) return;
    setResetting(true);
    try {
      const res = await api.post<{ ok: boolean; updated: number }>('/api/app/staff/reset-free');
      toast.success(res.updated > 0 ? `已将 ${res.updated} 位技师设为空闲` : '当前没有需要重置的技师');
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-xs text-zinc-500">{todayLabel(now)}</p>
        </div>
        <PageSkeleton stats cards={3} />
      </div>
    );
  }

  if (error && !data) {
    return <MobileError message={error} onRetry={() => void load()} />;
  }

  if (!data) return null;

  const { shop, zones } = data;
  const tenant = shop.tenant;
  const planName = PLAN_NAMES[tenant.plan] ?? tenant.plan;
  const planExpiry =
    tenant.status === 'trial' ? (tenant.trial_ends_at ?? tenant.period_ends_at) : tenant.period_ends_at;
  const shopDone = Boolean(shop.shop.shop_name && shop.shop.whatsapp && shop.shop.address);
  const zonesDone = zones.items.length > 0;
  const staffDone = activeStaff.length > 0;
  const photoCount = data.staff.items.reduce(
    (sum, s) => sum + s.media.filter((m) => m.type === 'image').length,
    0,
  );
  const photoDone = photoCount > 0;
  const checklist = [
    {
      key: 'shop',
      title: '填写店铺信息',
      desc: '写上店名、地址和 WhatsApp，客人才能联系你',
      action: '去填写',
      done: shopDone,
      to: '/shop',
    },
    {
      key: 'zones',
      title: '添加分区',
      desc: '比如 中式按摩、足疗，客人按分区找技师',
      action: '去添加',
      done: zonesDone,
      to: '/zones',
    },
    {
      key: 'staff',
      title: '添加技师',
      desc: '把店里的技师加进来，写上姓名、编号和分区',
      action: '去添加',
      done: staffDone,
      to: '/staff',
    },
    {
      key: 'photo',
      title: '上传技师照片',
      desc: '给技师上传至少 1 张照片，客人才会来预约',
      action: '去上传',
      done: photoDone,
      to: activeStaff[0] ? `/staff/${activeStaff[0].id}` : '/staff',
    },
  ];
  const completed = checklist.filter((c) => c.done).length;
  const nextKey = checklist.find((c) => !c.done)?.key;
  const hasBusyOrWait = stats.busy + stats.wait > 0;

  const statCards = [
    { key: 'onDuty', label: '在岗', value: stats.onDuty, valueClass: 'text-zinc-900' },
    { key: 'busy', label: '上钟', value: stats.busy, valueClass: 'text-red-600' },
    { key: 'free', label: '空闲', value: stats.free, valueClass: 'text-emerald-600' },
    { key: 'wait', label: '等待', value: stats.wait, valueClass: 'text-amber-600' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">{todayLabel(now)}</p>
        <button
          type="button"
          onClick={() => {
            void load(true);
            void loadVisits(true);
          }}
          disabled={loading || visitsLoading}
          data-testid="dashboard-refresh"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition active:bg-zinc-100 disabled:opacity-50"
        >
          {loading ? <Spinner className="h-3.5 w-3.5" /> : <RefreshIcon className="h-3.5 w-3.5" />}
          刷新
        </button>
      </div>

      <MobileCard className="p-4" data-testid="dashboard-plan-card">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-500">当前套餐</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="text-[15px] font-semibold text-zinc-900" data-testid="dashboard-plan-name">
                {planName}
                {tenant.status === 'trial' ? '（试用中）' : ''}
              </p>
              <p className="text-xs text-zinc-500" data-testid="dashboard-plan-expiry">
                到期：{formatDate(planExpiry)}
              </p>
            </div>
          </div>
          <Link
            to="/billing"
            data-testid="dashboard-plan-detail"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 transition active:bg-zinc-100"
          >
            详情
          </Link>
        </div>
      </MobileCard>

      <div className="grid grid-cols-4 gap-2">
        {statCards.map((card) => (
          <div
            key={card.key}
            data-testid={`stat-${card.key}`}
            className="rounded-2xl border border-zinc-200 bg-white px-2 py-3 text-center shadow-sm"
          >
            <p className={`text-2xl font-bold leading-none tabular-nums ${card.valueClass}`}>
              {card.value}
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-zinc-500">{card.label}</p>
          </div>
        ))}
      </div>

      {completed < checklist.length ? (
        <MobileCard
          data-testid="newbie-guide"
          className="overflow-hidden border-emerald-200"
        >
          <div className="border-b border-emerald-100 bg-emerald-50/70 px-4 py-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-zinc-900">新手指引</h2>
                <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                  还差 {checklist.length - completed} 步，相册就能上线
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-emerald-700 shadow-sm">
                已完成 {completed}/{checklist.length}
              </span>
            </div>
            <ProgressBar value={completed} max={checklist.length} className="mt-3" />
          </div>
          <ol className="divide-y divide-zinc-100">
            {checklist.map((item, index) => {
              const isNext = item.key === nextKey;
              return (
                <li
                  key={item.key}
                  data-testid={`guide-step-${item.key}`}
                  data-state={item.done ? 'done' : isNext ? 'next' : 'todo'}
                >
                  <Link
                    to={item.to}
                    data-testid={`guide-action-${item.key}`}
                    className={`flex items-center gap-3 px-4 py-3.5 transition active:bg-zinc-50 ${
                      isNext
                        ? 'bg-emerald-50/80 ring-1 ring-inset ring-emerald-200 active:bg-emerald-100/80'
                        : ''
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                        item.done
                          ? 'bg-emerald-100 text-emerald-600'
                          : isNext
                            ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                            : 'bg-zinc-100 text-zinc-500'
                      }`}
                    >
                      {item.done ? (
                        <CheckIcon className="h-4 w-4" strokeWidth={2.5} />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p
                          className={`text-sm font-semibold ${
                            item.done ? 'text-zinc-500' : 'text-zinc-900'
                          }`}
                        >
                          {item.title}
                        </p>
                        {isNext ? (
                          <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                            下一步
                          </span>
                        ) : item.done ? (
                          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-700">
                            已完成
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs leading-5 text-zinc-500">{item.desc}</p>
                    </div>
                    <span
                      data-testid={`guide-btn-${item.key}`}
                      className={`inline-flex shrink-0 items-center justify-center rounded-xl ${
                        isNext
                          ? 'h-12 bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm shadow-emerald-600/25'
                          : item.done
                            ? 'h-11 border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-500'
                            : 'h-11 border border-emerald-200 bg-white px-3.5 text-sm font-semibold text-emerald-700'
                      }`}
                    >
                      {item.done ? '查看' : item.action}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </MobileCard>
      ) : null}

      <VisitsCard
        data={visits}
        loading={visitsLoading}
        error={visitsError}
        onRetry={() => void loadVisits()}
      />

      <MobileCard>
        <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-zinc-900">技师快捷状态</h2>
          </div>
          <button
            type="button"
            onClick={() => void handleResetFree()}
            data-testid="reset-free-btn"
            disabled={readOnly || resetting || !hasBusyOrWait}
            title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition active:bg-zinc-100 disabled:opacity-40"
          >
            {resetting ? <Spinner className="h-3.5 w-3.5" /> : <RefreshIcon className="h-3.5 w-3.5" />}
            全部空闲
          </button>
        </div>
        <div className="space-y-2.5 p-3">
          {activeStaff.length === 0 ? (
            <MobileEmpty
              icon={<UsersIcon className="h-9 w-9" />}
              title="还没有在岗技师"
              description="添加第一位技师后，就可以在这里快捷切换状态。"
              action={
                <Link
                  to="/staff/new"
                  className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-emerald-600 text-sm font-semibold text-white"
                >
                  去新增技师
                </Link>
              }
            />
          ) : (
            activeStaff.map((staff) => {
              const eff = effectiveStatus(staff, now);
              const remaining = eff === 'busy' ? remainingMinutes(staff.end_time, now) : null;
              return (
                <div
                  key={staff.id}
                  data-testid="quick-staff-card"
                  data-staff-id={staff.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
                          {staff.code}
                        </span>
                        <Link
                          to={`/staff/${staff.id}`}
                          className="truncate text-[15px] font-semibold text-zinc-900"
                        >
                          {staff.name?.trim() || '未命名'}
                        </Link>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {staff.zone_name || '未分区'}
                        {staff.outcall ? ' · 可外出' : ''}
                      </p>
                    </div>
                    <StatusBadge status={eff} remaining={remaining} size="sm" />
                  </div>
                  <div className="mt-3">
                    <StaffStatusControl staff={staff} onUpdated={handleStaffUpdated} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </MobileCard>
    </div>
  );
}
