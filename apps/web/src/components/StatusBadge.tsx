import type { StaffStatus } from '../types';
import { STAFF_STATUS_LABEL } from '../lib/format';

const styles: Record<StaffStatus, string> = {
  free: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  busy: 'bg-red-50 text-red-700 ring-red-600/20',
  wait: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  off: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20',
};

const dots: Record<StaffStatus, string> = {
  free: 'bg-emerald-500',
  busy: 'bg-red-500',
  wait: 'bg-amber-500',
  off: 'bg-zinc-400',
};

export function StatusBadge({
  status,
  remaining,
  size = 'md',
}: {
  status: StaffStatus;
  remaining?: number | null;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium ring-1 ring-inset ${styles[status]} ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dots[status]}`} />
      {STAFF_STATUS_LABEL[status]}
      {status === 'busy' && typeof remaining === 'number' && remaining > 0 ? (
        <span className="font-normal opacity-80">· 剩 {remaining} 分钟</span>
      ) : null}
    </span>
  );
}
