import { useSite } from './context';
import {
  CheckIcon,
  CtaBand,
  FaqList,
  PlanCards,
  SectionHeading,
  SetupFeeBanner,
} from './shared';

export function PricingPage() {
  const { t, lang } = useSite();
  const [h0, h1, h2, h3] = t.pricing.compareHead;

  return (
    <>
      <section className="border-b border-zinc-200 bg-[#faf9f6] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={lang === 'zh' ? '价格' : 'Pricing'}
            title={t.pricing.title}
            subtitle={t.pricing.subtitle}
          />
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <PlanCards />
          <div className="mt-6">
            <SetupFeeBanner />
          </div>
        </div>
      </section>

      <section className="bg-[#faf9f6] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t.pricing.tableTitle} />
          <div className="mt-6 overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[640px] text-left text-sm" data-testid="pricing-table">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-xs text-zinc-500">
                  <th className="px-4 py-3.5 font-medium sm:px-5">{h0}</th>
                  <th className="px-4 py-3.5 font-medium">{h1}</th>
                  <th className="bg-emerald-50/60 px-4 py-3.5 font-semibold text-emerald-800">{h2}</th>
                  <th className="px-4 py-3.5 font-medium">{h3}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {t.pricing.compareRows.map((row) => (
                  <tr key={row.label}>
                    <td className="px-4 py-3 text-xs font-medium text-zinc-600 sm:px-5">{row.label}</td>
                    {row.values.map((v, i) => (
                      <td
                        key={i}
                        className={`px-4 py-3 text-sm ${
                          i === 1 ? 'bg-emerald-50/40 font-medium text-zinc-900' : 'text-zinc-700'
                        } ${v === '—' ? 'text-zinc-300' : ''}`}
                      >
                        {v === '✓' ? (
                          <CheckIcon className="h-4 w-4 text-emerald-500" />
                        ) : (
                          v
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2.5 text-xs text-zinc-400">{t.common.currencyNote}</p>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-zinc-900">{t.pricing.setupTitle}</h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-700">
                {t.pricing.setupItems.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckIcon className="h-4 w-4 shrink-0 text-emerald-500" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-5 text-zinc-500">{t.pricing.setupNote}</p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-zinc-900">{t.pricing.yearlyTitle}</h3>
              <p className="mt-3 text-sm leading-6 text-zinc-600">{t.pricing.yearlyDesc}</p>
              <div className="mt-4 rounded-xl bg-emerald-50/70 px-3.5 py-2.5 text-xs leading-5 text-emerald-800">
                {t.common.trialNote}
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-zinc-900">{t.pricing.paymentTitle}</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-600">{t.pricing.paymentDesc}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700">
                {lang === 'zh' ? '银行转账（Bank Transfer）' : 'Bank Transfer'}
              </span>
              <span className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700">
                DuitNow
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <SectionHeading title={t.pricing.faqTitle} center />
          <div className="mt-6">
            <FaqList items={t.pricing.faqs} />
          </div>
        </div>
      </section>

      <section className="bg-[#faf9f6] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <CtaBand />
        </div>
      </section>
    </>
  );
}
