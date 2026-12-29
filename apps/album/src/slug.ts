const RESERVED_SUBDOMAINS = new Set(['www', 'p', 'photo', 'api', 'admin', 'app']);
const ROOT_DOMAIN = 'welotg.com';
const CHAN_KEY = 'kl_album_chan';
const SID_KEY = 'kl_album_sid';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const PARAM_RE = /^[A-Za-z0-9_.-]{1,64}$/;

export interface RouteInfo {
  slug: string;
  chan: string | null;
  sid: string | null;
  customHost: string | null;
}

export function isLocalHost(host: string): boolean {
  return LOCAL_HOSTS.has(host) || host.endsWith('.localhost');
}

function normalizeParam(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return PARAM_RE.test(trimmed) ? trimmed : null;
}

export function resolveRoute(
  loc: Pick<Location, 'hostname' | 'pathname' | 'search'> = window.location,
): RouteInfo {
  const host = loc.hostname.toLowerCase();
  let slug = '';
  let customHost: string | null = null;

  if (host.endsWith(`.${ROOT_DOMAIN}`)) {
    const first = host.slice(0, -(ROOT_DOMAIN.length + 1));
    if (first && !first.includes('.') && !RESERVED_SUBDOMAINS.has(first)) {
      slug = first;
    }
  } else if (host !== ROOT_DOMAIN && !isLocalHost(host)) {
    customHost = host;
  }

  if (!slug && !customHost) {
    const segment = loc.pathname.split('/').filter(Boolean)[0] ?? '';
    try {
      slug = decodeURIComponent(segment);
    } catch {
      slug = segment;
    }
    slug = slug.trim().toLowerCase();
  }

  let chan: string | null = null;
  let sid: string | null = null;
  try {
    const params = new URLSearchParams(loc.search);
    chan = normalizeParam(params.get('chan'));
    sid = normalizeParam(params.get('sid'));
  } catch {
    chan = null;
    sid = null;
  }

  return { slug, chan, sid, customHost };
}

function resolveParam(slug: string, key: string, urlValue: string | null): string | null {
  const storageKey = `${key}:${slug}`;
  try {
    if (urlValue) {
      sessionStorage.setItem(storageKey, urlValue);
      return urlValue;
    }
    const stored = sessionStorage.getItem(storageKey);
    return normalizeParam(stored);
  } catch {
    return urlValue;
  }
}

export function resolveChan(slug: string, urlChan: string | null): string | null {
  return resolveParam(slug, CHAN_KEY, normalizeParam(urlChan));
}

export function resolveSid(slug: string, urlSid: string | null): string | null {
  return resolveParam(slug, SID_KEY, normalizeParam(urlSid));
}
