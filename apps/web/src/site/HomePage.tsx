import { Link } from 'react-router-dom';
import { useSite } from './context';
import { allFaqs } from './content';
import { localePath } from './seo';
import {
  ArrowRightIcon,
  CheckIcon,
  CONTACT_EMAIL,
  CtaBand,
  FaqList,
  PlanCards,
  SectionHeading,
  SetupFeeBanner,
  TELEGRAM_URL,
  TelegramIcon,
  TrialLink,
} from './shared';
import { ContactForm } from './ContactForm';

function PhoneMock() {
  const { t, lang } = useSite();
  const staff = [
    {
      code: 'A01',
      name: lang === 'zh' ? '林小雨' : 'Lin Xiaoyu',
      status: lang === 'zh' ? '空闲' : 'Free',
      tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
      dot: 'bg-emerald-500',
      photo: '/app/site/staff-1.jpg',
    },
    {
      code: 'A02',
      name: lang === 'zh' ? '陈美琪' : 'Chen Meiqi',
      status: lang === 'zh' ? '上钟 35 分' : 'Busy 35m',
      tone: 'bg-rose-50 text-rose-700 ring-rose-200',
      dot: 'bg-rose-500',
      photo: '/app/site/staff-2.jpg',
    },
    {
      code: 'S01',
      name: lang === 'zh' ? '张婉婷' : 'Zhang Wanting',
      status: lang === 'zh' ? '等待' : 'Waiting',
      tone: 'bg-amber-50 text-amber-700 ring-amber-200',
      dot: 'bg-amber-500',
      photo: '/app/site/staff-3.jpg',
    },
  ];
  return (
    <div className="relative mx-auto w-full max-w-[340px]">
      <div className="absolute -inset-8 rounded-[3rem] bg-gradient-to-br from-sakura-200/60 via-amber-100/40 to-transparent blur-2xl" />
      <div className="relative rounded-[2.4rem] border border-ink/10 bg-ink p-2.5 shadow-2xl shadow-ink/25">
        <div className="rounded-[1.9rem] bg-[#fffaf7] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sakura-600">
                {t.home.heroCardTitle}
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-ink">{t.home.heroCardSubtitle}</p>
            </div>
            <span className="shrink-0 rounded-full bg-sakura-50 px-2 py-0.5 text-[10px] font-medium text-sakura-700 ring-1 ring-sakura-200">
              {t.home.heroCardNote}
            </span>
          </div>
          <div className="mt-3 flex gap-1.5">
            {[lang === 'zh' ? '全部' : 'All', 'A区', 'S区', 'T区'].map((zone, index) => (
              <span
                key={zone}
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  index === 0 ? 'bg-sakura-600 text-white' : 'bg-ink/5 text-ink-soft'
                }`}
              >
                {zone}
              </span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {staff.map((member, index) => (
              <div key={member.code} className="overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-sm">
                <div className="aspect-[4/5] overflow-hidden bg-paper-2">
                  <img
                    src={member.photo}
                    alt=""
                    width={600}
                    height={750}
                    className="h-full w-full object-cover"
                    draggable={false}
                    fetchPriority={index === 0 ? 'high' : undefined}
                    loading={index === 0 ? undefined : 'lazy'}
                    decoding="async"
                  />
                </div>
                <div className="p-2">
                  <p className="truncate text-[11px] font-semibold text-ink">
                    {member.code} {member.name}
                  </p>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium ring-1 ring-inset ${member.tone}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${member.dot}`} />
                    {member.status}
                  </span>
                </div>
              </div>
            ))}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sakura-200 bg-sakura-50/60 p-2 text-center">
              <span className="text-lg" aria-hidden="true">
                💬
              </span>
              <p className="mt-1 text-[10px] leading-4 text-sakura-700">
                {lang === 'zh' ? 'WhatsApp 一键预约' : 'One-tap WhatsApp'}
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute -left-10 top-24 hidden rounded-2xl border border-ink/10 bg-white/95 px-3 py-2 shadow-lg backdrop-blur sm:block">
        <p className="text-[10px] font-semibold text-ink">{lang === 'zh' ? '实时同步' : 'Live sync'}</p>
        <p className="text-[10px] text-ink-soft">{lang === 'zh' ? '10 秒内更新' : 'updates in 10s'}</p>
      </div>
      <div className="absolute -right-12 bottom-4 hidden rounded-2xl border border-sakura-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur sm:block">
        <p className="text-[10px] font-semibold text-sakura-700">{lang === 'zh' ? '免装 App' : 'No app'}</p>
        <p className="text-[10px] text-ink-soft">{lang === 'zh' ? '点开链接即看' : 'just open the link'}</p>
      </div>
    </div>
  );
}

type FeatureKind = 'clock' | 'phone' | 'edit' | 'grid' | 'globe' | 'chat';

function FeatureIcon({ kind }: { kind: FeatureKind }) {
  const common = 'h-5 w-5';
  if (kind === 'clock') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={common} aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'phone') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={common} aria-hidden="true">
        <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
        <path d="M11 18.5h2" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'edit') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={common} aria-hidden="true">
        <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" strokeLinejoin="round" />
        <path d="M13.5 6.5l3 3" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'grid') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={common} aria-hidden="true">
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
      </svg>
    );
  }
  if (kind === 'globe') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={common} aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3.5 12h17M12 3c2.6 2.5 4 5.5 4 9s-1.4 6.5-4 9c-2.6-2.5-4-5.5-4-9s1.4-6.5 4-9Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={common} aria-hidden="true">
      <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7A2.5 2.5 0 0 1 16.5 16H11l-4.5 3.5V16A2.5 2.5 0 0 1 4 13.5v-7Z" strokeLinejoin="round" />
      <path d="M8.5 8.5h7M8.5 11.5h4.5" strokeLinecap="round" />
    </svg>
  );
}

export function HomePage() {
  const { t, lang } = useSite();
  const featureKinds: FeatureKind[] = ['clock', 'phone', 'edit', 'grid', 'globe', 'chat'];
  const faqPreview = allFaqs(t).slice(0, 5);

  return (
    <>
      <section className="relative overflow-hidden bg-paper">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(244,114,182,0.14),transparent_34%),radial-gradient(circle_at_86%_18%,rgba(251,191,36,0.12),transparent_30%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <h1 className="font-display text-4xl font-bold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-[3.5rem]">
              {t.home.heroTitle}{' '}
              <span className="relative inline-block text-sakura-600">
                {t.home.heroTitleAccent}
                <svg
                  className="absolute -bottom-2 left-0 h-3 w-full text-sakura-300"
                  viewBox="0 0 200 12"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 9C40 3 80 3 120 7c28 3 52 2 78-2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-ink-soft">{t.home.heroDesc}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <TrialLink />
              <Link
                to={localePath(lang, '/pricing')}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-ink/15 bg-white/70 px-6 py-3.5 text-sm font-semibold text-ink transition hover:border-sakura-300 hover:text-sakura-700"
              >
                {t.cta.viewPricing}
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2">
              {t.home.heroPoints.map((point) => (
                <li key={point} className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
                  <CheckIcon className="h-3.5 w-3.5 text-sakura-600" />
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <PhoneMock />
        </div>
      </section>

      <section className="border-y border-ink/10 bg-white/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 px-4 sm:px-6 lg:grid-cols-4">
          {t.home.heroStats.map((stat, index) => (
            <div
              key={stat.label}
              className={`px-2 py-7 text-center sm:py-8 ${
                index % 2 === 1 ? 'border-l border-ink/10' : ''
              } ${index >= 2 ? 'border-t border-ink/10 lg:border-t-0' : ''} ${
                index === 2 ? 'lg:border-l lg:border-ink/10' : ''
              }`}
            >
              <p className="font-display text-3xl font-bold text-ink sm:text-4xl">{stat.value}</p>
              <p className="mt-1.5 text-xs text-ink-soft">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="bg-paper py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t.home.stepsTitle} subtitle={t.home.stepsSubtitle} center />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {t.home.steps.map((step, index) => (
              <div key={step.title} className="relative rounded-3xl border border-ink/10 bg-white/80 p-6 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sakura-600 font-display text-sm font-bold text-white shadow-md shadow-sakura-600/20">
                  {index + 1}
                </span>
                <h3 className="mt-5 font-display text-lg font-bold text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-7 text-ink-soft">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="bg-paper-2/60 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t.home.featuresTitle} subtitle={t.home.featuresSubtitle} center />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {t.home.features.map((feature, index) => (
              <article
                key={feature.title}
                className="group rounded-3xl border border-ink/10 bg-white/85 p-6 shadow-sm transition hover:-translate-y-1 hover:border-sakura-200 hover:shadow-lg"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sakura-50 text-sakura-600 ring-1 ring-sakura-100 transition group-hover:bg-sakura-600 group-hover:text-white">
                  <FeatureIcon kind={featureKinds[index] ?? 'clock'} />
                </span>
                <h3 className="mt-4 font-display text-lg font-bold text-ink">{feature.title}</h3>
                <p className="mt-2 text-sm leading-7 text-ink-soft">{feature.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-paper py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="rounded-[2rem] border border-ink/10 bg-white/70 px-6 py-8 sm:px-10 sm:py-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">{t.home.audienceTitle}</h2>
                <p className="mt-2 text-sm leading-7 text-ink-soft">{t.home.audienceDesc}</p>
              </div>
              <ul className="flex flex-wrap gap-2">
                {t.home.audiences.map((audience) => (
                  <li
                    key={audience}
                    className="rounded-full border border-sakura-200 bg-sakura-50/70 px-3.5 py-1.5 text-xs font-medium text-sakura-800"
                  >
                    {audience}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-paper-2/60 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t.home.compareTitle} subtitle={t.home.compareSubtitle} center />
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-ink/10 bg-white/60 p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-soft">
                {lang === 'zh' ? '传统方式' : 'Traditional way'}
              </p>
              <ul className="mt-5 space-y-4">
                {t.home.compare.traditional.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm leading-6 text-ink-soft">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink/5 text-[11px] text-ink-soft">
                      ✕
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative overflow-hidden rounded-3xl border border-sakura-300 bg-white p-6 shadow-xl shadow-sakura-600/10 sm:p-8">
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sakura-100 blur-2xl" />
              <p className="relative text-xs font-semibold uppercase tracking-[0.16em] text-sakura-600">
                {lang === 'zh' ? '樱花相册' : 'Sakura Album'}
              </p>
              <ul className="relative mt-5 space-y-4">
                {t.home.compare.sakura.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm leading-6 text-ink">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sakura-600 text-white">
                      <CheckIcon className="h-3 w-3" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-paper py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t.home.pricingTitle} subtitle={t.home.pricingSubtitle} center />
          <div className="mt-12">
            <PlanCards />
          </div>
          <div className="mt-6">
            <SetupFeeBanner />
          </div>
          <div className="mt-8 text-center">
            <Link
              to={localePath(lang, '/pricing')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sakura-700 hover:text-sakura-800 hover:underline"
            >
              {t.cta.viewPricing}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-paper-2/60 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading title={t.home.casesTitle} subtitle={t.home.casesSubtitle} />
            <Link
              to={localePath(lang, '/cases')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sakura-700 hover:text-sakura-800 hover:underline"
            >
              {t.cta.viewCases}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {t.cases.items.map((item) => (
              <article
                key={item.id}
                className="overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="aspect-[4/3] overflow-hidden bg-paper-2">
                  <img
                    src={item.image}
                    alt={`${item.name} · ${item.category}`}
                    width={800}
                    height={600}
                    className="h-full w-full object-cover"
                    style={item.position ? { objectPosition: item.position } : undefined}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="p-5">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="font-display text-lg font-bold text-ink">{item.name}</h3>
                    <span className="text-xs text-ink-soft">{item.category}</span>
                  </div>
                  <p className="mt-2.5 text-sm leading-7 text-ink-soft">{item.quote}</p>
                  <p className="mt-3 text-xs text-ink-soft/80">{item.author}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-paper py-16 sm:py-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading title={t.home.faqTitle} subtitle={t.home.faqSubtitle} />
            <Link
              to={localePath(lang, '/faq')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sakura-700 hover:text-sakura-800 hover:underline"
            >
              {t.cta.viewFaq}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-8">
            <FaqList items={faqPreview} />
          </div>
        </div>
      </section>

      <section className="bg-paper-2/60 py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <CtaBand />
        </div>
      </section>

      <section id="contact" className="bg-paper py-16 sm:py-24">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <SectionHeading title={t.home.formTitle} subtitle={t.home.formSubtitle} />
            <div className="mt-7 space-y-3">
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50/60 px-4 py-3.5 transition hover:bg-sky-50"
              >
                <TelegramIcon className="h-9 w-9 shrink-0" />
                <div>
                  <p className="text-xs text-sky-700">Telegram</p>
                  <p className="text-sm font-semibold text-sky-950">{t.common.telegram}</p>
                </div>
              </a>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-white/70 px-4 py-3.5 transition hover:bg-white"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">
                  @
                </span>
                <div>
                  <p className="text-xs text-ink-soft">Email</p>
                  <p className="text-sm font-semibold text-ink">{t.common.email}</p>
                </div>
              </a>
            </div>
            <div className="mt-6 rounded-2xl border border-sakura-200 bg-sakura-50/60 p-4 text-sm leading-7 text-sakura-900">
              {t.common.trialNote}
            </div>
            <p className="mt-3 text-xs text-ink-soft">{t.common.supportHours}</p>
          </div>
          <ContactForm />
        </div>
      </section>
    </>
  );
}
