import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './index.css';

const SITE_PREVIEW_KEY = 'kl_site_preview';

function detectWebsiteMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  const site = params.get('site');
  const host = window.location.hostname.toLowerCase();
  try {
    if (site === '1') sessionStorage.setItem(SITE_PREVIEW_KEY, '1');
    else if (site === '0') sessionStorage.removeItem(SITE_PREVIEW_KEY);
  } catch {
    // sessionStorage may be unavailable
  }
  if (host.startsWith('photo.')) return true;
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

const website = detectWebsiteMode();
const basename = detectBasename(website);
// 官网在 JS 挂载前先用官网标题，避免加载瞬间闪「相册后台 · 商家管理」
if (website) document.title = '今日在岗相册 · KL Album';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <App basename={basename} website={website} />
    </BrowserRouter>
  </StrictMode>,
);
