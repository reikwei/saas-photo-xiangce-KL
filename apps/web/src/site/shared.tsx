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

export function ArrowRightIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
      <path d="M4 10h12M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SparkleIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.5c.4 4.9 2.6 7.1 7.5 7.5-4.9.4-7.1 2.6-7.5 7.5-.4-4.9-2.6-7.1-7.5-7.5 4.9-.4 7.1-2.6 7.5-7.5Z" />
      <path d="M19 15.5c.2 2.2 1.2 3.2 3.4 3.4-2.2.2-3.2 1.2-3.4 3.4-.2-2.2-1.2-3.2-3.4-3.4 2.2-.2 3.2-1.2 3.4-3.4Z" opacity=".55" />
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
        'inline-flex items-center justify-center gap-2 rounded-full bg-sakura-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-sakura-600/25 transition hover:-translate-y-0.5 hover:bg-sakura-700'
      }
    >
      {children ?? t.cta.trial}
      <ArrowRightIcon className="h-4 w-4" />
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
        'inline-flex items-center justify-center gap-2 rounded-full border border-ink/15 bg-white/70 px-6 py-3.5 text-sm font-semibold text-ink transition hover:border-ink/30 hover:bg-white'
      }
    >
      {children ?? t.cta.login}
    </a>
  );
}

export function SectionHeading({
  title,
  subtitle,
  center = false,
  light = false,
}: {
  title: string;
  subtitle?: string;
  center?: boolean;
  light?: boolean;
}) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      <h2
        className={`font-display text-3xl font-bold tracking-tight sm:text-4xl ${
          light ? 'text-white' : 'text-ink'
        }`}
      >
        {title}
      </h2>
      {subtitle ? (
        <p className={`mt-3 text-sm leading-7 sm:text-base ${light ? 'text-zinc-300' : 'text-ink-soft'}`}>
          {subtitle}
        </p>
      ) : null}
    </div>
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
          className={`relative flex flex-col rounded-3xl border p-6 transition sm:p-7 ${
            plan.highlight
              ? 'border-sakura-500 bg-white shadow-xl shadow-sakura-600/10 lg:-translate-y-2'
              : 'border-ink/10 bg-white/80 shadow-sm hover:border-sakura-200 hover:shadow-md'
          }`}
        >
          {plan.highlight ? (
            <span className="absolute -top-3 left-6 rounded-full bg-sakura-600 px-3 py-1 text-[11px] font-semibold text-white shadow-sm">
              {lang === 'zh' ? '最受欢迎' : 'Most popular'}
            </span>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xl font-bold text-ink">{plan.name}</h3>
            {plan.highlight ? <SparkleIcon className="h-5 w-5 text-sakura-500" /> : null}
          </div>
          <p className="mt-1 text-xs text-ink-soft">{plan.tagline}</p>
          <div className="mt-5 flex items-baseline gap-1.5">
            <span className="font-display text-4xl font-bold tracking-tight text-ink">
              {plan.month.split(' / ')[0]}
            </span>
            <span className="text-sm text-ink-soft">/ {lang === 'zh' ? '月' : 'month'}</span>
          </div>
          <p className="mt-1 text-xs text-ink-soft">{plan.year}</p>
          <ul className="mt-5 flex-1 space-y-2.5 border-t border-ink/10 pt-5 text-sm text-ink-soft">
            {plan.features.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-sakura-600" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <a
            href={SIGNUP_URL}
            className={`mt-6 inline-flex items-center justify-center rounded-full px-4 py-3 text-sm font-semibold transition ${
              plan.highlight
                ? 'bg-sakura-600 text-white shadow-sm hover:bg-sakura-700'
                : 'border border-ink/15 bg-white text-ink hover:border-sakura-300 hover:text-sakura-700'
            }`}
          >
            {plan.cta}
          </a>
        </div>
      ))}
    </div>
  );
}

export function FaqList({ items, defaultOpen = 0 }: { items: SiteFaq[]; defaultOpen?: number }) {
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <details
          key={item.q}
          open={index === defaultOpen}
          className="group rounded-2xl border border-ink/10 bg-white/80 px-5 py-4 shadow-sm transition open:border-sakura-200 open:shadow-md"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-sm font-semibold text-ink marker:hidden [&::-webkit-details-marker]:hidden">
            <span>{item.q}</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sakura-50 text-sakura-600 transition group-open:rotate-45">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5" aria-hidden="true">
                <path d="M10 4v12M4 10h12" strokeLinecap="round" />
              </svg>
            </span>
          </summary>
          <p className="mt-3 text-sm leading-7 text-ink-soft">
            {item.a}
            {item.link ? (
              <>
                {' '}
                <a
                  href={item.link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-sakura-700 underline decoration-sakura-300 underline-offset-2 hover:text-sakura-800"
                >
                  {item.link.text}
                </a>
                {item.aAfter ? <> {item.aAfter}</> : null}
              </>
            ) : null}
          </p>
        </details>
      ))}
    </div>
  );
}

export function SetupFeeBanner() {
  const { t } = useSite();
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-sakura-200 bg-sakura-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-sakura-900">{t.common.setupFeeTitle}</p>
        <p className="mt-0.5 text-xs leading-5 text-sakura-800">{t.common.setupFeeDesc}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-sakura-800">
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-sakura-200">{t.common.trialNote}</span>
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-sakura-200">{t.common.yearlyNote}</span>
      </div>
    </div>
  );
}

export function CtaBand() {
  const { t, lang } = useSite();
  return (
    <section className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-12 text-center text-white sm:px-12 sm:py-16">
      <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-sakura-500/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-10 h-72 w-72 rounded-full bg-sakura-400/20 blur-3xl" />
      <div className="relative">
        <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {t.home.ctaTitle}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-zinc-300">{t.home.ctaDesc}</p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <TrialLink />
          <Link
            to={lang === 'zh' ? '/pricing' : '/en/pricing'}
            className="inline-flex items-center justify-center rounded-full border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
          >
            {t.cta.viewPricing}
          </Link>
        </div>
      </div>
    </section>
  );
}

export function Breadcrumbs({ items }: { items: Array<{ label: string; to?: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
          {index > 0 ? <span aria-hidden="true" className="text-ink/25">/</span> : null}
          {item.to ? (
            <Link to={item.to} className="transition hover:text-sakura-700">
              {item.label}
            </Link>
          ) : (
            <span className="font-medium text-ink">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function PageHero({
  title,
  subtitle,
  breadcrumbs,
  children,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; to?: string }>;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-ink/10 bg-paper-2/70">
      <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-sakura-200/50 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 bottom-0 h-56 w-56 rounded-full bg-amber-100/60 blur-3xl" />
      <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        {breadcrumbs ? (
          <div className="mb-5">
            <Breadcrumbs items={breadcrumbs} />
          </div>
        ) : null}
        <h1 className="max-w-3xl font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-5xl">
          {title}
        </h1>
        {subtitle ? <p className="mt-4 max-w-2xl text-sm leading-7 text-ink-soft sm:text-base">{subtitle}</p> : null}
        {children}
      </div>
    </section>
  );
}
