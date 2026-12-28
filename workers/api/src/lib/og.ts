import type { Context } from 'hono';
import { isTenantSuspended } from '@kl-album/shared';
import type { AppEnv } from '../env';
import { mediaUrl } from './media';

const ROOT_DOMAIN = 'welotg.com';
const RESERVED_SUBDOMAINS = new Set(['www', 'p', 'photo', 'api', 'admin', 'app']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const DEFAULT_OG_IMAGE = 'https://photo.welotg.com/app/og-image.png';
const DEFAULT_TITLE = '今日在岗相册 · 樱花相册';
const DEFAULT_DESCRIPTION = '查看今日在岗技师，WhatsApp / Telegram 一键预约';

interface AlbumOgInfo {
  title: string;
  description: string;
  image: string;
  url: string;
}

interface AlbumOgRow {
  tenant_id: string;
  tenant_name: string | null;
  shop_name: string | null;
  address: string | null;
  hours: string | null;
  status: string;
  trial_ends_at: string | null;
  period_ends_at: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAlbumTarget(host: string, path: string): { slug: string | null; customHost: string | null } {
  if (host.endsWith(`.${ROOT_DOMAIN}`)) {
    const first = host.slice(0, -(ROOT_DOMAIN.length + 1));
    if (first && !first.includes('.') && !RESERVED_SUBDOMAINS.has(first)) {
      return { slug: first, customHost: null };
    }
  } else if (
    host !== ROOT_DOMAIN &&
    !LOCAL_HOSTS.has(host) &&
    !host.endsWith('.localhost') &&
    !host.endsWith('.workers.dev')
  ) {
    return { slug: null, customHost: host };
  }
  const segment = path.split('/').filter(Boolean)[0] ?? '';
  let slug = segment;
  try {
    slug = decodeURIComponent(segment);
  } catch {
    slug = segment;
  }
  slug = slug.trim().toLowerCase();
  return { slug: slug || null, customHost: null };
}

async function loadAlbumOg(c: Context<AppEnv>, host: string, path: string): Promise<AlbumOgInfo> {
  const reqUrl = new URL(c.req.url);
  const ogUrl = `${reqUrl.origin}${reqUrl.pathname}`;
  const fallback: AlbumOgInfo = {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    image: DEFAULT_OG_IMAGE,
    url: ogUrl,
  };
  try {
    const { slug, customHost } = resolveAlbumTarget(host, path);
    if (!slug && !customHost) return fallback;
    const selectSql = `SELECT t.id AS tenant_id, t.name AS tenant_name, t.status AS status, t.trial_ends_at AS trial_ends_at, t.period_ends_at AS period_ends_at, s.shop_name AS shop_name, s.address AS address, s.hours AS hours
       FROM tenants t
       LEFT JOIN shop_settings s ON s.tenant_id = t.id`;
    const row = customHost
      ? await c.env.DB.prepare(`${selectSql} WHERE lower(t.custom_domain) = ? LIMIT 1`)
          .bind(customHost)
          .first<AlbumOgRow>()
      : await c.env.DB.prepare(`${selectSql} WHERE t.slug = ? LIMIT 1`)
          .bind(slug)
          .first<AlbumOgRow>();
    if (!row || isTenantSuspended(row)) return fallback;

    const shopName = (row.shop_name ?? row.tenant_name ?? '').trim();
    const title = shopName ? `${shopName} · 今日在岗相册` : DEFAULT_TITLE;
    const parts = [row.address, row.hours].map((v) => (v ?? '').trim()).filter(Boolean);
    const description = parts.length > 0 ? parts.join(' · ') : DEFAULT_DESCRIPTION;

    let image = DEFAULT_OG_IMAGE;
    const media = await c.env.DB.prepare(
      `SELECT m.r2_key AS r2_key
       FROM media m
       JOIN staff st ON st.id = m.staff_id AND st.tenant_id = m.tenant_id
       WHERE m.tenant_id = ? AND m.type = 'image' AND st.active = 1 AND st.status != 'off'
       ORDER BY st.sort ASC, st.code ASC, m.sort ASC, m.created_at ASC
       LIMIT 1`,
    )
      .bind(row.tenant_id)
      .first<{ r2_key: string }>();
    if (media?.r2_key) {
      const url = mediaUrl(c.env, media.r2_key);
      image = url.startsWith('/') ? `${reqUrl.origin}${url}` : url;
    }
    return { title, description, image, url: ogUrl };
  } catch {
    return fallback;
  }
}

function buildOgTags(og: AlbumOgInfo): string {
  const title = escapeHtml(og.title);
  const description = escapeHtml(og.description);
  const image = escapeHtml(og.image);
  const url = escapeHtml(og.url);
  return [
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="樱花相册" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
  ].join('\n    ');
}

export async function injectAlbumOg(c: Context<AppEnv>, res: Response): Promise<Response> {
  if (c.req.method !== 'GET') return res;
  const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.includes('text/html')) return res;

  const html = await res.text();
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  if (!/<\/head>/i.test(html)) {
    return new Response(html, { status: res.status, headers });
  }

  const host = new URL(c.req.url).hostname.toLowerCase();
  const og = await loadAlbumOg(c, host, c.req.path);
  const tags = buildOgTags(og);
  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(og.title)}</title>`);
  out = out.replace(/<\/head>/i, `    ${tags}\n  </head>`);
  return new Response(out, { status: res.status, headers });
}
