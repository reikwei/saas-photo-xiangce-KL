import process from 'node:process';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiTarget = process.env.API_TARGET || 'http://127.0.0.1:8787';

function spaShellPlugin(): Plugin {
  return {
    name: 'kl-album-spa-shell',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = (req.url ?? '').split('?')[0];
        const isShell =
          path === '/admin' ||
          path === '/signup' ||
          (path.startsWith('/admin/') && !path.startsWith('/admin/assets/') && !/\.[a-z0-9]+$/i.test(path));
        if (isShell) req.url = '/app/index.html';
        next();
      });
    },
  };
}

export default defineConfig({
  base: '/app/',
  plugins: [react(), tailwindcss(), spaShellPlugin()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false },
      '/media': { target: apiTarget, changeOrigin: false },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
