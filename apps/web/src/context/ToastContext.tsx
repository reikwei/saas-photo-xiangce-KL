import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, XIcon } from '../components/Icons';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (kind: ToastKind, message: string) => {
      const id = nextId.current++;
      setToasts((prev) => [...prev.slice(-2), { id, kind, message }]);
      window.setTimeout(() => remove(id), kind === 'error' ? 5500 : 3800);
    },
    [remove],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => push('success', message),
      error: (message) => push('error', message),
      info: (message) => push('info', message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-[100] mx-auto flex w-full max-w-[480px] flex-col items-stretch gap-2 px-3 pt-[calc(4.75rem+env(safe-area-inset-top))] sm:inset-x-auto sm:left-auto sm:right-4 sm:top-4 sm:w-auto sm:max-w-none sm:items-end sm:px-0 sm:pt-4"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl border px-4 py-3.5 text-[15px] font-medium shadow-xl animate-slide-in-right ${
              t.kind === 'success'
                ? 'border-red-700 bg-red-600 text-white shadow-red-900/25'
                : t.kind === 'error'
                  ? 'border-red-200 bg-white text-red-900'
                  : 'border-zinc-200 bg-white text-zinc-800'
            }`}
          >
            <span className="shrink-0">
              {t.kind === 'success' ? (
                <CheckCircle2 className="h-5.5 w-5.5 text-white" />
              ) : t.kind === 'error' ? (
                <AlertCircle className="h-5 w-5 text-red-600" />
              ) : (
                <Info className="h-5 w-5 text-sky-600" />
              )}
            </span>
            <span className="flex-1 leading-6 break-words">{t.message}</span>
            <button
              type="button"
              onClick={() => remove(t.id)}
              className={`shrink-0 rounded-md p-0.5 transition ${
                t.kind === 'success'
                  ? 'text-white/80 hover:bg-white/15 hover:text-white'
                  : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
              }`}
              aria-label="关闭提示"
            >
              <XIcon className="h-4.5 w-4.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
