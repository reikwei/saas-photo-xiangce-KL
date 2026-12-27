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
  SearchIcon,
  TrashIcon,
  UsersIcon,
  VideoIcon,
} from '../components/Icons';
import {
  FixedActionBar,
  mBtnPrimary,
  MobileCard,
  MobileEmpty,
  MobileError,
  PageSkeleton,
} from '../components/MobileUI';
import { ProgressBar, Spinner } from '../components/UI';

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
  const [query, setQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState<string>('');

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
  const zoneNames = useMemo(() => {
    const names = new Set<string>();
    for (const s of activeList) {
      if (s.zone_name) names.add(s.zone_name);
    }
    return Array.from(names);
  }, [activeList]);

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
    return <PageSkeleton cards={4} />;
  }

  if (error && !data) {
    return <MobileError message={error} onRetry={() => void load()} />;
  }

  if (!data) return null;

  const { quota } = data;
  const quotaFull = quota.staff_count >= quota.staff_max;
  const list = tab === 'active' ? activeList : inactiveList;
  const keyword = query.trim().toLowerCase();
  const filteredList = list.filter((staff) => {
    if (zoneFilter && staff.zone_name !== zoneFilter) return false;
    if (!keyword) return true;
    return (
      staff.code.toLowerCase().includes(keyword) ||
      (staff.name ?? '').toLowerCase().includes(keyword) ||
      (staff.zone_name ?? '').toLowerCase().includes(keyword)
    );
  });
  const hasFilter = keyword !== '' || zoneFilter !== '';
  const quotaTone = quotaFull ? 'red' : quota.staff_count / quota.staff_max >= 0.8 ? 'amber' : 'emerald';

  return (
    <div className="space-y-3 pb-20">
      <MobileCard className="p-3.5">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium text-zinc-700">技师配额</span>
          <span className="tabular-nums text-zinc-500">
            <strong className={quotaFull ? 'text-red-600' : 'text-zinc-900'}>
              {quota.staff_count}
            </strong>{' '}
            / {quota.staff_max} 位在岗
          </span>
        </div>
        <ProgressBar value={quota.staff_count} max={quota.staff_max} tone={quotaTone} className="mt-2.5" />
        {quotaFull ? (
          <p className="mt-2 text-xs text-red-600">
            已达当前套餐上限，请下架部分技师或升级套餐后再新增。
          </p>
        ) : null}
      </MobileCard>

      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索编号 / 姓名 / 分区"
          aria-label="搜索技师"
          data-testid="staff-search"
          className="h-11 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-3.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      {zoneNames.length > 1 ? (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {['', ...zoneNames].map((name) => {
            const active = zoneFilter === name;
            return (
              <button
                key={name || 'all'}
                type="button"
                onClick={() => setZoneFilter(name)}
                className={`inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-xs font-medium transition ${
                  active
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : 'border-zinc-200 bg-white text-zinc-600 active:bg-zinc-100'
                }`}
              >
                {name || '全部分区'}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-200/70 p-1">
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
            className={`inline-flex h-10 items-center justify-center rounded-lg px-3 text-sm font-medium transition ${
              tab === t.key ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 active:text-zinc-800'
            }`}
          >
            {t.label}
            <span className="ml-1.5 text-xs tabular-nums text-zinc-400">{t.count}</span>
          </button>
        ))}
      </div>

      {filteredList.length === 0 ? (
        hasFilter ? (
          <MobileEmpty
            icon={<SearchIcon className="h-9 w-9" />}
            title="没有匹配的技师"
            description="换个关键词或清除筛选试试。"
            action={
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setZoneFilter('');
                }}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-zinc-300 bg-white text-sm font-medium text-zinc-700"
              >
                清除筛选
              </button>
            }
          />
        ) : (
          <MobileEmpty
            icon={<UsersIcon className="h-10 w-10" />}
            title={tab === 'active' ? '还没有在岗技师' : '没有已下架的技师'}
            description={
              tab === 'active'
                ? '新增技师后，可以设置编号、分区、简介并上传照片。'
                : '下架的技师会出现在这里，可随时重新上架。'
            }
            action={
              tab === 'active' && !readOnly && !quotaFull ? (
                <Link to="/staff/new" className={mBtnPrimary}>
                  <PlusIcon className="h-4 w-4" />
                  新增技师
                </Link>
              ) : undefined
            }
          />
        )
      ) : (
        <div className="space-y-2.5">
          {filteredList.map((staff) => {
            const index = activeList.findIndex((s) => s.id === staff.id);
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
                className="rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
                        {staff.code}
                      </span>
                      <Link
                        to={`/staff/${staff.id}`}
                        className="truncate text-[15px] font-semibold text-zinc-900"
                      >
                        {name}
                      </Link>
                      {staff.outcall ? (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700 ring-1 ring-inset ring-sky-600/15">
                          可外出
                        </span>
                      ) : null}
                      {staff.active !== 1 ? (
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500">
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
                  <div className="shrink-0">
                    {staff.active === 1 ? (
                      <StatusBadge status={eff} remaining={remaining} size="sm" />
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-500">
                        未展示
                      </span>
                    )}
                  </div>
                </div>

                {staff.active === 1 ? (
                  <div className="mt-3">
                    <StaffStatusControl staff={staff} onUpdated={handleUpdated} compact />
                  </div>
                ) : null}

                <div className="mt-3 flex items-center gap-1.5 border-t border-zinc-100 pt-3">
                  {staff.active === 1 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleMove(index, -1)}
                        disabled={readOnly || sorting || index <= 0}
                        title="上移"
                        data-testid="move-up"
                        aria-label="上移"
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-500 transition active:bg-zinc-100 disabled:opacity-30"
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
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-500 transition active:bg-zinc-100 disabled:opacity-30"
                      >
                        <ChevronDownIcon className="h-4 w-4" />
                      </button>
                    </>
                  ) : null}
                  <Link
                    to={`/staff/${staff.id}`}
                    data-testid="staff-edit-link"
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-700 transition active:bg-zinc-100"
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
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white text-xs font-medium text-red-600 transition active:bg-red-50 disabled:opacity-40"
                    >
                      {rowBusy ? (
                        <Spinner className="h-3.5 w-3.5" />
                      ) : (
                        <TrashIcon className="h-3.5 w-3.5" />
                      )}
                      下架
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleRestore(staff)}
                      disabled={readOnly || rowBusy}
                      title={readOnly ? '只读模式：店铺已停用或到期' : '重新上架'}
                      data-testid="staff-restore-btn"
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-700 transition active:bg-zinc-100 disabled:opacity-40"
                    >
                      {rowBusy ? <Spinner className="h-3.5 w-3.5" /> : null}
                      重新上架
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <FixedActionBar aboveTab>
        {readOnly || quotaFull ? (
          <button
            type="button"
            disabled
            title={readOnly ? '只读模式：店铺已停用或到期' : '技师数量已达套餐上限'}
            data-testid="staff-add-btn"
            className={mBtnPrimary}
          >
            <PlusIcon className="h-5 w-5" />
            新增技师
          </button>
        ) : (
          <Link to="/staff/new" data-testid="staff-add-btn" className={mBtnPrimary}>
            <PlusIcon className="h-5 w-5" />
            新增技师
          </Link>
        )}
      </FixedActionBar>
    </div>
  );
}
