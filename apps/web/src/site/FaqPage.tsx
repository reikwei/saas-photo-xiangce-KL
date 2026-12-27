import { useSite } from './context';
import {
  CONTACT_EMAIL,
  FaqList,
  SectionHeading,
  TrialLink,
  WHATSAPP_URL,
} from './shared';

export function FaqPage() {
  const { t, lang } = useSite();
  return (
    <>
      <section className="border-b border-zinc-200 bg-[#faf9f6] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={lang === 'zh' ? '常见问题' : 'FAQ'}
            title={t.faq.title}
            subtitle={t.faq.subtitle}
          />
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <FaqList items={t.faq.items} />

          <div className="mt-8 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 sm:p-6">
            <h2 className="text-base font-bold text-zinc-900">{t.faq.stillTitle}</h2>
            <p className="mt-1.5 text-sm leading-6 text-zinc-600">{t.faq.stillDesc}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <TrialLink />
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50"
              >
                WhatsApp {t.common.whatsapp}
              </a>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-sm font-medium text-emerald-700 hover:underline"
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
