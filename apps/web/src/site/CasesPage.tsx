import { Link } from 'react-router-dom';
import { useSite } from './context';
import { CheckIcon, CtaBand, SectionHeading, TrialLink } from './shared';

export function CasesPage() {
  const { t, lang } = useSite();
  return (
    <>
      <section className="border-b border-zinc-200 bg-[#faf9f6] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={lang === 'zh' ? '案例' : 'Cases'}
            title={t.cases.title}
            subtitle={t.cases.subtitle}
          />
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-4 sm:px-5">
            <p className="text-sm font-semibold text-amber-950">{t.cases.placeholderTitle}</p>
            <p className="mt-1 text-sm leading-6 text-amber-900">{t.cases.placeholderDesc}</p>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 border-b border-dashed border-zinc-200 bg-zinc-50 text-zinc-400">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-9 w-9" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <circle cx="8.5" cy="9.5" r="1.5" />
                    <path d="M21 16l-5-5-8 8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="text-xs">{lang === 'zh' ? '标杆店截图位' : 'Reference shop screenshot'}</span>
                </div>
                <div className="p-4 sm:p-5">
                  <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20">
                    {t.cases.placeholderTitle}
                  </span>
                  <p className="mt-2.5 text-sm leading-6 text-zinc-700">{t.cases.quotePlaceholder}</p>
                  <p className="mt-2 text-xs text-zinc-500">{t.cases.quoteAuthor}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#faf9f6] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-6 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <h2 className="text-xl font-bold text-zinc-900 sm:text-2xl">{t.cases.offerTitle}</h2>
              <p className="mt-3 text-sm leading-7 text-zinc-600">{t.cases.offerDesc}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <TrialLink />
                <Link
                  to="/#contact"
                  className="inline-flex items-center justify-center rounded-xl border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50"
                >
                  {t.cta.contact}
                </Link>
              </div>
            </div>
            <div className="rounded-2xl bg-zinc-50 p-4 sm:p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {lang === 'zh' ? '标杆客户权益' : 'What reference customers get'}
              </p>
              <ul className="mt-3 space-y-2.5 text-sm text-zinc-700">
                {t.cases.offerItems.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckIcon className="h-4 w-4 shrink-0 text-emerald-500" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <CtaBand />
        </div>
      </section>
    </>
  );
}
