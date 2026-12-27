import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import {
  effectiveStatus,
  remainingMinutes,
  todayLabel,
} from '../lib/format';
import { useNow } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type {
  AppShopResponse,
  AppStaffItem,
  AppStaffListResponse,
  AppZoneListResponse,
} from '../types';
import { StaffStatusControl } from '../components/StaffStatusControl';
import { StatusBadge } from '../components/StatusBadge';
import {
  AlertCircle,
  CheckCircle2,
  ClockIcon,
  RefreshIcon,
  UsersIcon,
} from '../components/Icons';
import {
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  Spinner,
} from '../components/UI';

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

  useEffect(() => {
    void load();
  }, [load]);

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
      <>
        <PageHeader title="今日概览" description={todayLabel(now)} />
        <LoadingBlock label="正在加载今日数据…" />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title="今日概览" description={todayLabel(now)} />
        <ErrorBlock message={error} onRetry={() => void load()} />
      </>
    );
  }

  if (!data) return null;

  const { shop, zones } = data;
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
      title: '店铺信息',
      desc: shopDone ? '店名、地址与 WhatsApp 已填写' : '补全店名、地址与 WhatsApp，方便顾客联系',
      done: shopDone,
      to: '/shop',
    },
    {
      key: 'zones',
      title: '分区',
      desc: zonesDone ? `已设置 ${zones.items.length} 个分区` : '至少添加一个分区，方便相册按区域筛选',
      done: zonesDone,
      to: '/zones',
    },
    {
      key: 'staff',
      title: '技师',
      desc: staffDone ? `已有 ${activeStaff.length} 位在岗技师` : '添加技师并设置编号、分区与简介',
      done: staffDone,
      to: '/staff',
    },
    {
      key: 'photo',
      title: '照片',
      desc: photoDone ? `已上传 ${photoCount} 张技师照片` : '为技师上传照片，相册才会更吸引顾客',
      done: photoDone,
      to: activeStaff[0] ? `/staff/${activeStaff[0].id}` : '/staff',
    },
  ];
  const completed = checklist.filter((c) => c.done).length;
  const hasBusyOrWait = stats.busy + stats.wait > 0;

  const statCards = [
    {
      label: '在岗',
      value: stats.onDuty,
      hint: `共 ${activeStaff.length} 位技师`,
      icon: <UsersIcon className="h-5 w-5" />,
      iconClass: 'bg-sky-50 text-sky-600',
    },
    {
      label: '上钟',
      value: stats.busy,
      hint: '正在服务中',
      icon: <ClockIcon className="h-5 w-5" />,
      iconClass: 'bg-red-50 text-red-600',
    },
    {
      label: '空闲',
      value: stats.free,
      hint: '可立即接待',
      icon: <CheckCircle2 className="h-5 w-5" />,
      iconClass: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: '等待',
      value: stats.wait,
      hint: '等待安排',
      icon: <AlertCircle className="h-5 w-5" />,
      iconClass: 'bg-amber-50 text-amber-600',
    },
  ];

  return (
    <>
      <PageHeader
        title="今日概览"
        description={todayLabel(now)}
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

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {statCards.map((card) => (
          <Card key={card.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.iconClass}`}>
                {card.icon}
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold tabular-nums text-zinc-900">{card.value}</p>
            <p className="mt-0.5 text-sm font-medium text-zinc-700">{card.label}</p>
            <p className="mt-0.5 text-xs text-zinc-400">{card.hint}</p>
          </Card>
        ))}
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">技师快捷状态</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                点击按钮直接切换状态；上钟可选时长，支持加钟与提前下钟
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleResetFree()}
              data-testid="reset-free-btn"
              disabled={readOnly || resetting || !hasBusyOrWait}
              title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
              className={btnSecondary}
            >
              {resetting ? <Spinner className="h-4 w-4" /> : <RefreshIcon className="h-4 w-4" />}
              全部空闲
            </button>
          </div>
          <div className="p-4 sm:p-5">
            {activeStaff.length === 0 ? (
              <EmptyState
                icon={<UsersIcon className="h-10 w-10" />}
                title="还没有在岗技师"
                description="添加第一位技师后，就可以在这里快捷切换状态。"
                action={
                  <Link to="/staff/new" className="text-sm font-medium text-emerald-600 hover:underline">
                    去新增技师 →
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {activeStaff.map((staff) => {
                  const eff = effectiveStatus(staff, now);
                  const remaining = eff === 'busy' ? remainingMinutes(staff.end_time, now) : null;
                  return (
                    <div
                      key={staff.id}
                      data-testid="quick-staff-card"
                      data-staff-id={staff.id}
                      className="rounded-xl border border-zinc-200 bg-white p-3.5 transition hover:border-zinc-300 hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
                              {staff.code}
                            </span>
                            <Link
                              to={`/staff/${staff.id}`}
                              className="truncate text-sm font-semibold text-zinc-900 hover:text-emerald-700"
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
                        <StaffStatusControl staff={staff} onUpdated={handleStaffUpdated} compact />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        <Card className="h-fit">
          <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">资料完善度</h2>
              <span className="text-xs font-semibold tabular-nums text-emerald-600">
                {completed} / {checklist.length}
              </span>
            </div>
            <ProgressBar value={completed} max={checklist.length} className="mt-3" />
          </div>
          <ul className="divide-y divide-zinc-100">
            {checklist.map((item) => (
              <li key={item.key} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                <span className="mt-0.5 shrink-0">
                  {item.done ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <span className="block h-5 w-5 rounded-full border-2 border-zinc-300" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-800">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-zinc-500">{item.desc}</p>
                </div>
                <Link
                  to={item.to}
                  className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-emerald-600 transition hover:bg-emerald-50"
                >
                  {item.done ? '查看' : '去完善'}
                </Link>
              </li>
            ))}
          </ul>
          {completed === checklist.length ? (
            <p className="border-t border-zinc-100 px-4 py-3 text-xs text-emerald-700 sm:px-5">
              资料已完善，相册已准备就绪。
            </p>
          ) : null}
        </Card>
      </div>
    </>
  );
}
