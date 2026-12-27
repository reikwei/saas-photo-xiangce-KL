import type { HTMLAttributes, ReactNode } from 'react';
import { AlertCircle } from './Icons';

export const mInput =
  'h-12 w-full rounded-xl border border-zinc-300 bg-white px-3.5 text-base text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-zinc-100 disabled:text-zinc-500';

export const mTextarea =
  'min-h-[104px] w-full resize-y rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-base leading-6 text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-zinc-100 disabled:text-zinc-500';

export const mBtnPrimary =
  'inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-base font-semibold text-white shadow-sm shadow-emerald-600/20 transition active:scale-[0.99] active:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50';

export const mBtnSecondary =
  'inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-base font-medium text-zinc-700 transition active:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50';

export const mBtnDanger =
  'inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-base font-semibold text-white shadow-sm transition active:scale-[0.99] active:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50';

export const mBtnSmall =
  'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition active:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40';

export const mBtnSmallDanger =
  'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 text-xs font-medium text-red-600 transition active:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40';

export const mCard = 'rounded-2xl border border-zinc-200 bg-white shadow-sm';

export function MobileCard({
  children,
  className = '',
  ...rest
}: {
  children: ReactNode;
  className?: string;
} & HTMLAttributes<HTMLElement>) {
  return (
    <section className={`${mCard} ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-zinc-900">{title}</h2>
        {description ? <p className="mt-0.5 text-xs leading-5 text-zinc-500">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function MobileSwitch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40"
    >
      <span
        className={`relative block h-7 w-12 rounded-full transition ${
          checked ? 'bg-emerald-600' : 'bg-zinc-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export function FixedActionBar({
  children,
  aboveTab = false,
}: {
  children: ReactNode;
  aboveTab?: boolean;
}) {
  return (
    <div
      className={`fixed inset-x-0 z-30 mx-auto w-full max-w-[480px] px-4 ${
        aboveTab
          ? 'bottom-[calc(60px+env(safe-area-inset-bottom)+0.75rem)]'
          : 'bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
      }`}
    >
      <div className="bg-gradient-to-t from-zinc-50 via-zinc-50/95 to-transparent pt-3">
        {children}
      </div>
    </div>
  );
}

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-zinc-200/80 ${className}`} />;
}

export function PageSkeleton({
  cards = 3,
  stats = false,
}: {
  cards?: number;
  stats?: boolean;
}) {
  return (
    <div className="space-y-3" data-testid="page-skeleton" aria-busy="true">
      {stats ? (
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonBlock key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : null}
      {Array.from({ length: cards }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-zinc-200 bg-white p-4">
          <div className="flex items-center gap-3">
            <SkeletonBlock className="h-10 w-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-1/2" />
              <SkeletonBlock className="h-3 w-1/3" />
            </div>
          </div>
          <SkeletonBlock className="mt-3 h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

export function MobileEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-white px-5 py-10 text-center">
      {icon ? <div className="mb-1 text-zinc-300">{icon}</div> : null}
      <p className="text-sm font-medium text-zinc-800">{title}</p>
      {description ? <p className="max-w-xs text-xs leading-5 text-zinc-500">{description}</p> : null}
      {action ? <div className="mt-2 w-full max-w-[220px]">{action}</div> : null}
    </div>
  );
}

export function MobileError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-red-200 bg-red-50/50 px-5 py-10 text-center">
      <AlertCircle className="h-7 w-7 text-red-500" />
      <p className="text-sm text-red-800">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-11 items-center justify-center rounded-xl border border-red-300 bg-white px-5 text-sm font-medium text-red-700 transition active:bg-red-50"
        >
          重新加载
        </button>
      ) : null}
    </div>
  );
}

export function ReadOnlyNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-5 text-red-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
      <span>{children}</span>
    </div>
  );
}
