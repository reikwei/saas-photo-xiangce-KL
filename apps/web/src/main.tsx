import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';

const SITE_PREVIEW_KEY = 'kl_site_preview';

function detectWebsiteMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  const site = params.get('site');
  const host = window.location.hostname.toLowerCase();
  const path = window.location.pathname;
  const isAppPath =
    path === '/app' ||
    path.startsWith('/app/') ||
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path === '/signup' ||
    path.startsWith('/signup/');
  try {
    if (site === '1') sessionStorage.setItem(SITE_PREVIEW_KEY, '1');
    else if (site === '0') sessionStorage.removeItem(SITE_PREVIEW_KEY);
  } catch {
    // sessionStorage may be unavailable
  }
  if (host.startsWith('photo.') && !isAppPath) return true;
  if (site === '1') return true;
  if (site === '0') return false;
  try {
    return sessionStorage.getItem(SITE_PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

function detectBasename(website: boolean): string {
  const path = window.location.pathname;
  if (website) {
    if (path === '/app' || path.startsWith('/app/')) return '/app';
    return '/';
  }
  if (path === '/admin' || path.startsWith('/admin/')) return '/admin';
  if (path === '/signup' || path.startsWith('/signup/')) return '/signup';
  return '/app';
}

async function boot() {
  const rootEl = document.getElementById('root')!;
  if (website) {
    const { SiteApp } = await import('./site/SiteApp');
    const tree = (
      <StrictMode>
        <BrowserRouter basename={basename}>
          <SiteApp />
        </BrowserRouter>
      </StrictMode>
    );
    if (rootEl.hasChildNodes()) hydrateRoot(rootEl, tree);
    else createRoot(rootEl).render(tree);
    return;
  }
  const { App } = await import('./App');
  const tree = (
    <StrictMode>
      <BrowserRouter basename={basename}>
        <App basename={basename} />
      </BrowserRouter>
    </StrictMode>
  );
  if (rootEl.hasChildNodes()) hydrateRoot(rootEl, tree);
  else createRoot(rootEl).render(tree);
}

const website = detectWebsiteMode();
const basename = detectBasename(website);

void boot();
