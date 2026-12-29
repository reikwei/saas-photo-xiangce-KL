import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type { AppZoneItem, AppZoneListResponse } from '../types';
import { Modal } from '../components/Modal';
import { EditIcon, PlusIcon, TrashIcon, ZonesIcon } from '../components/Icons';
import {
  FixedActionBar,
  mBtnPrimary,
  mBtnSecondary,
  mInput,
  MobileCard,
  MobileEmpty,
  MobileError,
  PageSkeleton,
  ReadOnlyNotice,
} from '../components/MobileUI';
import { ProgressBar, Spinner } from '../components/UI';

type SheetState = { mode: 'add' } | { mode: 'edit'; zone: AppZoneItem } | null;

export function ZonesPage() {
  const { readOnly } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<AppZoneListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<AppZoneListResponse>('/api/app/zones');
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

  const openAdd = () => {
    if (readOnly) return;
    setName('');
    setSheet({ mode: 'add' });
  };

  const openEdit = (zone: AppZoneItem) => {
    if (readOnly) return;
    setName(zone.name);
    setSheet({ mode: 'edit', zone });
  };

  const closeSheet = () => {
    if (saving) return;
    setSheet(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sheet || saving || readOnly) return;
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error(sheet.mode === 'add' ? '请输入分类名称' : '分类名称不能为空');
      return;
    }
    if (trimmed.length > 30) {
      toast.error('分类名称最多 30 个字符');
      return;
    }
    if (sheet.mode === 'edit' && trimmed === sheet.zone.name) {
      setSheet(null);
      return;
    }
    setSaving(true);
    try {
      if (sheet.mode === 'add') {
        const res = await api.post<{ zone: AppZoneItem }>('/api/app/zones', { name: trimmed });
        toast.success(`已新增分类「${res.zone.name}」`);
      } else {
        await api.patch(`/api/app/zones/${sheet.zone.id}`, { name: trimmed });
        toast.success(`已改名为「${trimmed}」`);
      }
      setSheet(null);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (zone: AppZoneItem) => {
    const ok = await confirm({
      title: `删除分类「${zone.name}」？`,
      message:
        zone.staff_count > 0
          ? `该分类下有 ${zone.staff_count} 位在岗技师，删除后他们会变为「未分类」，可稍后在技师编辑中重新分配。`
          : '删除后不可恢复，确定要删除这个分类吗？',
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    setDeletingId(zone.id);
    try {
      await api.delete(`/api/app/zones/${zone.id}`);
      toast.success(`已删除分类「${zone.name}」`);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && !data) {
    return <PageSkeleton cards={3} />;
  }

  if (error && !data) {
    return <MobileError message={error} onRetry={() => void load()} />;
  }

  if (!data) return null;

  const { items, quota } = data;
  const unlimited = quota.zone_max >= 999;
  const quotaFull = !unlimited && quota.zone_count >= quota.zone_max;

  return (
    <div className="space-y-3 pb-24">
      {readOnly ? (
        <ReadOnlyNotice>只读模式：店铺已停用或到期，无法修改分类。</ReadOnlyNotice>
      ) : null}

      <MobileCard className="p-3.5">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium text-zinc-700">分类配额</span>
          <span className="tabular-nums text-zinc-500">
            <strong className={quotaFull ? 'text-red-600' : 'text-zinc-900'}>{quota.zone_count}</strong> /{' '}
            {unlimited ? '不限' : quota.zone_max} 个分类
          </span>
        </div>
        {!unlimited ? (
          <ProgressBar
            value={quota.zone_count}
            max={quota.zone_max}
            tone={quotaFull ? 'red' : quota.zone_count / quota.zone_max >= 0.8 ? 'amber' : 'emerald'}
            className="mt-2.5"
          />
        ) : null}
        {quotaFull ? (
          <p className="mt-2 text-xs text-red-600">分类数量已达当前套餐上限，请删除部分分类或升级套餐。</p>
        ) : null}
      </MobileCard>

      {items.length === 0 ? (
        <MobileEmpty
          icon={<ZonesIcon className="h-10 w-10" />}
          title="还没有分类"
          description="添加第一个分类（例如 中式按摩、足疗），方便顾客在相册中按分类筛选技师。"
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((zone) => {
            const rowBusy = deletingId === zone.id;
            return (
              <div
                key={zone.id}
                data-testid="zone-row"
                data-zone-id={zone.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <ZonesIcon className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-zinc-900">{zone.name}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">{zone.staff_count} 位在岗技师</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(zone)}
                    disabled={readOnly || rowBusy}
                    title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
                    data-testid="zone-rename-btn"
                    className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition active:bg-zinc-100 disabled:opacity-40"
                  >
                    <EditIcon className="h-3.5 w-3.5" />
                    改名
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(zone)}
                    disabled={readOnly || rowBusy}
                    title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
                    data-testid="zone-delete-btn"
                    className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-red-200 bg-white px-3 text-xs font-medium text-red-600 transition active:bg-red-50 disabled:opacity-40"
                  >
                    {rowBusy ? <Spinner className="h-3.5 w-3.5" /> : <TrashIcon className="h-3.5 w-3.5" />}
                    删除
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <FixedActionBar>
        <button
          type="button"
          onClick={openAdd}
          disabled={readOnly || quotaFull}
          title={readOnly ? '只读模式：店铺已停用或到期' : quotaFull ? '分类数量已达上限' : undefined}
          data-testid="zone-open-add-btn"
          className={mBtnPrimary}
        >
          <PlusIcon className="h-5 w-5" />
          新增分类
        </button>
      </FixedActionBar>

      <Modal
        open={sheet !== null}
        onClose={closeSheet}
        title={sheet?.mode === 'edit' ? `改名 · ${sheet.zone.name}` : '新增分类'}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={closeSheet}
              disabled={saving}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 text-base font-medium text-zinc-700 transition active:bg-zinc-50 disabled:opacity-50 sm:h-auto sm:flex-none sm:rounded-lg sm:py-2 sm:text-sm"
            >
              取消
            </button>
            <button
              type="submit"
              form="zone-form"
              disabled={saving || !name.trim()}
              data-testid={sheet?.mode === 'edit' ? 'zone-save-btn' : 'zone-add-btn'}
              className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-base font-semibold text-white transition active:bg-emerald-700 disabled:opacity-50 sm:h-auto sm:flex-none sm:rounded-lg sm:py-2 sm:text-sm"
            >
              {saving ? <Spinner className="h-4 w-4" /> : null}
              {sheet?.mode === 'edit' ? '保存' : '添加分类'}
            </button>
          </>
        }
      >
        <form id="zone-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor="zone-name-input" className="mb-1.5 block text-sm font-medium text-zinc-700">
            分类名称
          </label>
          <input
            id="zone-name-input"
            type="text"
            maxLength={30}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如 足疗"
            autoFocus
            data-testid={sheet?.mode === 'edit' ? 'zone-edit-input' : 'zone-add-input'}
            aria-label="分类名称"
            className={mInput}
          />
          <p className="mt-2 text-xs text-zinc-400">分类名称最多 30 个字符；相册顶部会显示分类筛选。</p>
        </form>
      </Modal>
    </div>
  );
}
