import { useSite } from './context';
import { localePath } from './seo';
import type { SiteSection } from './content';
import { CONTACT_EMAIL, PageHero, TELEGRAM_URL } from './shared';

function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: string;
  sections: SiteSection[];
}) {
  const { lang } = useSite();
  return (
    <>
      <PageHero
        title={title}
        subtitle={updated}
        breadcrumbs={[
          { label: lang === 'zh' ? '首页' : 'Home', to: localePath(lang, '/') },
          { label: title },
        ]}
      />
      <section className="bg-paper py-12 sm:py-16">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[240px_1fr]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-soft">
              {lang === 'zh' ? '目录' : 'Contents'}
            </p>
            <nav className="mt-3 space-y-1.5 text-sm" aria-label={lang === 'zh' ? '页面目录' : 'On this page'}>
              {sections.map((section, index) => (
                <a
                  key={section.heading}
                  href={`#section-${index + 1}`}
                  className="block rounded-lg px-2 py-1.5 text-ink-soft transition hover:bg-sakura-50 hover:text-sakura-700"
                >
                  {section.heading}
                </a>
              ))}
            </nav>
          </aside>
          <div className="min-w-0">
            <p className="rounded-2xl border border-ink/10 bg-white/70 p-5 text-sm leading-7 text-ink-soft">
              {intro}
            </p>
            <div className="mt-8 space-y-9">
              {sections.map((section, index) => (
                <div key={section.heading} id={`section-${index + 1}`} className="scroll-mt-24">
                  <h2 className="font-display text-xl font-bold text-ink">{section.heading}</h2>
                  <div className="mt-3 space-y-2.5">
                    {section.paragraphs.map((paragraph, i) => (
                      <p key={i} className="text-sm leading-7 text-ink-soft">
                        {paragraph}
                      </p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-10 rounded-2xl border border-sakura-200 bg-sakura-50/60 p-5 text-sm leading-7 text-ink-soft">
              <p className="font-semibold text-ink">{lang === 'zh' ? '需要帮助？' : 'Need help?'}</p>
              <p className="mt-1">
                <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-sakura-700 hover:underline">
                  {CONTACT_EMAIL}
                </a>{' '}
                ·{' '}
                <a
                  href={TELEGRAM_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-sakura-700 hover:underline"
                >
                  Telegram @welo001
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function PrivacyPage() {
  const { t } = useSite();
  return (
    <LegalPage
      title={t.privacy.title}
      updated={t.privacy.updated}
      intro={t.privacy.intro}
      sections={t.privacy.sections}
    />
  );
}

export function TermsPage() {
  const { t } = useSite();
  return (
    <LegalPage
      title={t.terms.title}
      updated={t.terms.updated}
      intro={t.terms.intro}
      sections={t.terms.sections}
    />
  );
}
