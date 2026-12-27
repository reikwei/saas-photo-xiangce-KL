import { useState } from 'preact/hooks';
import { ApiError, postReport } from '../api';
import type { Dict } from '../i18n';
import { IconCheck, IconClose } from '../icons';

interface ReportModalProps {
  slug: string;
  dict: Dict;
  onClose: () => void;
}

export function ReportModal({ slug, dict, onClose }: ReportModalProps) {
  const [reason, setReason] = useState('');
  const [detail, setDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasons = [
    dict.reasonInappropriate,
    dict.reasonFalse,
    dict.reasonHarassment,
    dict.reasonOther,
  ];

  const submit = async () => {
    if (!reason || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const trimmed = detail.trim();
      await postReport(slug, {
        reason,
        ...(trimmed ? { detail: trimmed } : {}),
      });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) setError(dict.rateLimited);
      else setError(dict.reportError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="modal-backdrop" onClick={onClose}>
      <section
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-label={dict.reportTitle}
        onClick={(event) => event.stopPropagation()}
      >
        {done ? (
          <div class="thanks">
            <div class="thanks-icon">
              <IconCheck size={28} />
            </div>
            <h2>{dict.reportThanksTitle}</h2>
            <p>{dict.reportThanksBody}</p>
            <button type="button" class="btn-primary" onClick={onClose}>
              {dict.reportDone}
            </button>
          </div>
        ) : (
          <>
            <div class="modal-head">
              <h2>{dict.reportTitle}</h2>
              <button type="button" class="icon-btn" onClick={onClose} aria-label={dict.close}>
                <IconClose size={17} />
              </button>
            </div>
            <div class="field-label">{dict.reportReason}</div>
            <div class="reason-list">
              {reasons.map((item) => (
                <button
                  key={item}
                  type="button"
                  class={`reason-chip ${reason === item ? 'active' : ''}`}
                  aria-pressed={reason === item}
                  onClick={() => setReason(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <label class="field-label" for="report-detail">
              {dict.reportDetail}
            </label>
            <textarea
              id="report-detail"
              class="textarea"
              maxLength={1000}
              placeholder={dict.reportDetailPlaceholder}
              value={detail}
              onInput={(event) => setDetail((event.target as HTMLTextAreaElement).value)}
            />
            {error && (
              <div class="form-error" role="alert">
                {error}
              </div>
            )}
            <div class="modal-actions">
              <button type="button" class="btn-ghost" onClick={onClose}>
                {dict.reportCancel}
              </button>
              <button
                type="button"
                class="btn-primary"
                disabled={!reason || submitting}
                onClick={submit}
              >
                {submitting ? dict.reportSubmitting : dict.reportSubmit}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
