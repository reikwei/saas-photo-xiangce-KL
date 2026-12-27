import { useSite } from './context';
import type { SiteSection } from './content';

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
  return (
    <>
      <section className="border-b border-zinc-200 bg-[#faf9f6] py-10 sm:py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{title}</h1>
          <p className="mt-2 text-xs text-zinc-500">{updated}</p>
        </div>
      </section>
      <section className="bg-white py-10 sm:py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <p className="text-sm leading-7 text-zinc-700">{intro}</p>
          <div className="mt-8 space-y-8">
            {sections.map((section) => (
              <div key={section.heading}>
                <h2 className="text-base font-bold text-zinc-900">{section.heading}</h2>
                <div className="mt-2 space-y-2">
                  {section.paragraphs.map((p, i) => (
                    <p key={i} className="text-sm leading-7 text-zinc-600">
                      {p}
                    </p>
                  ))}
                </div>
              </div>
            ))}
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
