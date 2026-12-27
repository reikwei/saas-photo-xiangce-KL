import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { effectiveStatus, remainingMinutes } from '../lib/format';
import { useNow } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type { AppStaffItem, AppStaffListResponse } from '../types';
import { StaffStatusControl } from '../components/StaffStatusControl';
import { StatusBadge } from '../components/StatusBadge';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  EditIcon,
  ImageIcon,
  PlusIcon,
  TrashIcon,
  UsersIcon,
  VideoIcon,
} from '../components/Icons';
import {
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  Spinner,
} from '../components/UI';

type Tab = 'active' | 'inactive';

export function StaffListPage() {
  const { readOnly } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  useNow(15000);
  const now = Date.now();
  const [data, setData] = useState<AppStaffListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('active');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sorting, setSorting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AppStaffListResponse>('/api/app/staff');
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

  const activeList = useMemo(
    () =>
      (data?.items ?? [])
        .filter((s) => s.active === 1)
        .slice()
        .sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code)),
    [data],
  );
  const inactiveList = useMemo(
    () =>
      (data?.items ?? [])
        .filter((s) => s.active !== 1)
        .slice()
        .sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code)),
    [data],
  );

  const handleUpdated = useCallback((updated: AppStaffItem) => {
    setData((prev) =>
      prev
        ? { ...prev, items: prev.items.map((s) => (s.id === updated.id ? updated : s)) }
        : prev,
    );
  }, []);

  const handleMove = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= activeList.length) return;
    const reordered = activeList.slice();
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const changes = reordered
      .map((s, i) => ({ id: s.id, sort: i, prev: s.sort }))
      .filter((c) => c.prev !== c.sort);
    if (changes.length === 0) return;
    setSorting(true);
    try {
      await Promise.all(changes.map((c) => api.patch(`/api/app/staff/${c.id}`, { sort: c.sort })));
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
      await load(true);
    } finally {
      setSorting(false);
    }
  };

  const handleRemove = async (staff: AppStaffItem) => {
    const name = staff.name?.trim() || staff.code;
    const ok = await confirm({
      title: `下架「${name}」？`,
      message: '下架后该技师将不再显示在公开相册中，已上传的照片和视频会保留，可随时重新上架。',
      confirmText: '确认下架',
      danger: true,
    });
    if (!ok) return;
    setBusyId(staff.id);
    try {
      await api.delete(`/api/app/staff/${staff.id}`);
      toast.success(`已下架 ${name}`);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (staff: AppStaffItem) => {
    const name = staff.name?.trim() || staff.code;
    setBusyId(staff.id);
    try {
      await api.patch(`/api/app/staff/${staff.id}`, { active: 1 });
      toast.success(`已重新上架 ${name}`);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) {
    return (
      <>
        <PageHeader title="技师管理" description="管理技师资料、状态与展示顺序" />
        <LoadingBlock label="正在加载技师列表…" />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title="技师管理" description="管理技师资料、状态与展示顺序" />
        <ErrorBlock message={error} onRetry={() => void load()} />
      </>
    );
  }

  if (!data) return null;

  const { quota } = data;
  const quotaFull = quota.staff_count >= quota.staff_max;
  const list = tab === 'active' ? activeList : inactiveList;
  const quotaTone = quotaFull ? 'red' : quota.staff_count / quota.staff_max >= 0.8 ? 'amber' : 'emerald';

  return (
    <>
      <PageHeader
        title="技师管理"
        description="管理技师资料、状态与展示顺序"
        actions={
          readOnly || quotaFull ? (
            <button
              type="button"
              disabled
              title={readOnly ? '只读模式：店铺已停用或到期' : '技师数量已达套餐上限'}
              className={btnPrimary}
            >
              <PlusIcon className="h-4 w-4" />
              新增技师
            </button>
          ) : (
            <Link to="/staff/new" className={btnPrimary}>
              <PlusIcon className="h-4 w-4" />
              新增技师
            </Link>
          )
        }
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-zinc-700">技师配额</span>
          <span className="tabular-nums text-zinc-500">
            <strong className={quotaFull ? 'text-red-600' : 'text-zinc-900'}>
              {quota.staff_count}
            </strong>{' '}
            / {quota.staff_max} 位在岗技师
          </span>
        </div>
        <ProgressBar
          value={quota.staff_count}
          max={quota.staff_max}
          tone={quotaTone}
          className="mt-2.5"
        />
        {quotaFull ? (
          <p className="mt-2 text-xs text-red-600">
            已达当前套餐上限，请下架部分技师或升级套餐后再新增。
          </p>
        ) : null}
      </Card>

      <div className="mb-4 flex items-center gap-1.5 rounded-xl bg-zinc-100 p-1">
        {(
          [
            { key: 'active', label: '在岗技师', count: activeList.length },
            { key: 'inactive', label: '已下架', count: inactiveList.length },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition sm:flex-none ${
              tab === t.key
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            {t.label}
            <span className="ml-1.5 text-xs tabular-nums text-zinc-400">{t.count}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<UsersIcon className="h-10 w-10" />}
          title={tab === 'active' ? '还没有在岗技师' : '没有已下架的技师'}
          description={
            tab === 'active'
              ? '新增技师后，可以设置编号、分区、简介并上传照片。'
              : '下架的技师会出现在这里，可随时重新上架。'
          }
          action={
            tab === 'active' && !readOnly && !quotaFull ? (
              <Link to="/staff/new" className={btnPrimary}>
                <PlusIcon className="h-4 w-4" />
                新增技师
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {list.map((staff, index) => {
            const eff = effectiveStatus(staff, now);
            const remaining = eff === 'busy' ? remainingMinutes(staff.end_time, now) : null;
            const name = staff.name?.trim() || '未命名';
            const photoCount = staff.media.filter((m) => m.type === 'image').length;
            const videoCount = staff.media.filter((m) => m.type === 'video').length;
            const rowBusy = busyId === staff.id;
            return (
              <div
                key={staff.id}
                data-testid="staff-row"
                data-staff-id={staff.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:border-zinc-300"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
                        {staff.code}
                      </span>
                      <Link
                        to={`/staff/${staff.id}`}
                        className="truncate text-sm font-semibold text-zinc-900 hover:text-emerald-700"
                      >
                        {name}
                      </Link>
                      {staff.outcall ? (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 ring-1 ring-inset ring-sky-600/15">
                          可外出
                        </span>
                      ) : null}
                      {staff.active !== 1 ? (
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                          已下架
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                      <span>{staff.zone_name || '未分区'}</span>
                      <span className="inline-flex items-center gap-1">
                        <ImageIcon className="h-3.5 w-3.5" />
                        {photoCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <VideoIcon className="h-3.5 w-3.5" />
                        {videoCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {staff.active === 1 ? (
                      <StatusBadge status={eff} remaining={remaining} />
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-500">
                        未展示
                      </span>
                    )}
                  </div>

                  {staff.active === 1 ? (
                    <div className="shrink-0 lg:w-64">
                      <StaffStatusControl staff={staff} onUpdated={handleUpdated} compact />
                    </div>
                  ) : null}

                  <div className="flex shrink-0 flex-wrap items-center gap-1 lg:justify-end">
                    {staff.active === 1 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleMove(index, -1)}
                          disabled={readOnly || sorting || index === 0}
                          title="上移"
                          data-testid="move-up"
                          aria-label="上移"
                          className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-800 disabled:opacity-30"
                        >
                          <ChevronUpIcon className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMove(index, 1)}
                          disabled={readOnly || sorting || index === activeList.length - 1}
                          title="下移"
                          data-testid="move-down"
                          aria-label="下移"
                          className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-800 disabled:opacity-30"
                        >
                          <ChevronDownIcon className="h-4 w-4" />
                        </button>
                      </>
                    ) : null}
                    <Link
                      to={`/staff/${staff.id}`}
                      data-testid="staff-edit-link"
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
                    >
                      <EditIcon className="h-3.5 w-3.5" />
                      编辑
                    </Link>
                    {staff.active === 1 ? (
                      <button
                        type="button"
                        onClick={() => void handleRemove(staff)}
                        disabled={readOnly || rowBusy}
                        title={readOnly ? '只读模式：店铺已停用或到期' : '下架技师'}
                        data-testid="staff-remove-btn"
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-40"
                      >
                        {rowBusy ? <Spinner className="h-3.5 w-3.5" /> : <TrashIcon className="h-3.5 w-3.5" />}
                        下架
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRestore(staff)}
                        disabled={readOnly || rowBusy}
                        title={readOnly ? '只读模式：店铺已停用或到期' : '重新上架'}
                        data-testid="staff-restore-btn"
                        className={`${btnSecondary} px-2.5 py-1.5 text-xs`}
                      >
                        {rowBusy ? <Spinner className="h-3.5 w-3.5" /> : null}
                        重新上架
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
