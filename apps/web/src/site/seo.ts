import { allFaqs, siteDicts, type SiteDict, type SiteFaq, type SiteLang } from './content';

export const SITE_ORIGIN = 'https://photo.welotg.com';
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/app/og-image.png`;

export const PAGE_PATHS = {
  home: '/',
  pricing: '/pricing',
  cases: '/cases',
  faq: '/faq',
  privacy: '/privacy',
  terms: '/terms',
} as const;

export type PageKey = keyof typeof PAGE_PATHS;

export interface RouteMeta {
  lang: SiteLang;
  page: PageKey | 'notFound';
  basePath: string;
  path: string;
  canonical: string;
  title: string;
  description: string;
  keywords: string;
  noindex: boolean;
  status: number;
}

export function localePath(lang: SiteLang, path: string): string {
  if (lang === 'zh') return path;
  if (path === '/') return '/en';
  return `/en${path}`;
}

export function parsePath(pathname: string): { lang: SiteLang; page: PageKey | 'notFound'; basePath: string } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  let lang: SiteLang = 'zh';
  let base = clean;
  if (clean === '/en') {
    lang = 'en';
    base = '/';
  } else if (clean.startsWith('/en/')) {
    lang = 'en';
    base = clean.slice(3) || '/';
  }
  const entry = (Object.entries(PAGE_PATHS) as Array<[PageKey, string]>).find(([, p]) => p === base);
  return { lang, page: entry ? entry[0] : 'notFound', basePath: base };
}

export function getRouteMeta(pathname: string): RouteMeta {
  const { lang, page, basePath } = parsePath(pathname);
  const dict = siteDicts[lang];
  if (page === 'notFound') {
    const seo = dict.seo.notFound;
    return {
      lang,
      page,
      basePath,
      path: basePath,
      canonical: '',
      title: seo.title,
      description: seo.description,
      keywords: seo.keywords,
      noindex: true,
      status: 404,
    };
  }
  const seo = dict.seo[page];
  const path = localePath(lang, PAGE_PATHS[page]);
  return {
    lang,
    page,
    basePath: PAGE_PATHS[page],
    path,
    canonical: `${SITE_ORIGIN}${path === '/' ? '/' : path}`,
    title: seo.title,
    description: seo.description,
    keywords: seo.keywords,
    noindex: false,
    status: 200,
  };
}

export function getLcpImage(pathname: string): string | null {
  const meta = getRouteMeta(pathname);
  return meta.page === 'home' ? '/app/site/staff-1.jpg' : null;
}

function alternateName(dict: SiteDict, lang: SiteLang): string {
  return lang === 'zh' ? 'Sakura Album' : '樱花相册';
}

function organizationNode(dict: SiteDict, lang: SiteLang) {
  return {
    '@type': 'Organization',
    '@id': `${SITE_ORIGIN}/#organization`,
    name: dict.brand,
    alternateName: alternateName(dict, lang),
    url: `${SITE_ORIGIN}/`,
    logo: `${SITE_ORIGIN}/app/logo.png`,
    email: 'photoadmin@welotg.com',
    sameAs: ['https://t.me/welo001'],
    areaServed: { '@type': 'Place', name: 'Kuala Lumpur, Malaysia' },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: 'photoadmin@welotg.com',
        availableLanguage: ['zh-CN', 'en'],
      },
    ],
  };
}

function websiteNode(dict: SiteDict, lang: SiteLang) {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_ORIGIN}/#website`,
    url: `${SITE_ORIGIN}/`,
    name: dict.brand,
    alternateName: alternateName(dict, lang),
    inLanguage: ['zh-CN', 'en'],
    publisher: { '@id': `${SITE_ORIGIN}/#organization` },
  };
}

function softwareApplicationNode(dict: SiteDict, lang: SiteLang) {
  return {
    '@type': 'SoftwareApplication',
    '@id': `${SITE_ORIGIN}/#software`,
    name: dict.brand,
    alternateName: alternateName(dict, lang),
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: lang === 'zh' ? '今日在岗相册 / 技师展示' : "Today's Staff Album",
    operatingSystem: 'Web',
    url: `${SITE_ORIGIN}/`,
    description: dict.seo.home.description,
    inLanguage: ['zh-CN', 'en'],
    featureList: dict.home.features.map((feature) => feature.title),
    offers: dict.pricing.plans.map((plan) => ({
      '@type': 'Offer',
      name: plan.name,
      price: plan.month.match(/\d+/)?.[0] ?? '0',
      priceCurrency: 'USD',
      description: `${plan.month} (billed in USDT); ${plan.year}`,
      url: `${SITE_ORIGIN}${localePath(lang, '/pricing')}`,
    })),
  };
}

function faqNode(items: SiteFaq[]) {
  return {
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.link
          ? `${item.a} ${item.link.text}${item.aAfter ? ` ${item.aAfter}` : ''} (${item.link.href})`
          : item.a,
      },
    })),
  };
}

function breadcrumbNode(lang: SiteLang, page: PageKey, dict: SiteDict) {
  const homeName = lang === 'zh' ? '首页' : 'Home';
  const items: Array<{ name: string; url: string }> = [
    { name: homeName, url: `${SITE_ORIGIN}${localePath(lang, '/')}` },
  ];
  const pageName =
    page === 'pricing'
      ? dict.pricing.title
      : page === 'cases'
        ? dict.cases.title
        : page === 'faq'
          ? dict.faq.title
          : page === 'privacy'
            ? dict.privacy.title
            : page === 'terms'
              ? dict.terms.title
              : '';
  if (pageName) {
    items.push({ name: pageName, url: `${SITE_ORIGIN}${localePath(lang, PAGE_PATHS[page])}` });
  }
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildJsonLd(pathname: string): Record<string, unknown> | null {
  const meta = getRouteMeta(pathname);
  if (meta.page === 'notFound') return null;
  const dict = siteDicts[meta.lang];
  const graph: unknown[] = [organizationNode(dict, meta.lang), websiteNode(dict, meta.lang)];
  if (meta.page === 'home' || meta.page === 'pricing') {
    graph.push(softwareApplicationNode(dict, meta.lang));
  }
  if (meta.page === 'home') {
    graph.push(faqNode(allFaqs(dict).slice(0, 5)));
  } else if (meta.page === 'pricing') {
    graph.push(faqNode(dict.pricing.faqs));
  } else if (meta.page === 'faq') {
    graph.push(faqNode(allFaqs(dict)));
  }
  if (meta.page !== 'home') {
    graph.push(breadcrumbNode(meta.lang, meta.page, dict));
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildHeadTags(pathname: string, options: { jsonLd?: boolean } = {}): string {
  const meta = getRouteMeta(pathname);
  const dict = siteDicts[meta.lang];
  const tags: string[] = [];
  tags.push(`<title>${escapeHtml(meta.title)}</title>`);
  tags.push(`<meta name="description" content="${escapeHtml(meta.description)}" />`);
  if (meta.keywords) tags.push(`<meta name="keywords" content="${escapeHtml(meta.keywords)}" />`);
  tags.push(
    `<meta name="robots" content="${meta.noindex ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'}" />`,
  );
  if (!meta.noindex) {
    tags.push(`<link rel="canonical" href="${escapeHtml(meta.canonical)}" />`);
    const zhUrl = `${SITE_ORIGIN}${localePath('zh', meta.basePath)}`;
    const enUrl = `${SITE_ORIGIN}${localePath('en', meta.basePath)}`;
    tags.push(`<link rel="alternate" hreflang="zh-CN" href="${escapeHtml(zhUrl)}" />`);
    tags.push(`<link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}" />`);
    tags.push(`<link rel="alternate" hreflang="x-default" href="${escapeHtml(zhUrl)}" />`);
  }
  tags.push(`<meta property="og:type" content="website" />`);
  tags.push(`<meta property="og:site_name" content="${escapeHtml(dict.brand)}" />`);
  tags.push(`<meta property="og:locale" content="${meta.lang === 'zh' ? 'zh_CN' : 'en_US'}" />`);
  tags.push(`<meta property="og:locale:alternate" content="${meta.lang === 'zh' ? 'en_US' : 'zh_CN'}" />`);
  tags.push(`<meta property="og:title" content="${escapeHtml(meta.title)}" />`);
  tags.push(`<meta property="og:description" content="${escapeHtml(meta.description)}" />`);
  if (!meta.noindex) tags.push(`<meta property="og:url" content="${escapeHtml(meta.canonical)}" />`);
  tags.push(`<meta property="og:image" content="${DEFAULT_OG_IMAGE}" />`);
  tags.push(`<meta property="og:image:secure_url" content="${DEFAULT_OG_IMAGE}" />`);
  tags.push(`<meta property="og:image:type" content="image/png" />`);
  tags.push(`<meta property="og:image:width" content="1200" />`);
  tags.push(`<meta property="og:image:height" content="630" />`);
  tags.push(`<meta property="og:image:alt" content="${escapeHtml(dict.brand)}" />`);
  tags.push(`<meta name="twitter:card" content="summary_large_image" />`);
  tags.push(`<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`);
  tags.push(`<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`);
  tags.push(`<meta name="twitter:image" content="${DEFAULT_OG_IMAGE}" />`);
  if (options.jsonLd !== false) {
    const jsonLd = buildJsonLd(pathname);
    if (jsonLd) {
      tags.push(
        `<script type="application/ld+json" id="site-jsonld">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
      );
    }
  }
  return tags.join('\n    ');
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!content) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string | null): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!href) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
}

function addAlternate(hreflang: string, href: string): void {
  const el = document.createElement('link');
  el.rel = 'alternate';
  el.hreflang = hreflang;
  el.href = href;
  el.setAttribute('data-seo-alt', '1');
  document.head.appendChild(el);
}

export function applySeo(pathname: string): void {
  if (typeof document === 'undefined') return;
  const meta = getRouteMeta(pathname);
  const dict = siteDicts[meta.lang];
  document.title = meta.title;
  document.documentElement.lang = meta.lang === 'zh' ? 'zh-CN' : 'en';
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'keywords', meta.keywords);
  upsertMeta('name', 'robots', meta.noindex ? 'noindex,nofollow' : 'index,follow,max-image-preview:large');
  upsertLink('canonical', meta.noindex ? null : meta.canonical);
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
  if (!meta.noindex) {
    const zhUrl = `${SITE_ORIGIN}${localePath('zh', meta.basePath)}`;
    const enUrl = `${SITE_ORIGIN}${localePath('en', meta.basePath)}`;
    addAlternate('zh-CN', zhUrl);
    addAlternate('en', enUrl);
    addAlternate('x-default', zhUrl);
  }
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:site_name', dict.brand);
  upsertMeta('property', 'og:locale', meta.lang === 'zh' ? 'zh_CN' : 'en_US');
  upsertMeta('property', 'og:locale:alternate', meta.lang === 'zh' ? 'en_US' : 'zh_CN');
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', meta.noindex ? '' : meta.canonical);
  upsertMeta('property', 'og:image', DEFAULT_OG_IMAGE);
  upsertMeta('property', 'og:image:width', '1200');
  upsertMeta('property', 'og:image:height', '630');
  upsertMeta('property', 'og:image:alt', dict.brand);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', DEFAULT_OG_IMAGE);
  const jsonLd = buildJsonLd(pathname);
  let script = document.getElementById('site-jsonld') as HTMLScriptElement | null;
  if (!jsonLd) {
    script?.remove();
    return;
  }
  if (!script) {
    script = document.createElement('script');
    script.id = 'site-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(jsonLd);
}
