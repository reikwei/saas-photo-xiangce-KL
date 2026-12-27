import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './index.css';

function detectBasename(): string {
  const path = window.location.pathname;
  if (path === '/admin' || path.startsWith('/admin/')) return '/admin';
  if (path === '/signup' || path.startsWith('/signup/')) return '/signup';
  return '/app';
}

const basename = detectBasename();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <App basename={basename} />
    </BrowserRouter>
  </StrictMode>,
);
