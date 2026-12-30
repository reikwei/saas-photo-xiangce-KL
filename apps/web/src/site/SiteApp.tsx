import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { siteDicts, type SiteLang } from './content';
import { SiteContext, useSite } from './context';
import { CONTACT_EMAIL, LOGIN_URL, SIGNUP_URL, TELEGRAM_URL } from './shared';
import { applySeo, localePath, PAGE_PATHS, parsePath, type PageKey } from './seo';
import { HomePage } from './HomePage';
import { PricingPage } from './PricingPage';
import { CasesPage } from './CasesPage';
import { FaqPage } from './FaqPage';
import { PrivacyPage, TermsPage } from './LegalPages';
import { TgallPage } from './TgallPage';

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
      {open ? (
        <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
      )}
    </svg>
  );
}

function NotFoundPage() {
  const { t, lang } = useSite();
  return (
    <section className="relative flex min-h-[60vh] flex-col items-center justify-center overflow-hidden px-4 py-20 text-center">
      <div className="pointer-events-none absolute -top-20 h-64 w-64 rounded-full bg-sakura-200/50 blur-3xl" />
      <p className="relative font-display text-7xl font-black tracking-tight text-sakura-600">404</p>
      <h1 className="relative mt-4 font-display text-2xl font-bold text-ink">{t.notFound.title}</h1>
      <p className="relative mt-2 text-sm text-ink-soft">{t.notFound.desc}</p>
      <div className="relative mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          to={localePath(lang, '/')}
          className="inline-flex items-center justify-center rounded-full bg-sakura-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sakura-700"
        >
          {t.notFound.cta}
        </Link>
        <Link
          to={localePath(lang, '/pricing')}
          className="inline-flex items-center justify-center rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-sakura-300 hover:text-sakura-700"
        >
          {t.nav.pricing}
        </Link>
      </div>
    </section>
  );
}

function SiteShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { lang, t } = useSite();
  const parsed = parsePath(location.pathname);
  const altLang: SiteLang = lang === 'zh' ? 'en' : 'zh';
  const altPath =
    parsed.page === 'notFound'
      ? localePath(altLang, '/')
      : localePath(altLang, PAGE_PATHS[parsed.page as PageKey]);

  useEffect(() => {
    setMenuOpen(false);
    if (location.hash) {
      const el = document.getElementById(location.hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }, [location.pathname, location.hash]);

  const navItems = [
    { to: localePath(lang, '/'), label: t.nav.home, end: true },
    { to: `${localePath(lang, '/')}#features`, label: t.nav.features, hash: true },
    { to: localePath(lang, '/pricing'), label: t.nav.pricing },
    { to: localePath(lang, '/cases'), label: t.nav.cases },
    { to: localePath(lang, '/faq'), label: t.nav.faq },
  ];

  const navClass = (isActive: boolean) =>
    `rounded-full px-3.5 py-2 text-sm font-medium transition ${
      isActive ? 'bg-sakura-50 text-sakura-700' : 'text-ink-soft hover:bg-ink/5 hover:text-ink'
    }`;

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-40 border-b border-ink/10 bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to={localePath(lang, '/')} className="flex min-w-0 items-center gap-2.5" data-testid="site-brand">
            <img
              src="/app/logo.webp"
              alt={t.brand}
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-ink/10"
              loading="lazy"
              decoding="async"
            />
            <span className="min-w-0">
              <span className="block truncate font-display text-base font-bold leading-tight text-ink">
                {t.brand}
              </span>
              <span className="block truncate text-[10px] font-medium uppercase tracking-[0.14em] text-ink-soft">
                {t.brandSub}
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label={lang === 'zh' ? '主导航' : 'Main navigation'}>
            {navItems.map((item) =>
              item.hash ? (
                <Link key={item.label} to={item.to} className={navClass(false)}>
                  {item.label}
                </Link>
              ) : (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => navClass(isActive)}>
                  {item.label}
                </NavLink>
              ),
            )}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <div
              className="inline-flex items-center rounded-full border border-ink/10 bg-white/70 p-0.5 text-xs font-medium"
              role="group"
              aria-label={lang === 'zh' ? '语言切换' : 'Language switch'}
            >
              <Link
                to={localePath('zh', parsed.page === 'notFound' ? '/' : PAGE_PATHS[parsed.page as PageKey])}
                data-testid="site-lang-zh"
                aria-current={lang === 'zh' ? 'true' : undefined}
                className={`rounded-full px-2.5 py-1 transition ${
                  lang === 'zh' ? 'bg-white text-sakura-700 shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                中
              </Link>
              <Link
                to={localePath('en', parsed.page === 'notFound' ? '/' : PAGE_PATHS[parsed.page as PageKey])}
                data-testid="site-lang-en"
                aria-current={lang === 'en' ? 'true' : undefined}
                className={`rounded-full px-2.5 py-1 transition ${
                  lang === 'en' ? 'bg-white text-sakura-700 shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                EN
              </Link>
            </div>
            <a
              href={LOGIN_URL}
              className="hidden rounded-full px-3 py-2 text-sm font-medium text-ink-soft transition hover:bg-ink/5 hover:text-ink sm:inline-flex"
            >
              {t.cta.login}
            </a>
            <a
              href={SIGNUP_URL}
              className="hidden rounded-full bg-sakura-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-sakura-600/20 transition hover:bg-sakura-700 sm:inline-flex"
            >
              {t.cta.trial}
            </a>
            <button
              type="button"
              data-testid="site-menu-btn"
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded-full p-2 text-ink-soft transition hover:bg-ink/5 lg:hidden"
              aria-label={menuOpen ? (lang === 'zh' ? '关闭菜单' : 'Close menu') : lang === 'zh' ? '打开菜单' : 'Open menu'}
              aria-expanded={menuOpen}
            >
              <MenuIcon open={menuOpen} />
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div className="border-t border-ink/10 bg-paper px-4 py-4 lg:hidden">
            <nav className="space-y-1" aria-label={lang === 'zh' ? '移动端导航' : 'Mobile navigation'}>
              {navItems.map((item) =>
                item.hash ? (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-xl px-3 py-2.5 text-sm font-medium text-ink-soft hover:bg-ink/5"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `block rounded-xl px-3 py-2.5 text-sm font-medium ${
                        isActive ? 'bg-sakura-50 text-sakura-700' : 'text-ink-soft hover:bg-ink/5'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ),
              )}
            </nav>
            <div className="mt-4 flex flex-col gap-2 border-t border-ink/10 pt-4">
              <a
                href={SIGNUP_URL}
                className="inline-flex items-center justify-center rounded-full bg-sakura-600 px-4 py-3 text-sm font-semibold text-white"
              >
                {t.cta.trial}
              </a>
              <a
                href={LOGIN_URL}
                className="inline-flex items-center justify-center rounded-full border border-ink/15 px-4 py-3 text-sm font-semibold text-ink"
              >
                {t.cta.login}
              </a>
            </div>
          </div>
        ) : null}
      </header>

      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/cases" element={<CasesPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/en" element={<HomePage />} />
          <Route path="/en/pricing" element={<PricingPage />} />
          <Route path="/en/cases" element={<CasesPage />} />
          <Route path="/en/faq" element={<FaqPage />} />
          <Route path="/en/privacy" element={<PrivacyPage />} />
          <Route path="/en/terms" element={<TermsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <footer className="relative overflow-hidden bg-ink text-zinc-400">
        <div className="pointer-events-none absolute -right-24 top-0 h-64 w-64 rounded-full bg-sakura-600/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_0.8fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <img
                src="/app/logo.webp"
                alt={t.brand}
                width={36}
                height={36}
                className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-white/10"
                loading="lazy"
                decoding="async"
              />
              <div>
                <p className="font-display text-base font-bold text-white">{t.brand}</p>
                <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">{t.brandSub}</p>
              </div>
            </div>
            <p className="mt-4 max-w-xs text-xs leading-6 text-zinc-500">{t.footer.tagline}</p>
            <p className="mt-1 max-w-xs text-xs leading-6 text-zinc-600">{t.footer.tagline2}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">{t.footer.product}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to={localePath(lang, '/')} className="transition hover:text-white">
                  {t.nav.home}
                </Link>
              </li>
              <li>
                <Link to={`${localePath(lang, '/')}#features`} className="transition hover:text-white">
                  {t.nav.features}
                </Link>
              </li>
              <li>
                <Link to={localePath(lang, '/pricing')} className="transition hover:text-white">
                  {t.nav.pricing}
                </Link>
              </li>
              <li>
                <Link to={localePath(lang, '/cases')} className="transition hover:text-white">
                  {t.nav.cases}
                </Link>
              </li>
              <li>
                <Link to={localePath(lang, '/faq')} className="transition hover:text-white">
                  {t.nav.faq}
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">{t.footer.support}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to={localePath(lang, '/privacy')} data-testid="footer-privacy" className="transition hover:text-white">
                  {t.footer.privacy}
                </Link>
              </li>
              <li>
                <Link to={localePath(lang, '/terms')} data-testid="footer-terms" className="transition hover:text-white">
                  {t.footer.terms}
                </Link>
              </li>
              <li>
                <a href={SIGNUP_URL} className="transition hover:text-white">
                  {t.cta.trial}
                </a>
              </li>
              <li>
                <a href={LOGIN_URL} className="transition hover:text-white">
                  {t.cta.login}
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">{t.footer.contact}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a href={`mailto:${CONTACT_EMAIL}`} className="transition hover:text-white">
                  {t.common.email}
                </a>
              </li>
              <li>
                <a href={TELEGRAM_URL} target="_blank" rel="noreferrer" className="transition hover:text-white">
                  Telegram {t.common.telegram}
                </a>
              </li>
              <li className="text-xs text-zinc-500">{t.common.supportHours}</li>
            </ul>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">{t.footer.language}</p>
            <div className="mt-2 flex items-center gap-3 text-sm">
              <Link
                to={localePath('zh', parsed.page === 'notFound' ? '/' : PAGE_PATHS[parsed.page as PageKey])}
                className={lang === 'zh' ? 'font-semibold text-white' : 'transition hover:text-white'}
              >
                中文
              </Link>
              <span className="text-zinc-700">/</span>
              <Link
                to={localePath('en', parsed.page === 'notFound' ? '/' : PAGE_PATHS[parsed.page as PageKey])}
                className={lang === 'en' ? 'font-semibold text-white' : 'transition hover:text-white'}
              >
                English
              </Link>
            </div>
          </div>
        </div>
        <div className="relative border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-1.5 px-4 py-5 text-center text-xs text-zinc-500 sm:px-6">
            <span data-testid="site-footer-rights">{t.footer.rights}</span>
            <span data-testid="site-footer-tagline" className="text-[11px] text-zinc-600">
              {t.footer.tagline2}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function SiteApp() {
  const location = useLocation();
  const parsed = parsePath(location.pathname);
  const lang = parsed.lang;
  const t = siteDicts[lang];
  const value = useMemo(() => ({ lang, t }), [lang, t]);
  const isTgall = location.pathname.replace(/\/+$/, '') === '/tgall';

  useEffect(() => {
    if (isTgall) return;
    applySeo(location.pathname);
  }, [location.pathname, isTgall]);

  if (isTgall) {
    return (
      <SiteContext.Provider value={value}>
        <TgallPage />
      </SiteContext.Provider>
    );
  }

  return (
    <SiteContext.Provider value={value}>
      <SiteShell />
    </SiteContext.Provider>
  );
}
