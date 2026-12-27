import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { effectiveStatus, remainingMinutes, STAFF_STATUS_LABEL } from '../lib/format';
import { useNow } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AppStaffItem, StaffStatus } from '../types';
import { Modal } from './Modal';
import { Spinner } from './UI';
import { ClockIcon } from './Icons';

const STATUS_ORDER: StaffStatus[] = ['free', 'busy', 'wait', 'off'];

const activeStyles: Record<StaffStatus, string> = {
  free: 'border-emerald-500 bg-emerald-500 text-white shadow-sm shadow-emerald-600/20',
  busy: 'border-red-500 bg-red-500 text-white shadow-sm shadow-red-600/20',
  wait: 'border-amber-500 bg-amber-500 text-white shadow-sm shadow-amber-600/20',
  off: 'border-zinc-500 bg-zinc-500 text-white shadow-sm',
};

const PRESETS = [30, 45, 60, 90];

function staffName(staff: AppStaffItem): string {
  return staff.name?.trim() || staff.code;
}

export function StaffStatusControl({
  staff,
  onUpdated,
  compact = false,
}: {
  staff: AppStaffItem;
  onUpdated: (staff: AppStaffItem) => void;
  compact?: boolean;
}) {
  const { readOnly } = useAuth();
  const toast = useToast();
  useNow(15000);
  const now = Date.now();
  const [busyOpen, setBusyOpen] = useState(false);
  const [preset, setPreset] = useState<number | null>(30);
  const [custom, setCustom] = useState('');
  const [submitting, setSubmitting] = useState<string | null>(null);

  useEffect(() => {
    if (readOnly) setBusyOpen(false);
  }, [readOnly]);

  const status = effectiveStatus(staff, now);
  const remaining = status === 'busy' ? remainingMinutes(staff.end_time, now) : null;
  const name = staffName(staff);
  const disabled = readOnly || submitting !== null;

  const applyStatus = async (
    next: StaffStatus,
    extra: { minutes?: number; add_minutes?: number } | undefined,
    successMsg: string,
    key: string,
  ) => {
    setSubmitting(key);
    try {
      const res = await api.post<{ staff: AppStaffItem }>(`/api/app/staff/${staff.id}/status`, {
        status: next,
        ...(extra ?? {}),
      });
      onUpdated(res.staff);
      toast.success(successMsg);
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setSubmitting(null);
    }
  };

  const handleClick = (next: StaffStatus) => {
    if (disabled) return;
    if (next === status && next !== 'busy') return;
    if (next === 'busy') {
      setPreset(30);
      setCustom('');
      setBusyOpen(true);
      return;
    }
    if (next === 'free') {
      void applyStatus('free', undefined, `${name} 已下钟，状态改为空闲`, 'free');
    } else if (next === 'wait') {
      void applyStatus('wait', undefined, `${name} 已设为等待`, 'wait');
    } else {
      void applyStatus('off', undefined, `${name} 已设为休息`, 'off');
    }
  };

  const customNumber = custom.trim() === '' ? null : Number(custom);
  const customValid =
    customNumber !== null && Number.isInteger(customNumber) && customNumber >= 1 && customNumber <= 600;
  const chosenMinutes = preset ?? (customValid ? customNumber : null);

  const confirmBusy = async () => {
    if (!chosenMinutes || readOnly) return;
    const ok = await applyStatus(
      'busy',
      { minutes: chosenMinutes },
      `${name} 已上钟 ${chosenMinutes} 分钟`,
      'busy',
    );
    if (ok) setBusyOpen(false);
  };

  return (
    <div className="space-y-2" data-testid="staff-status-control" data-staff-id={staff.id}>
      <div className="grid grid-cols-4 gap-1.5">
        {STATUS_ORDER.map((s) => {
          const active = status === s;
          return (
            <button
              key={s}
              type="button"
              disabled={disabled}
              title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
              onClick={() => handleClick(s)}
              data-status-btn={s}
              className={`inline-flex h-11 items-center justify-center gap-1 rounded-xl border text-sm font-semibold transition active:scale-[0.98] disabled:opacity-40 ${
                active
                  ? activeStyles[s]
                  : 'border-zinc-200 bg-white text-zinc-600 active:bg-zinc-100'
              } ${compact ? 'text-[13px]' : ''}`}
            >
              {submitting === s ? <Spinner className="h-3.5 w-3.5" /> : null}
              {STAFF_STATUS_LABEL[s]}
            </button>
          );
        })}
      </div>

      {status === 'busy' ? (
        <div className="space-y-2 rounded-xl bg-red-50/80 p-2.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600">
            <ClockIcon className="h-3.5 w-3.5" />
            上钟中 · {remaining && remaining > 0 ? `剩余 ${remaining} 分钟` : '即将到点'}
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                void applyStatus('busy', { add_minutes: 15 }, `${name} 已加钟 15 分钟`, 'add15')
              }
              data-add-minutes="15"
              className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-red-200 bg-white text-xs font-semibold text-red-700 transition active:bg-red-100 disabled:opacity-40"
            >
              {submitting === 'add15' ? <Spinner className="h-3.5 w-3.5" /> : null}
              加钟 +15
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                void applyStatus('busy', { add_minutes: 30 }, `${name} 已加钟 30 分钟`, 'add30')
              }
              data-add-minutes="30"
              className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-red-200 bg-white text-xs font-semibold text-red-700 transition active:bg-red-100 disabled:opacity-40"
            >
              {submitting === 'add30' ? <Spinner className="h-3.5 w-3.5" /> : null}
              加钟 +30
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => void applyStatus('free', undefined, `${name} 已提前下钟`, 'free')}
              data-testid="end-early-btn"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-600 transition active:bg-zinc-100 disabled:opacity-40"
            >
              提前下钟
            </button>
          </div>
        </div>
      ) : null}

      <Modal
        open={busyOpen}
        onClose={() => {
          if (submitting !== 'busy') setBusyOpen(false);
        }}
        title={`上钟时长 · ${name}`}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBusyOpen(false)}
              disabled={submitting === 'busy'}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 text-base font-medium text-zinc-700 transition active:bg-zinc-50 disabled:opacity-50 sm:h-auto sm:flex-none sm:rounded-lg sm:py-2 sm:text-sm"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void confirmBusy()}
              data-testid="busy-confirm-btn"
              disabled={!chosenMinutes || submitting === 'busy' || readOnly}
              className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 text-base font-semibold text-white transition active:bg-red-700 disabled:opacity-50 sm:h-auto sm:flex-none sm:rounded-lg sm:py-2 sm:text-sm"
            >
              {submitting === 'busy' ? <Spinner className="h-4 w-4" /> : null}
              开始上钟{chosenMinutes ? `（${chosenMinutes} 分钟）` : ''}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {status === 'busy' && remaining && remaining > 0 ? (
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">
              当前已上钟，剩余约 {remaining} 分钟。重新设置将从现在起重新计时。
            </p>
          ) : null}
          <div>
            <p className="mb-2 text-xs font-medium text-zinc-500">选择时长</p>
            <div className="grid grid-cols-4 gap-2">
              {PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setPreset(m);
                    setCustom('');
                  }}
                  className={`flex h-14 flex-col items-center justify-center rounded-2xl border text-base font-semibold transition active:scale-[0.98] ${
                    preset === m
                      ? 'border-red-500 bg-red-50 text-red-700 ring-2 ring-red-500/20'
                      : 'border-zinc-200 bg-white text-zinc-700 active:bg-zinc-50'
                  }`}
                >
                  {m}
                  <span className="text-[10px] font-normal text-zinc-400">分钟</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-500" htmlFor="custom-minutes">
              自定义分钟（1–600）
            </label>
            <div className="flex items-center gap-2">
              <input
                id="custom-minutes"
                type="number"
                min={1}
                max={600}
                inputMode="numeric"
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value);
                  if (e.target.value.trim() !== '') setPreset(null);
                }}
                placeholder="例如 120"
                className="h-12 w-full rounded-xl border border-zinc-300 bg-white px-3.5 text-base outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
              />
              <span className="shrink-0 text-sm text-zinc-500">分钟</span>
            </div>
            {custom.trim() !== '' && !customValid ? (
              <p className="mt-1.5 text-xs text-red-600">请输入 1–600 之间的整数分钟</p>
            ) : null}
          </div>
        </div>
      </Modal>
    </div>
  );
}
