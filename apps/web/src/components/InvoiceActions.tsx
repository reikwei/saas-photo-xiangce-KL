import { useState } from 'react';
import { ApiError, api, errorMessage } from '../lib/api';
import { CYCLE_LABEL, formatDate, formatMoney } from '../lib/format';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type {
  AdminInvoiceMarkPaidResponse,
  AdminInvoiceVoidResponse,
  InvoiceStatus,
} from '../types';
import { Modal } from './Modal';
import { inputClass, Spinner } from './UI';

const METHODS = [
  { value: 'bank_transfer', label: '银行转账（Bank Transfer）' },
  { value: 'duitnow', label: 'DuitNow' },
  { value: 'stripe', label: 'Stripe' },
  { value: 'cash', label: '现金' },
];

export interface InvoiceActionTarget {
  id: string;
  plan_id: string;
  cycle: string;
  amount: number;
  period_start: string;
  period_end: string;
  status: InvoiceStatus;
}

export function InvoiceActions({
  invoice,
  onChanged,
}: {
  invoice: InvoiceActionTarget;
  onChanged: () => void | Promise<void>;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState('bank_transfer');
  const [busy, setBusy] = useState<'paid' | 'void' | null>(null);

  if (invoice.status !== 'unpaid') {
    return <span className="text-xs text-zinc-400">—</span>;
  }

  const handleMarkPaid = async () => {
    if (busy) return;
    setBusy('paid');
    try {
      const res = await api.post<AdminInvoiceMarkPaidResponse>(
        `/api/admin/invoices/${invoice.id}/mark-paid`,
        { method },
      );
      setOpen(false);
      toast.success(
        `已标记已付，租户到期日已延长至 ${formatDate(res.tenant.period_ends_at)}`,
      );
      await onChanged();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_state') {
        setOpen(false);
        toast.error('发票状态已变更，请刷新后重试');
        await onChanged();
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setBusy(null);
    }
  };

  const handleVoid = async () => {
    if (busy) return;
    const ok = await confirm({
      title: '作废这张发票？',
      message: '作废后不可恢复，且不会延长租户有效期。',
      confirmText: '确认作废',
      danger: true,
    });
    if (!ok) return;
    setBusy('void');
    try {
      await api.post<AdminInvoiceVoidResponse>(`/api/admin/invoices/${invoice.id}/void`);
      toast.success('发票已作废');
      await onChanged();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_state') {
        toast.error('发票状态已变更，请刷新后重试');
        await onChanged();
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          data-testid={`invoice-mark-paid-${invoice.id}`}
          onClick={() => setOpen(true)}
          disabled={busy !== null}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy === 'paid' ? <Spinner className="h-3.5 w-3.5" /> : null}
          标记已付
        </button>
        <button
          type="button"
          data-testid={`invoice-void-${invoice.id}`}
          onClick={() => void handleVoid()}
          disabled={busy !== null}
          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          作废
        </button>
      </div>

      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title="标记发票已付"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={busy !== null}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="button"
              data-testid="mark-paid-confirm"
              onClick={() => void handleMarkPaid()}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {busy === 'paid' ? <Spinner className="h-4 w-4" /> : null}
              确认已付
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-zinc-50 px-3.5 py-3 text-sm text-zinc-700">
            <p>
              发票 <span className="font-mono text-xs">{invoice.id}</span>
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {CYCLE_LABEL[invoice.cycle] ?? invoice.cycle} · {formatMoney(invoice.amount)} ·{' '}
              {formatDate(invoice.period_start)} → {formatDate(invoice.period_end)}
            </p>
          </div>
          <div>
            <label htmlFor="mark-paid-method" className="mb-1.5 block text-sm font-medium text-zinc-700">
              付款方式
            </label>
            <select
              id="mark-paid-method"
              data-testid="mark-paid-method"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className={inputClass}
            >
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs leading-5 text-zinc-500">
            确认后将把发票标记为已付，并按发票周期延长租户的套餐到期日（租户状态置为生效中）。
          </p>
        </div>
      </Modal>
    </>
  );
}
