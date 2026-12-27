import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSite } from './context';
import type { SiteFaq } from './content';

export const SIGNUP_URL = 'https://p.welotg.com/signup';
export const LOGIN_URL = 'https://p.welotg.com/app/login';
export const WHATSAPP_URL = 'https://wa.me/60123456789';
export const CONTACT_EMAIL = 'hello@welotg.com';

export function TrialLink({
  className = '',
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useSite();
  return (
    <a
      href={SIGNUP_URL}
      data-testid="site-trial-cta"
      className={
        className ||
        'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-400'
      }
    >
      {children ?? t.cta.trial}
    </a>
  );
}

export function LoginLink({
  className = '',
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useSite();
  return (
    <a
      href={LOGIN_URL}
      data-testid="site-login-cta"
      className={
        className ||
        'inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10'
      }
    >
      {children ?? t.cta.login}
    </a>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  center = false,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  center?: boolean;
}) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      {eyebrow ? (
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-600">{eyebrow}</p>
      ) : null}
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{title}</h2>
      {subtitle ? <p className="mt-2.5 text-sm leading-6 text-zinc-500 sm:text-base">{subtitle}</p> : null}
    </div>
  );
}

export function CheckIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.5 7.6a1 1 0 0 1-1.42.006l-3.5-3.5a1 1 0 1 1 1.414-1.414l2.787 2.787 6.799-6.887a1 1 0 0 1 1.414-.006Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function PlanCards() {
  const { t, lang } = useSite();
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {t.pricing.plans.map((plan) => (
        <div
          key={plan.id}
          data-testid={`site-plan-${plan.id}`}
          className={`relative flex flex-col rounded-2xl border bg-white p-5 shadow-sm sm:p-6 ${
            plan.highlight
              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
              : 'border-zinc-200'
          }`}
        >
          {plan.highlight ? (
            <span className="absolute -top-3 left-5 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {lang === 'zh' ? '最受欢迎' : 'Most popular'}
            </span>
          ) : null}
          <h3 className="text-lg font-bold text-zinc-900">{plan.name}</h3>
          <p className="mt-1 text-xs text-zinc-500">{plan.tagline}</p>
          <div className="mt-4 flex items-baseline gap-1.5">
            <span className="text-3xl font-bold tracking-tight text-zinc-900">{plan.month}</span>
          </div>
          <p className="mt-1 text-sm text-zinc-500">{plan.year}</p>
          <ul className="mt-5 flex-1 space-y-2.5 border-t border-zinc-100 pt-5 text-sm text-zinc-700">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <a
            href={SIGNUP_URL}
            className={`mt-6 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              plan.highlight
                ? 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
                : 'border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50'
            }`}
          >
            {plan.cta}
          </a>
        </div>
      ))}
    </div>
  );
}

export function FaqList({ items }: { items: SiteFaq[] }) {
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div
          key={item.q}
          className="rounded-2xl border border-zinc-200 bg-white px-4 py-4 shadow-sm sm:px-5"
        >
          <h3 className="text-sm font-semibold text-zinc-900">{item.q}</h3>
          <p className="mt-1.5 text-sm leading-6 text-zinc-600">{item.a}</p>
        </div>
      ))}
    </div>
  );
}

export function SetupFeeBanner() {
  const { t } = useSite();
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div>
        <p className="text-sm font-semibold text-emerald-900">{t.common.setupFeeTitle}</p>
        <p className="mt-0.5 text-xs leading-5 text-emerald-800">{t.common.setupFeeDesc}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-800">
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-emerald-200">{t.common.trialNote}</span>
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-emerald-200">{t.common.yearlyNote}</span>
      </div>
    </div>
  );
}

export function CtaBand() {
  const { t } = useSite();
  return (
    <section className="rounded-3xl bg-zinc-950 px-5 py-10 text-center text-white sm:px-10 sm:py-12">
      <h2 className="mx-auto max-w-2xl text-2xl font-bold tracking-tight sm:text-3xl">
        {t.home.ctaTitle}
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-zinc-300">{t.home.ctaDesc}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <TrialLink />
        <Link
          to="/pricing"
          className="inline-flex items-center justify-center rounded-xl border border-white/25 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
        >
          {t.cta.viewPricing}
        </Link>
      </div>
    </section>
  );
}
