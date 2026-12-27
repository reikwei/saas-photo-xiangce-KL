import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type { AppZoneItem, AppZoneListResponse } from '../types';
import { EditIcon, PlusIcon, TrashIcon, ZonesIcon } from '../components/Icons';
import {
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  ErrorBlock,
  inputClass,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  Spinner,
} from '../components/UI';

export function ZonesPage() {
  const { readOnly } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<AppZoneListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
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

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (adding || readOnly) return;
    const name = newName.trim();
    if (!name) {
      toast.error('请输入分区名称');
      return;
    }
    if (name.length > 30) {
      toast.error('分区名称最多 30 个字符');
      return;
    }
    setAdding(true);
    try {
      const res = await api.post<{ zone: AppZoneItem }>('/api/app/zones', { name });
      setNewName('');
      toast.success(`已新增分区「${res.zone.name}」`);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (zone: AppZoneItem) => {
    setEditingId(zone.id);
    setEditName(zone.name);
  };

  const handleSaveEdit = async (zone: AppZoneItem) => {
    if (savingEdit || readOnly) return;
    const name = editName.trim();
    if (!name) {
      toast.error('分区名称不能为空');
      return;
    }
    if (name.length > 30) {
      toast.error('分区名称最多 30 个字符');
      return;
    }
    if (name === zone.name) {
      setEditingId(null);
      return;
    }
    setSavingEdit(true);
    try {
      await api.patch(`/api/app/zones/${zone.id}`, { name });
      setEditingId(null);
      toast.success(`已改名为「${name}」`);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (zone: AppZoneItem) => {
    const ok = await confirm({
      title: `删除分区「${zone.name}」？`,
      message:
        zone.staff_count > 0
          ? `该分区下有 ${zone.staff_count} 位在岗技师，删除后他们会变为「未分区」，可稍后在技师编辑中重新分配。`
          : '删除后不可恢复，确定要删除这个分区吗？',
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    setDeletingId(zone.id);
    try {
      await api.delete(`/api/app/zones/${zone.id}`);
      toast.success(`已删除分区「${zone.name}」`);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && !data) {
    return (
      <>
        <PageHeader title="分区管理" description="按区域给技师分组，相册顶部会显示分区筛选" />
        <LoadingBlock label="正在加载分区…" />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title="分区管理" description="按区域给技师分组，相册顶部会显示分区筛选" />
        <ErrorBlock message={error} onRetry={() => void load()} />
      </>
    );
  }

  if (!data) return null;

  const { items, quota } = data;
  const unlimited = quota.zone_max >= 999;
  const quotaFull = !unlimited && quota.zone_count >= quota.zone_max;

  return (
    <>
      <PageHeader
        title="分区管理"
        description="按区域给技师分组，相册顶部会显示分区筛选"
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-zinc-700">分区配额</span>
          <span className="tabular-nums text-zinc-500">
            <strong className={quotaFull ? 'text-red-600' : 'text-zinc-900'}>{quota.zone_count}</strong> /{' '}
            {unlimited ? '不限' : quota.zone_max} 个分区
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
          <p className="mt-2 text-xs text-red-600">分区数量已达当前套餐上限，请删除部分分区或升级套餐。</p>
        ) : null}
      </Card>

      <Card className="mb-4 p-4">
        <form onSubmit={handleAdd} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            maxLength={30}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="新分区名称，例如 B区"
            disabled={readOnly || quotaFull}
            className={inputClass}
            data-testid="zone-add-input"
            aria-label="新分区名称"
          />
          <button
            type="submit"
            disabled={readOnly || adding || quotaFull || !newName.trim()}
            title={readOnly ? '只读模式：店铺已停用或到期' : quotaFull ? '分区数量已达上限' : undefined}
            data-testid="zone-add-btn"
            className={`${btnPrimary} shrink-0`}
          >
            {adding ? <Spinner className="h-4 w-4" /> : <PlusIcon className="h-4 w-4" />}
            添加分区
          </button>
        </form>
        <p className="mt-2 text-xs text-zinc-400">分区名称最多 30 个字符；删除分区后，该分区技师会变为未分区。</p>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          icon={<ZonesIcon className="h-10 w-10" />}
          title="还没有分区"
          description="添加第一个分区（例如 A区），方便顾客在相册中按区域筛选技师。"
        />
      ) : (
        <Card>
          <ul className="divide-y divide-zinc-100">
            {items.map((zone) => {
              const isEditing = editingId === zone.id;
              const rowBusy = deletingId === zone.id;
              return (
                <li
                  key={zone.id}
                  data-testid="zone-row"
                  data-zone-id={zone.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  {isEditing ? (
                    <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        maxLength={30}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        disabled={savingEdit}
                        autoFocus
                        className={`${inputClass} sm:max-w-xs`}
                        data-testid="zone-edit-input"
                        aria-label="分区名称"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveEdit(zone);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(zone)}
                          disabled={savingEdit || !editName.trim()}
                          data-testid="zone-save-btn"
                          className={btnPrimary}
                        >
                          {savingEdit ? <Spinner className="h-4 w-4" /> : null}
                          保存
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          disabled={savingEdit}
                          className={btnSecondary}
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                          <ZonesIcon className="h-4.5 w-4.5" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-zinc-900">{zone.name}</p>
                          <p className="mt-0.5 text-xs text-zinc-500">{zone.staff_count} 位在岗技师</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(zone)}
                          disabled={readOnly || rowBusy}
                          title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
                          data-testid="zone-rename-btn"
                          className={`${btnSecondary} px-2.5 py-1.5 text-xs`}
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
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-40"
                        >
                          {rowBusy ? <Spinner className="h-3.5 w-3.5" /> : <TrashIcon className="h-3.5 w-3.5" />}
                          删除
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
