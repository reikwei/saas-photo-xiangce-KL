import { Link } from 'react-router-dom';
import { useSite } from './context';
import {
  CtaBand,
  FaqList,
  LoginLink,
  PlanCards,
  SectionHeading,
  SetupFeeBanner,
  TrialLink,
  WHATSAPP_URL,
  CONTACT_EMAIL,
} from './shared';
import { ContactForm } from './ContactForm';

function PhoneMock() {
  const { lang } = useSite();
  const staff = [
    { code: 'A01', name: lang === 'zh' ? '林小雨' : 'Lin Xiaoyu', status: lang === 'zh' ? '空闲' : 'Free', tone: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30', dot: 'bg-emerald-400' },
    { code: 'A02', name: lang === 'zh' ? '陈美琪' : 'Chen Meiqi', status: lang === 'zh' ? '上钟 35 分' : 'Busy 35m', tone: 'bg-red-500/15 text-red-300 ring-red-500/30', dot: 'bg-red-400' },
    { code: 'S01', name: lang === 'zh' ? '张婉婷' : 'Zhang Wanting', status: lang === 'zh' ? '等待' : 'Waiting', tone: 'bg-amber-500/15 text-amber-300 ring-amber-500/30', dot: 'bg-amber-400' },
  ];
  return (
    <div className="relative mx-auto w-full max-w-[300px]" aria-hidden="true">
      <div className="absolute -inset-6 rounded-[3rem] bg-emerald-500/20 blur-3xl" />
      <div className="relative rounded-[2.2rem] border border-white/15 bg-zinc-900 p-2.5 shadow-2xl shadow-black/50">
        <div className="rounded-[1.7rem] bg-zinc-950 p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-zinc-500">
                {lang === 'zh' ? '今日在岗相册' : "Today's Staff"}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-white">
                {lang === 'zh' ? '康乐养生馆' : 'Kangle Wellness'}
              </p>
            </div>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-zinc-300">中 / EN</span>
          </div>
          <div className="mt-3 flex gap-1.5">
            {[lang === 'zh' ? '全部' : 'All', 'A区', 'S区', 'T区'].map((z, i) => (
              <span
                key={z}
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  i === 0 ? 'bg-emerald-500 text-white' : 'bg-white/5 text-zinc-400'
                }`}
              >
                {z}
              </span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {staff.map((s) => (
              <div key={s.code} className="overflow-hidden rounded-xl border border-white/10 bg-white/5">
                <div className="flex aspect-[4/5] items-center justify-center bg-gradient-to-br from-zinc-700 to-zinc-800 text-lg font-bold text-zinc-500">
                  {s.name.slice(0, 1)}
                </div>
                <div className="p-2">
                  <p className="truncate text-[11px] font-medium text-zinc-100">
                    {s.code} {s.name}
                  </p>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] ring-1 ring-inset ${s.tone}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                    {s.status}
                  </span>
                </div>
              </div>
            ))}
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-2 text-center">
              <span className="text-lg">💬</span>
              <p className="mt-1 text-[10px] leading-4 text-zinc-400">
                {lang === 'zh' ? 'WhatsApp 一键预约' : 'One-tap WhatsApp'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureIcon({ kind }: { kind: 'clock' | 'phone' | 'edit' }) {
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
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={common} aria-hidden="true">
      <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" strokeLinejoin="round" />
      <path d="M13.5 6.5l3 3" strokeLinecap="round" />
    </svg>
  );
}

export function HomePage() {
  const { t, lang } = useSite();
  const featureIcons: Array<'clock' | 'phone' | 'edit'> = ['clock', 'phone', 'edit'];
  const faqPreview = t.faq.items.slice(0, 4);

  return (
    <>
      <section className="relative overflow-hidden bg-zinc-950 text-white">
        <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-emerald-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t.home.badge}
            </span>
            <h1 className="mt-5 text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              {t.home.heroTitle}
            </h1>
            <p className="mt-4 text-base font-medium text-emerald-200 sm:text-lg">{t.home.heroSubtitle}</p>
            <p className="mt-3 max-w-xl text-sm leading-7 text-zinc-300 sm:text-base">{t.home.heroDesc}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <TrialLink />
              <LoginLink />
            </div>
            <ul className="mt-7 flex flex-wrap gap-2">
              {t.home.heroPoints.map((p) => (
                <li
                  key={p}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300"
                >
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <PhoneMock />
        </div>
      </section>

      <section className="bg-white py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t.home.pointsTitle} subtitle={t.home.pointsSubtitle} center />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {t.home.points.map((p, i) => (
              <div
                key={p.title}
                className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 transition hover:border-emerald-300 hover:bg-white hover:shadow-sm"
              >
                <span className="text-xs font-bold tabular-nums text-emerald-600">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-2 text-sm font-semibold text-zinc-900">{p.title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-zinc-600">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#faf9f6] py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={lang === 'zh' ? '核心功能' : 'Core features'}
            title={t.home.featuresTitle}
            subtitle={t.home.featuresSubtitle}
            center
          />
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {t.home.features.map((f, i) => (
              <div key={f.title} className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <FeatureIcon kind={featureIcons[i]} />
                </span>
                <h3 className="mt-4 text-base font-bold text-zinc-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-6 text-zinc-600">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t.home.pricingTitle} subtitle={t.home.pricingSubtitle} center />
          <div className="mt-8">
            <PlanCards />
          </div>
          <div className="mt-6">
            <SetupFeeBanner />
          </div>
          <div className="mt-6 text-center">
            <Link
              to="/pricing"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
            >
              {t.cta.viewPricing} →
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-[#faf9f6] py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SectionHeading title={t.home.casesTitle} subtitle={t.home.casesSubtitle} />
            <Link
              to="/cases"
              className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
            >
              {t.cta.viewCases} →
            </Link>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                <div className="flex aspect-[16/9] flex-col items-center justify-center gap-2 border-b border-dashed border-zinc-200 bg-zinc-50 text-zinc-400">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-8 w-8" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <circle cx="8.5" cy="9.5" r="1.5" />
                    <path d="M21 16l-5-5-8 8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="text-xs">{lang === 'zh' ? '标杆店截图位' : 'Reference shop screenshot'}</span>
                </div>
                <div className="p-4 sm:p-5">
                  <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20">
                    {t.home.casesSubtitle}
                  </span>
                  <p className="mt-2.5 text-sm leading-6 text-zinc-700">{t.cases.quotePlaceholder}</p>
                  <p className="mt-2 text-xs text-zinc-500">{t.cases.quoteAuthor}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SectionHeading title={t.home.faqTitle} subtitle={t.home.faqSubtitle} />
            <Link
              to="/faq"
              className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
            >
              {t.cta.viewFaq} →
            </Link>
          </div>
          <div className="mt-8">
            <FaqList items={faqPreview} />
          </div>
        </div>
      </section>

      <section className="bg-[#faf9f6] py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <CtaBand />
        </div>
      </section>

      <section id="contact" className="bg-white py-14 sm:py-18">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <SectionHeading
              eyebrow={lang === 'zh' ? '联系我们' : 'Contact'}
              title={t.home.formTitle}
              subtitle={t.home.formSubtitle}
            />
            <div className="mt-6 space-y-3">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3.5 transition hover:bg-emerald-50"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white">
                  WA
                </span>
                <div>
                  <p className="text-xs text-emerald-700">WhatsApp</p>
                  <p className="text-sm font-semibold text-emerald-950">{t.common.whatsapp}</p>
                </div>
              </a>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-zinc-50/60 px-4 py-3.5 transition hover:bg-zinc-50"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-sm font-bold text-white">
                  @
                </span>
                <div>
                  <p className="text-xs text-zinc-500">Email</p>
                  <p className="text-sm font-semibold text-zinc-900">{t.common.email}</p>
                </div>
              </a>
            </div>
            <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 text-sm leading-6 text-zinc-600">
              {t.common.trialNote}
            </div>
          </div>
          <ContactForm />
        </div>
      </section>
    </>
  );
}
