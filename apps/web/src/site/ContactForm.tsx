import { useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '../lib/api';
import type { LeadCreateResponse } from '../types';
import type { SiteLang } from './content';
import { useSite } from './context';
import { CheckIcon } from './shared';

type FieldKey = 'shop_name' | 'contact' | 'phone' | 'email' | 'message';

function issueText(message: string | undefined, lang: SiteLang): string {
  switch (message) {
    case 'too_long':
      return lang === 'zh' ? '内容过长' : 'Too long';
    case 'invalid_email':
    case 'invalid email':
      return lang === 'zh' ? '邮箱格式不正确' : 'Invalid email address';
    case 'required':
      return lang === 'zh' ? '必填' : 'Required';
    default:
      return message || (lang === 'zh' ? '格式不正确' : 'Invalid');
  }
}

export function ContactForm() {
  const { t, lang } = useSite();
  const [shopName, setShopName] = useState('');
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const reset = () => {
    setShopName('');
    setContact('');
    setPhone('');
    setEmail('');
    setMessage('');
    setFieldErrors({});
    setGeneralError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const errors: Partial<Record<FieldKey, string>> = {};
    const required = lang === 'zh' ? '必填' : 'Required';
    if (!shopName.trim()) errors.shop_name = required;
    if (!contact.trim()) errors.contact = required;
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = lang === 'zh' ? '邮箱格式不正确' : 'Invalid email address';
    }
    setFieldErrors(errors);
    setGeneralError(null);
    if (Object.keys(errors).length > 0) return;

    const payload: Record<string, string> = {
      shop_name: shopName.trim(),
      contact: contact.trim(),
    };
    if (phone.trim()) payload.phone = phone.trim();
    if (email.trim()) payload.email = email.trim();
    if (message.trim()) payload.message = message.trim();

    setSubmitting(true);
    try {
      await apiRequest<LeadCreateResponse>('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      reset();
      setSuccess(true);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 || err.code === 'rate_limited') {
          setGeneralError(t.home.formRateLimited);
          return;
        }
        if (err.code === 'invalid_request' && err.issues && err.issues.length > 0) {
          const next: Partial<Record<FieldKey, string>> = {};
          for (const issue of err.issues) {
            const key = issue.path as FieldKey | undefined;
            if (key && ['shop_name', 'contact', 'phone', 'email', 'message'].includes(key)) {
              next[key] = issueText(issue.message, lang);
            }
          }
          setFieldErrors(next);
          setGeneralError(t.home.formInvalid);
          return;
        }
      }
      setGeneralError(t.home.formError);
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div
        data-testid="lead-success"
        className="flex h-full flex-col items-center justify-center rounded-3xl border border-emerald-200 bg-emerald-50/70 px-6 py-12 text-center"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
          <CheckIcon className="h-6 w-6" />
        </span>
        <h3 className="mt-4 font-display text-xl font-bold text-emerald-950">{t.home.formSuccessTitle}</h3>
        <p className="mt-2 max-w-sm text-sm leading-7 text-emerald-800">{t.home.formSuccessBody}</p>
        <button
          type="button"
          data-testid="lead-again-btn"
          onClick={() => setSuccess(false)}
          className="mt-5 rounded-full border border-emerald-300 bg-white px-5 py-2.5 text-sm font-medium text-emerald-800 transition hover:bg-emerald-50"
        >
          {t.home.formAgain}
        </button>
      </div>
    );
  }

  const inputCls =
    'w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-sm text-ink shadow-sm outline-none transition placeholder:text-ink-soft/50 focus:border-sakura-500 focus:ring-2 focus:ring-sakura-500/20';

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid="lead-form"
      className="rounded-3xl border border-ink/10 bg-white p-5 shadow-lg shadow-ink/5 sm:p-7"
    >
      <h3 className="font-display text-xl font-bold text-ink">{t.home.formTitle}</h3>

      {generalError ? (
        <div
          role="alert"
          data-testid="lead-error"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {generalError}
        </div>
      ) : null}

      <div className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lead-shop-name" className="mb-1.5 block text-sm font-medium text-ink">
              {t.home.form.shopName} <span className="text-sakura-500">*</span>
            </label>
            <input
              id="lead-shop-name"
              data-testid="lead-shop-name"
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder={t.home.form.shopNamePh}
              maxLength={100}
              aria-invalid={fieldErrors.shop_name ? true : undefined}
              aria-describedby={fieldErrors.shop_name ? 'lead-shop-name-error' : undefined}
              className={inputCls}
            />
            {fieldErrors.shop_name ? (
              <p id="lead-shop-name-error" className="mt-1 text-xs text-red-600">
                {fieldErrors.shop_name}
              </p>
            ) : null}
          </div>
          <div>
            <label htmlFor="lead-contact" className="mb-1.5 block text-sm font-medium text-ink">
              {t.home.form.contact} <span className="text-sakura-500">*</span>
            </label>
            <input
              id="lead-contact"
              data-testid="lead-contact"
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={t.home.form.contactPh}
              maxLength={100}
              aria-invalid={fieldErrors.contact ? true : undefined}
              aria-describedby={fieldErrors.contact ? 'lead-contact-error' : undefined}
              className={inputCls}
            />
            {fieldErrors.contact ? (
              <p id="lead-contact-error" className="mt-1 text-xs text-red-600">
                {fieldErrors.contact}
              </p>
            ) : null}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lead-phone" className="mb-1.5 block text-sm font-medium text-ink">
              {t.home.form.phone}
            </label>
            <input
              id="lead-phone"
              data-testid="lead-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t.home.form.phonePh}
              maxLength={40}
              className={inputCls}
            />
            {fieldErrors.phone ? <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p> : null}
          </div>
          <div>
            <label htmlFor="lead-email" className="mb-1.5 block text-sm font-medium text-ink">
              {t.home.form.email}
            </label>
            <input
              id="lead-email"
              data-testid="lead-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.home.form.emailPh}
              maxLength={254}
              aria-invalid={fieldErrors.email ? true : undefined}
              aria-describedby={fieldErrors.email ? 'lead-email-error' : undefined}
              className={inputCls}
            />
            {fieldErrors.email ? (
              <p id="lead-email-error" className="mt-1 text-xs text-red-600">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>
        </div>
        <div>
          <label htmlFor="lead-message" className="mb-1.5 block text-sm font-medium text-ink">
            {t.home.form.message}
          </label>
          <textarea
            id="lead-message"
            data-testid="lead-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t.home.form.messagePh}
            rows={3}
            maxLength={1000}
            className={`${inputCls} resize-y`}
          />
          {fieldErrors.message ? <p className="mt-1 text-xs text-red-600">{fieldErrors.message}</p> : null}
        </div>
      </div>

      <button
        type="submit"
        data-testid="lead-submit"
        disabled={submitting}
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-sakura-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-sakura-600/20 transition hover:bg-sakura-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? t.cta.submitting : t.cta.submit}
      </button>
    </form>
  );
}
