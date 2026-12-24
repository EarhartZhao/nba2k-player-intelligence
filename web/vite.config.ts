import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { getVersionInfo } from './scripts/version-utils.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const version = getVersionInfo(root);

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'scout27-version-manifest',
      configureServer(server: { middlewares: { use: (path: string, handler: (req: unknown, res: { setHeader: (k: string, v: string) => void; end: (s: string) => void }, next: () => void) => void) => void } }) {
        server.middlewares.use('/version.json', (_req, res, next) => {
          if (process.env.NODE_ENV === 'production') { next(); return; }
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ ...version, builtAt: new Date().toISOString() }));
        });
      },
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(version.version),
    __APP_FRONTEND_VERSION__: JSON.stringify(version.frontendVersion),
    __APP_DATA_VERSION__: JSON.stringify(version.dataVersion),
    __APP_FRONTEND_HASH__: JSON.stringify(version.frontendHash),
    __APP_DATA_HASH__: JSON.stringify(version.dataHash),
    __APP_BUILD_ID__: JSON.stringify(version.buildId),
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
