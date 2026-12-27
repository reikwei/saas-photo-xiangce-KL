import { useState } from 'preact/hooks';
import { ApiError, postReport } from '../api';
import { fmt, type Dict } from '../i18n';
import { IconCheck, IconClose } from '../icons';

interface ReportModalProps {
  slug: string;
  shopName: string;
  dict: Dict;
  onClose: () => void;
}

export function ReportModal({ slug, shopName, dict, onClose }: ReportModalProps) {
  const [reason, setReason] = useState('');
  const [detail, setDetail] = useState('');
  const [contact, setContact] = useState('');
  const [detailError, setDetailError] = useState('');
  const [contactError, setContactError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasons = [dict.reasonFalse, dict.reasonHarassment, dict.reasonOther];
  const title = fmt(dict.reportTitleTpl, { shop: shopName || '' }).trim();

  const submit = async () => {
    if (!reason || submitting) return;
    const trimmedDetail = detail.trim();
    const trimmedContact = contact.trim();
    let invalid = false;
    if (!trimmedDetail) {
      setDetailError(dict.reportDetailRequired);
      invalid = true;
    }
    if (!trimmedContact) {
      setContactError(dict.reportContactRequired);
      invalid = true;
    }
    if (invalid) return;
    setSubmitting(true);
    setError(null);
    try {
      await postReport(slug, {
        reason,
        detail: trimmedDetail,
        contact: trimmedContact,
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
        aria-label={title}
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
              <h2>{title}</h2>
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
              onInput={(event) => {
                setDetail((event.target as HTMLTextAreaElement).value);
                if (detailError) setDetailError('');
              }}
            />
            {detailError && (
              <div class="form-error" role="alert">
                {detailError}
              </div>
            )}
            <label class="field-label" for="report-contact">
              {dict.reportContact}
            </label>
            <input
              id="report-contact"
              type="text"
              class="input"
              maxLength={100}
              placeholder={dict.reportContactPlaceholder}
              value={contact}
              onInput={(event) => {
                setContact((event.target as HTMLInputElement).value);
                if (contactError) setContactError('');
              }}
            />
            {contactError && (
              <div class="form-error" role="alert">
                {contactError}
              </div>
            )}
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
