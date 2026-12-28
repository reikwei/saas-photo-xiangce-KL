import { useSite } from './context';
import { localePath } from './seo';
import {
  CONTACT_EMAIL,
  FaqList,
  PageHero,
  TELEGRAM_URL,
  TrialLink,
} from './shared';

export function FaqPage() {
  const { t, lang } = useSite();
  return (
    <>
      <PageHero
        title={t.faq.title}
        subtitle={t.faq.subtitle}
        breadcrumbs={[
          { label: lang === 'zh' ? '首页' : 'Home', to: localePath(lang, '/') },
          { label: t.faq.title },
        ]}
      />

      <section className="bg-paper py-14 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="space-y-12">
            {t.faq.groups.map((group) => (
              <div key={group.title}>
                <h2 className="font-display text-2xl font-bold text-ink">{group.title}</h2>
                <div className="mt-5">
                  <FaqList items={group.items} />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-12 rounded-3xl border border-sakura-200 bg-sakura-50/60 p-6 sm:p-8">
            <h2 className="font-display text-xl font-bold text-ink">{t.faq.stillTitle}</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">{t.faq.stillDesc}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <TrialLink />
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center rounded-full border border-ink/15 bg-white px-5 py-3 text-sm font-semibold text-ink transition hover:border-sakura-300 hover:text-sakura-700"
              >
                Telegram {t.common.telegram}
              </a>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-sm font-medium text-sakura-700 underline decoration-sakura-300 underline-offset-2 hover:text-sakura-800"
              >
                {t.common.email}
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
