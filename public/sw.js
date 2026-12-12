// The production build injects the immutable shell and its file digests.
const build = null;

if (build) {
  const prefix = 'kinetic-valhalla-shell-';
  const cacheName = `${prefix}${build.version}`;
  const shellPath = '/index.html';
  const appPaths = new Set(['/', shellPath]);
  const assets = new Set(build.files.map(({ path }) => path));

  async function fetchVerified({ path, digest }) {
    const request = new Request(new URL(path, self.location.origin), {
      cache: 'reload', credentials: 'same-origin', redirect: 'error',
    });
    const response = await fetch(request);
    if (!response.ok) throw new Error(`Could not download ${path}.`);

    const bytes = await response.clone().arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const actualDigest = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
    if (actualDigest !== digest) throw new Error(`Build checksum mismatch for ${path}.`);
    return [request.url, response];
  }

  async function installShell() {
    // Fetch and verify the entire build before making any of it available offline.
    const entries = await Promise.all(build.files.map(fetchVerified));
    const cache = await caches.open(cacheName);
    try {
      await Promise.all(entries.map(([url, response]) => cache.put(url, response)));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  }

  async function activateShell() {
    // Ordinary activation waits for tabs using the previous build to close.
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== cacheName).map((name) => caches.delete(name)));
    await self.clients.claim();
  }

  async function cachedResponse(request, path) {
    const url = new URL(path, self.location.origin).href;
    const cache = await caches.open(cacheName);
    return (await cache.match(url)) ?? fetch(request);
  }

  self.addEventListener('install', (event) => event.waitUntil(installShell()));
  self.addEventListener('activate', (event) => event.waitUntil(activateShell()));
  self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

    if (request.mode === 'navigate' && appPaths.has(url.pathname)) {
      event.respondWith(cachedResponse(request, shellPath));
    } else if (assets.has(url.pathname)) {
      event.respondWith(cachedResponse(request, url.pathname));
    }
  });
}
