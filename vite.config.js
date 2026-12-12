import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleApi, startApi, stopApi } from './lib/api.mjs';

const workerTemplate = new URL('./public/sw.js', import.meta.url);
const publicShellFiles = [
  'index.html', 'manifest.webmanifest', 'valhalla-share.jpg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

function checksum(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function productionShell() {
  return {
    name: 'valhalla-production-shell',
    apply: 'build',
    async writeBundle({ dir }, bundle) {
      const paths = [...new Set([
        ...publicShellFiles,
        ...Object.keys(bundle).filter((name) => name.startsWith('assets/') && !name.endsWith('.map')),
      ])].sort();
      const [template, files] = await Promise.all([
        readFile(workerTemplate, 'utf8'),
        Promise.all(paths.map(async (path) => ({ path: `/${path}`, digest: checksum(await readFile(resolve(dir, path))) }))),
      ]);
      const version = checksum(template + JSON.stringify(files)).slice(0, 16);
      const worker = template.replace('const build = null;', `const build = ${JSON.stringify({ version, files })};`);
      const pending = resolve(dir, '.sw.pending');
      await writeFile(pending, worker);
      await rename(pending, resolve(dir, 'sw.js'));
    },
  };
}

export default defineConfig(({ mode }) => {
  process.env.VITE_VALHALLA_PUBLIC_URL ??= loadEnv(mode, process.cwd(), 'VITE_').VITE_VALHALLA_PUBLIC_URL ?? '';

  return {
    plugins: [
      react(),
      productionShell(),
      {
        name: 'valhalla-api',
        configureServer(server) {
          server.httpServer?.once('listening', startApi);
          server.httpServer?.once('close', stopApi);
          server.middlewares.use((request, response, next) => {
            if (request.url?.startsWith('/api/')) {
              void handleApi(request, response);
            } else {
              next();
            }
          });
        },
      },
    ],
  };
});
