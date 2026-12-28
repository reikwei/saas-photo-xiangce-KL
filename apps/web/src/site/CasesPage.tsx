import { useSite } from './context';
import { CtaBand, SectionHeading } from './shared';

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
          <div className="grid gap-5 md:grid-cols-3">
            {t.cases.items.map((c) => (
              <div key={c.id} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                <div className="aspect-[4/3] overflow-hidden border-b border-zinc-100 bg-zinc-100">
                  <img
                    src={c.image}
                    alt={c.name}
                    className="h-full w-full object-cover"
                    style={c.position ? { objectPosition: c.position } : undefined}
                    loading="lazy"
                  />
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="text-base font-bold text-zinc-900">{c.name}</h3>
                    <span className="text-xs text-zinc-500">{c.category}</span>
                  </div>
                  <p className="mt-2.5 text-sm leading-6 text-zinc-700">{c.quote}</p>
                  <p className="mt-2 text-xs text-zinc-500">{c.author}</p>
                </div>
              </div>
            ))}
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
