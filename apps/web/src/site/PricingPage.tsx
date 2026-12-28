import { useSite } from './context';
import { localePath } from './seo';
import {
  CheckIcon,
  CtaBand,
  FaqList,
  PageHero,
  PlanCards,
  SectionHeading,
  SetupFeeBanner,
} from './shared';

export function PricingPage() {
  const { t, lang } = useSite();
  const [h0, h1, h2, h3] = t.pricing.compareHead;

  return (
    <>
      <PageHero
        title={t.pricing.title}
        subtitle={t.pricing.subtitle}
        breadcrumbs={[
          { label: lang === 'zh' ? '首页' : 'Home', to: localePath(lang, '/') },
          { label: t.pricing.title },
        ]}
      />

      <section className="bg-paper py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <PlanCards />
          <div className="mt-8">
            <SetupFeeBanner />
          </div>
        </div>
      </section>

      <section className="bg-paper-2/60 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t.pricing.tableTitle} center />
          <div className="mt-8 overflow-x-auto rounded-3xl border border-ink/10 bg-white shadow-sm">
            <table className="w-full min-w-[680px] text-left text-sm" data-testid="pricing-table">
              <caption className="sr-only">{t.pricing.tableTitle}</caption>
              <thead>
                <tr className="border-b border-ink/10 bg-paper-2/60 text-xs text-ink-soft">
                  <th scope="col" className="px-5 py-4 font-medium">
                    {h0}
                  </th>
                  <th scope="col" className="px-4 py-4 font-medium">
                    {h1}
                  </th>
                  <th scope="col" className="bg-sakura-50/70 px-4 py-4 font-semibold text-sakura-800">
                    {h2}
                  </th>
                  <th scope="col" className="px-4 py-4 font-medium">
                    {h3}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5">
                {t.pricing.compareRows.map((row) => (
                  <tr key={row.label} className="transition hover:bg-paper-2/40">
                    <th scope="row" className="px-5 py-3.5 text-xs font-medium text-ink-soft">
                      {row.label}
                    </th>
                    {row.values.map((value, index) => (
                      <td
                        key={index}
                        className={`px-4 py-3.5 text-sm ${
                          index === 1 ? 'bg-sakura-50/40 font-medium text-ink' : 'text-ink-soft'
                        } ${value === '—' ? 'text-ink/25' : ''}`}
                      >
                        {value === '✓' ? (
                          <CheckIcon className="h-4 w-4 text-sakura-600" />
                        ) : (
                          value
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ink-soft/80">{t.common.currencyNote}</p>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-ink/10 bg-white p-6 shadow-sm sm:p-7">
              <h3 className="font-display text-lg font-bold text-ink">{t.pricing.setupTitle}</h3>
              <ul className="mt-4 space-y-3 text-sm text-ink-soft">
                {t.pricing.setupItems.map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <CheckIcon className="h-4 w-4 shrink-0 text-sakura-600" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs leading-6 text-ink-soft/80">{t.pricing.setupNote}</p>
            </div>
            <div className="rounded-3xl border border-ink/10 bg-white p-6 shadow-sm sm:p-7">
              <h3 className="font-display text-lg font-bold text-ink">{t.pricing.yearlyTitle}</h3>
              <p className="mt-3 text-sm leading-7 text-ink-soft">{t.pricing.yearlyDesc}</p>
              <div className="mt-5 rounded-2xl bg-sakura-50/70 px-4 py-3 text-xs leading-6 text-sakura-800">
                {t.common.trialNote}
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-3xl border border-ink/10 bg-white p-6 shadow-sm sm:p-7">
            <h3 className="font-display text-lg font-bold text-ink">{t.pricing.paymentTitle}</h3>
            <p className="mt-2 text-sm leading-7 text-ink-soft">{t.pricing.paymentDesc}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(lang === 'zh' ? ['USDT', '支付宝', '微信'] : ['USDT', 'Alipay', 'WeChat Pay']).map(
                (method) => (
                  <span
                    key={method}
                    className="rounded-full border border-ink/10 bg-paper-2/60 px-3.5 py-1.5 text-xs font-medium text-ink"
                  >
                    {method}
                  </span>
                ),
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-paper py-14 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <SectionHeading title={t.pricing.faqTitle} center />
          <div className="mt-8">
            <FaqList items={t.pricing.faqs} />
          </div>
        </div>
      </section>

      <section className="bg-paper-2/60 py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <CtaBand />
        </div>
      </section>
    </>
  );
}
