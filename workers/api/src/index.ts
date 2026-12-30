import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv, Env } from './env';
import { publicRoutes } from './routes/public';
import { authRoutes } from './routes/auth';
import { appRoutes } from './routes/app';
import { adminRoutes } from './routes/admin';
import { signupRoutes } from './routes/signup';
import { telegramRoutes } from './routes/telegram';
import { mediaRoutes } from './routes/media';
import { leadsRoutes } from './routes/leads';
import { securityHeaders } from './middleware/security';
import { staticCache } from './middleware/staticCache';
import { csrfProtection } from './middleware/csrf';
import { basicAuthProtection } from './middleware/basicAuth';
import { HOURLY_CRON, runHourly, runScheduled } from './lib/cron';
import { injectAlbumOg } from './lib/og';

const app = new Hono<AppEnv>();

app.use('*', securityHeaders);
app.use('*', staticCache);
app.use('/admin', basicAuthProtection);
app.use('/admin/*', basicAuthProtection);
app.use('/api/admin', basicAuthProtection);
app.use('/api/admin/*', basicAuthProtection);
app.use('/api/*', csrfProtection);

app.route('/api/public', publicRoutes);
app.route('/api/auth', authRoutes);
app.route('/api/app', appRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/signup', signupRoutes);
app.route('/api/telegram', telegramRoutes);
app.route('/api/leads', leadsRoutes);
app.route('/media', mediaRoutes);

app.all('/api', (c) => c.json({ error: 'not_found' }, 404));
app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

app.all('/app', (c) => serveAppShell(c));
app.all('/app/*', (c) => serveAppShell(c));
app.all('/admin', (c) => serveAppShell(c));
app.all('/admin/*', (c) => serveAppShell(c));
app.all('/signup', (c) => serveAppShell(c));

const SITE_ROUTES = new Set([
  '/',
  '/pricing',
  '/cases',
  '/faq',
  '/privacy',
  '/terms',
  '/en',
  '/en/pricing',
  '/en/cases',
  '/en/faq',
  '/en/privacy',
  '/en/terms',
]);

const SOCIAL_BOT_RE =
  /TelegramBot|Twitterbot|facebookexternalhit|Facebot|WhatsApp|Discordbot|Slackbot|LinkedInBot|Pinterest|vkShare|SkypeUriPreview|redditbot|Embedly|Quora Link Preview|Showyoubot|outbrain|W3C_Validator/i;

app.all('*', async (c) => {
  const host = new URL(c.req.url).hostname.toLowerCase();
  const path = c.req.path;
  const isReserved =
    path === '/api' ||
    path.startsWith('/api/') ||
    path === '/media' ||
    path.startsWith('/media/') ||
    path === '/app' ||
    path.startsWith('/app/');
  if (host === 'photo.welotg.com' && !isReserved) {
    const isAppPath =
      path === '/admin' ||
      path.startsWith('/admin/') ||
      path === '/signup' ||
      path.startsWith('/signup/');
    if (
      !isAppPath &&
      (c.req.method === 'GET' || c.req.method === 'HEAD') &&
      path.length > 1 &&
      path.endsWith('/')
    ) {
      const url = new URL(c.req.url);
      url.pathname = path.replace(/\/+$/, '') || '/';
      return c.redirect(url.toString(), 301);
    }
    if (path === '/robots.txt') return serveSiteFile(c, '/site/robots.txt');
    if (path === '/sitemap.xml') return serveSiteFile(c, '/site/sitemap.xml');
    if (path === '/favicon.ico') return serveSiteFile(c, '/app/favicon.ico');
    if (path === '/tgall' || path === '/tgall/') return serveAppShell(c);
    if (path.startsWith('/site/')) return c.json({ error: 'not_found' }, 404);
    const normalized = path.length > 1 ? path.replace(/\/+$/, '') : '/';
    if (SITE_ROUTES.has(normalized)) {
      const isSocialBot = SOCIAL_BOT_RE.test(c.req.header('User-Agent') ?? '');
      const file =
        normalized === '/'
          ? isSocialBot
            ? '/site/og/index.html'
            : '/site/index.html'
          : isSocialBot
            ? `/site/og${normalized}/index.html`
            : `/site${normalized}/index.html`;
      const res = await c.env.ASSETS.fetch(new URL(file, c.req.url).toString());
      if (res.status === 200) return res;
    }
    const notFoundFile = path === '/en' || path.startsWith('/en/') ? '/site/en/404.html' : '/site/404.html';
    const notFound = await c.env.ASSETS.fetch(new URL(notFoundFile, c.req.url).toString());
    return new Response(notFound.body, { status: 404, headers: notFound.headers });
  }
  if (host === 'p.welotg.com' && c.req.path === '/' && (c.req.method === 'GET' || c.req.method === 'HEAD')) {
    return c.redirect('/app/', 302);
  }
  const res = await c.env.ASSETS.fetch(c.req.raw);
  if (res.status === 404 && (c.req.method === 'GET' || c.req.method === 'HEAD')) {
    const fallback = await c.env.ASSETS.fetch(new URL('/index.html', c.req.url).toString());
    return injectAlbumOg(c, fallback);
  }
  return injectAlbumOg(c, res);
});

async function serveSiteFile(c: Context<AppEnv>, file: string): Promise<Response> {
  const res = await c.env.ASSETS.fetch(new URL(file, c.req.url).toString());
  if (res.status !== 200) return c.json({ error: 'not_found' }, 404);
  return res;
}

async function serveAppShell(c: Context<AppEnv>): Promise<Response> {
  const path = c.req.path;
  const lastSegment = path.slice(path.lastIndexOf('/') + 1);
  const isAsset =
    path.startsWith('/app/assets/') || path.startsWith('/admin/assets/') || lastSegment.includes('.');
  if (isAsset) {
    const res = await c.env.ASSETS.fetch(c.req.raw);
    if (res.status === 404) return c.json({ error: 'not_found' }, 404);
    return res;
  }
  return c.env.ASSETS.fetch(new URL('/app/index.html', c.req.url).toString());
}

app.onError((err, c) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error('[api] unhandled error:', message);
  return c.json({ error: 'internal_error' }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(controller, env, _ctx) {
    if (controller.cron === HOURLY_CRON) {
      const summary = await runHourly(env);
      console.log('[cron] hourly summary:', JSON.stringify(summary));
      return;
    }
    const summary = await runScheduled(env);
    console.log('[cron] scheduled summary:', JSON.stringify(summary));
  },
} satisfies ExportedHandler<Env>;
