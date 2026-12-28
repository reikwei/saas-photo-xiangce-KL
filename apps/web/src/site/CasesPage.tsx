import { useSite } from './context';
import { localePath } from './seo';
import { CtaBand, PageHero, SectionHeading } from './shared';

export function CasesPage() {
  const { t, lang } = useSite();
  return (
    <>
      <PageHero
        title={t.cases.title}
        subtitle={t.cases.subtitle}
        breadcrumbs={[
          { label: lang === 'zh' ? '首页' : 'Home', to: localePath(lang, '/') },
          { label: t.cases.title },
        ]}
      />

      <section className="bg-paper py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            title={lang === 'zh' ? '门店怎么说' : 'What shops say'}
            subtitle={
              lang === 'zh'
                ? '来自吉隆坡养生按摩门店的一线使用反馈，覆盖汤泉、休闲服务与酒店 SPA。'
                : 'Feedback from wellness and massage shops in Kuala Lumpur, from hot spring venues to hotel spas.'
            }
            center
          />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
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
                <div className="p-5 sm:p-6">
                  <span className="inline-flex rounded-full bg-sakura-50 px-2.5 py-1 text-[11px] font-medium text-sakura-700 ring-1 ring-sakura-100">
                    {item.category}
                  </span>
                  <h2 className="mt-3 font-display text-xl font-bold text-ink">{item.name}</h2>
                  <p className="mt-3 text-sm leading-7 text-ink-soft">“{item.quote}”</p>
                  <p className="mt-4 text-xs text-ink-soft/80">{item.author}</p>
                </div>
              </article>
            ))}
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
