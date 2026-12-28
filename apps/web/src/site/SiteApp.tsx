import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { SITE_LANG_KEY, siteDicts, type SiteLang } from './content';
import { SiteContext, useSite } from './context';
import { CONTACT_EMAIL, LOGIN_URL, SIGNUP_URL, TELEGRAM_URL } from './shared';
import { HomePage } from './HomePage';
import { PricingPage } from './PricingPage';
import { CasesPage } from './CasesPage';
import { FaqPage } from './FaqPage';
import { PrivacyPage, TermsPage } from './LegalPages';
import { TgallPage } from './TgallPage';

function readSavedLang(): SiteLang {
  try {
    return localStorage.getItem(SITE_LANG_KEY) === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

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
  const { t } = useSite();
  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-20 text-center">
      <p className="text-6xl font-black tracking-tight text-red-500">404</p>
      <h1 className="mt-4 text-2xl font-bold text-zinc-900">{t.notFound.title}</h1>
      <p className="mt-2 text-sm text-zinc-500">{t.notFound.desc}</p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center justify-center rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
      >
        {t.notFound.cta}
      </Link>
    </section>
  );
}

export function SiteApp() {
  const [lang, setLangState] = useState<SiteLang>(readSavedLang);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const t = siteDicts[lang];

  const setLang = (next: SiteLang) => {
    setLangState(next);
    try {
      localStorage.setItem(SITE_LANG_KEY, next);
    } catch {
      // storage may be unavailable
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  useEffect(() => {
    const path = location.pathname.replace(/\/+$/, '') || '/';
    let title = `${t.brandSub} · ${t.brand}`;
    if (path === '/pricing') title = `${t.pricing.title} · ${t.brand}`;
    else if (path === '/cases') title = `${t.cases.title} · ${t.brand}`;
    else if (path === '/faq') title = `${t.faq.title} · ${t.brand}`;
    else if (path === '/privacy') title = `${t.privacy.title} · ${t.brand}`;
    else if (path === '/terms') title = `${t.terms.title} · ${t.brand}`;
    else if (path === '/tgall') title = '今日在岗 · 樱花相册';
    else if (path !== '/') title = `${t.notFound.title} · ${t.brand}`;
    document.title = title;
  }, [location.pathname, t]);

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

  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);

  const navItems = [
    { to: '/', label: t.nav.home, end: true },
    { to: '/pricing', label: t.nav.pricing },
    { to: '/cases', label: t.nav.cases },
    { to: '/faq', label: t.nav.faq },
  ];

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-red-50 text-red-700' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
    }`;

  const isTgall = location.pathname.replace(/\/+$/, '') === '/tgall';

  if (isTgall) {
    return (
      <SiteContext.Provider value={value}>
        <TgallPage />
      </SiteContext.Provider>
    );
  }

  return (
    <SiteContext.Provider value={value}>
      <div className="min-h-screen bg-white text-zinc-900">
        <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <Link to="/" className="flex min-w-0 items-center gap-2.5" data-testid="site-brand">
              <img
                src="/app/logo.png"
                alt="樱花相册"
                className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm"
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold leading-tight text-zinc-900">
                  {t.brand}
                </span>
              </span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="主导航">
              {navItems.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <div
                className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-medium"
                role="group"
                aria-label="语言切换"
              >
                <button
                  type="button"
                  data-testid="site-lang-zh"
                  onClick={() => setLang('zh')}
                  aria-pressed={lang === 'zh'}
                  className={`rounded-full px-2.5 py-1 transition ${
                    lang === 'zh' ? 'bg-white text-red-700 shadow-sm' : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  中
                </button>
                <button
                  type="button"
                  data-testid="site-lang-en"
                  onClick={() => setLang('en')}
                  aria-pressed={lang === 'en'}
                  className={`rounded-full px-2.5 py-1 transition ${
                    lang === 'en' ? 'bg-white text-red-700 shadow-sm' : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  EN
                </button>
              </div>
              <a
                href={LOGIN_URL}
                className="hidden rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 sm:inline-flex"
              >
                {t.cta.login}
              </a>
              <a
                href={SIGNUP_URL}
                className="hidden rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 sm:inline-flex"
              >
                {t.cta.trial}
              </a>
              <button
                type="button"
                data-testid="site-menu-btn"
                onClick={() => setMenuOpen((v) => !v)}
                className="rounded-lg p-2 text-zinc-600 transition hover:bg-zinc-100 md:hidden"
                aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
                aria-expanded={menuOpen}
              >
                <MenuIcon open={menuOpen} />
              </button>
            </div>
          </div>

          {menuOpen ? (
            <div className="border-t border-zinc-200 bg-white px-4 py-3 md:hidden">
              <nav className="space-y-1" aria-label="移动端导航">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `block rounded-lg px-3 py-2 text-sm font-medium ${
                        isActive ? 'bg-red-50 text-red-700' : 'text-zinc-700 hover:bg-zinc-100'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
              <div className="mt-3 flex flex-col gap-2 border-t border-zinc-100 pt-3">
                <a
                  href={SIGNUP_URL}
                  className="inline-flex items-center justify-center rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  {t.cta.trial}
                </a>
                <a
                  href={LOGIN_URL}
                  className="inline-flex items-center justify-center rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-800"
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
            <Route path="/tgall" element={<TgallPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>

        <footer className="bg-zinc-950 text-zinc-400">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-2.5">
                <img
                  src="/app/logo.png"
                  alt="樱花相册"
                  className="h-9 w-9 shrink-0 rounded-xl object-cover"
                />
                <div>
                  <p className="text-sm font-bold text-white">{t.brand}</p>
                </div>
              </div>
              <p className="mt-3 max-w-xs text-xs leading-5 text-zinc-500">{t.footer.tagline}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {t.footer.contact}
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white">
                    {t.common.email}
                  </a>
                </li>
                <li>
                  <a href={TELEGRAM_URL} target="_blank" rel="noreferrer" className="hover:text-white">
                    Telegram {t.common.telegram}
                  </a>
                </li>
                <li>
                  <Link to="/pricing" className="hover:text-white">
                    {t.nav.pricing}
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="hover:text-white">
                    {t.nav.faq}
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {t.brand}
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/privacy" data-testid="footer-privacy" className="hover:text-white">
                    {t.footer.privacy}
                  </Link>
                </li>
                <li>
                  <Link to="/terms" data-testid="footer-terms" className="hover:text-white">
                    {t.footer.terms}
                  </Link>
                </li>
                <li>
                  <a href={SIGNUP_URL} className="hover:text-white">
                    {t.cta.trial}
                  </a>
                </li>
                <li>
                  <a href={LOGIN_URL} className="hover:text-white">
                    {t.cta.login}
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-white/10">
            <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 px-4 py-4 text-center text-xs text-zinc-500 sm:px-6">
              <span data-testid="site-footer-rights">{t.footer.rights}</span>
              <span data-testid="site-footer-tagline" className="text-[11px] text-zinc-600">
                {t.footer.tagline2}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </SiteContext.Provider>
  );
}
