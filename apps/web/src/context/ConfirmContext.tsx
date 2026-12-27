import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Modal } from '../components/Modal';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);

  const settle = useCallback((value: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    current?.resolve(value);
  }, []);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      pendingRef.current?.resolve(false);
      const next = { ...options, resolve };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={pending !== null}
        onClose={() => settle(false)}
        title={pending?.title ?? ''}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => settle(false)}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 text-base font-medium text-zinc-700 transition active:bg-zinc-50 sm:h-auto sm:flex-none sm:rounded-lg sm:py-2 sm:text-sm sm:hover:bg-zinc-50"
            >
              {pending?.cancelText ?? '取消'}
            </button>
            <button
              type="button"
              onClick={() => settle(true)}
              className={`inline-flex h-12 flex-1 items-center justify-center rounded-xl px-4 text-base font-medium text-white transition active:opacity-90 sm:h-auto sm:flex-none sm:rounded-lg sm:py-2 sm:text-sm ${
                pending?.danger
                  ? 'bg-red-600 sm:hover:bg-red-700'
                  : 'bg-emerald-600 sm:hover:bg-emerald-700'
              }`}
            >
              {pending?.confirmText ?? '确定'}
            </button>
          </>
        }
      >
        <p className="text-sm leading-6 text-zinc-600">{pending?.message}</p>
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used within ConfirmProvider');
  return ctx;
}
