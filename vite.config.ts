import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync, mkdirSync, existsSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// Copy SQLite WASM binaries into public/ so Vite serves/bundles them offline with zero CDN dependency
function copySqlWasm() {
  return {
    name: 'copy-sql-wasm',
    buildStart() {
      const distDir = path.resolve(__dirname, 'node_modules/sql.js/dist');
      const destDir = path.resolve(__dirname, 'public');
      mkdirSync(destDir, { recursive: true });
      for (const file of ['sql-wasm.wasm', 'sql-wasm-browser.wasm']) {
        const src = path.resolve(distDir, file);
        if (existsSync(src)) {
          copyFileSync(src, path.resolve(destDir, file));
        }
      }
    },
  };
}

// Generate an offline precache Service Worker listing every built file (including hashed bundles & sql-wasm.wasm)
function generateOfflineServiceWorker() {
  return {
    name: 'generate-offline-sw',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      if (!existsSync(distDir)) return;

      const files: string[] = ['./'];
      const walk = (dir: string, prefix = '') => {
        for (const entry of readdirSync(dir)) {
          if (entry === 'sw.js') continue;
          const full = path.join(dir, entry);
          const rel = prefix ? `${prefix}/${entry}` : entry;
          if (statSync(full).isDirectory()) {
            walk(full, rel);
          } else {
            files.push(`./${rel}`);
          }
        }
      };
      walk(distDir);

      const cacheVersion = `paisaledger-offline-v${Date.now().toString(36)}`;
      const swSource = `/* Auto-generated offline-first Service Worker for iOS Safari & Desktop PWA */
const CACHE_NAME = ${JSON.stringify(cacheVersion)};
const PRECACHE_URLS = ${JSON.stringify(files, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests fall back to cached index.html when offline (Airplane Mode)
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) =>
        fetch(req)
          .then((res) => {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
            return res;
          })
          .catch(() => cached || caches.match('./'))
      )
    );
    return;
  }

  // Cache-first for app assets, icons, manifest & sql-wasm.wasm
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
`;
      writeFileSync(path.join(distDir, 'sw.js'), swSource, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), copySqlWasm(), generateOfflineServiceWorker()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
