import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSite } from './context';
import type { SiteFaq } from './content';

export const SIGNUP_URL = 'https://p.welotg.com/signup';
export const LOGIN_URL = 'https://p.welotg.com/app/login';
export const TELEGRAM_URL = 'https://t.me/welo001';
export const CONTACT_EMAIL = 'photoadmin@welotg.com';

export function TelegramIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="tg-icon-bg" x1="3" y1="2" x2="33" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3BB9FF" />
          <stop offset="1" stopColor="#1F93D1" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="34" height="34" rx="10" fill="url(#tg-icon-bg)" />
      <path
        d="M5.3 24.4c1.9 2.1 4.9 3.2 8.1 2.9"
        stroke="#fff"
        strokeOpacity=".62"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeDasharray="1.4 2.3"
      />
      <path
        d="M29.6 6.9C23.2 8.9 15.2 11.9 6.7 14.4c-.6.2-.6.9 0 1.1 3.2 1.1 6.5 2.3 9.7 3.6.3.1.4.3.5.6.9 3.1 2.2 6.3 3.6 9.5.3.6 1.1.5 1.3-.1 2.6-7.3 5.2-14.6 8-21.8.2-.5.1-.5-.2-.4Z"
        fill="#fff"
        stroke="#fff"
        strokeWidth=".5"
        strokeLinejoin="round"
      />
      <path
        d="M29.4 7.2c-4.2 3.8-8.4 7.7-12.7 11.8"
        stroke="#229ED9"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
        'inline-flex items-center justify-center gap-2 rounded-xl bg-red-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-red-900/20 transition hover:bg-red-400'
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

// eyebrow / subtitle 仍保留在 props 类型里兼容调用处，但不再渲染（页面不显示小标题）
export function SectionHeading({
  title,
  center = false,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  center?: boolean;
}) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{title}</h2>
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
              ? 'border-red-500 ring-2 ring-red-500/20'
              : 'border-zinc-200'
          }`}
        >
          {plan.highlight ? (
            <span className="absolute -top-3 left-5 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {lang === 'zh' ? '最受欢迎' : 'Most popular'}
            </span>
          ) : null}
          <h3 className="text-lg font-bold text-zinc-900">{plan.name}</h3>
          <div className="mt-4 flex items-baseline gap-1.5">
            <span className="text-3xl font-bold tracking-tight text-zinc-900">{plan.month}</span>
          </div>
          <p className="mt-1 text-sm text-zinc-500">{plan.year}</p>
          <ul className="mt-5 flex-1 space-y-2.5 border-t border-zinc-100 pt-5 text-sm text-zinc-700">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <a
            href={SIGNUP_URL}
            className={`mt-6 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              plan.highlight
                ? 'bg-red-600 text-white shadow-sm hover:bg-red-700'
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
          <p className="mt-1.5 text-sm leading-6 text-zinc-600">
            {item.a}
            {item.link ? (
              <>
                {' '}
                <a
                  href={item.link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-red-700 hover:underline"
                >
                  {item.link.text}
                </a>
              </>
            ) : null}
          </p>
        </div>
      ))}
    </div>
  );
}

export function SetupFeeBanner() {
  const { t } = useSite();
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div>
        <p className="text-sm font-semibold text-red-900">{t.common.setupFeeTitle}</p>
        <p className="mt-0.5 text-xs leading-5 text-red-800">{t.common.setupFeeDesc}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-red-800">
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-red-200">{t.common.trialNote}</span>
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-red-200">{t.common.yearlyNote}</span>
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
