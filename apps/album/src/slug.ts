const RESERVED_SUBDOMAINS = new Set(['www', 'p', 'photo', 'api', 'admin', 'app']);
const ROOT_DOMAIN = 'welotg.com';
const CHAN_KEY = 'kl_album_chan';

export interface RouteInfo {
  slug: string;
  chan: string | null;
}

export function resolveRoute(
  loc: Pick<Location, 'hostname' | 'pathname' | 'search'> = window.location,
): RouteInfo {
  const host = loc.hostname.toLowerCase();
  let slug = '';

  if (host.endsWith(`.${ROOT_DOMAIN}`)) {
    const first = host.slice(0, -(ROOT_DOMAIN.length + 1));
    if (first && !first.includes('.') && !RESERVED_SUBDOMAINS.has(first)) {
      slug = first;
    }
  }

  if (!slug) {
    const segment = loc.pathname.split('/').filter(Boolean)[0] ?? '';
    try {
      slug = decodeURIComponent(segment);
    } catch {
      slug = segment;
    }
    slug = slug.trim().toLowerCase();
  }

  let chan: string | null = null;
  try {
    chan = new URLSearchParams(loc.search).get('chan');
  } catch {
    chan = null;
  }
  const normalizedChan = chan ? chan.trim().slice(0, 20) || null : null;

  return { slug, chan: normalizedChan };
}

export function resolveChan(slug: string, urlChan: string | null): string | null {
  const key = `${CHAN_KEY}:${slug}`;
  try {
    if (urlChan) {
      sessionStorage.setItem(key, urlChan);
      return urlChan;
    }
    const stored = sessionStorage.getItem(key);
    return stored ? stored.slice(0, 20) : null;
  } catch {
    return urlChan;
  }
}
