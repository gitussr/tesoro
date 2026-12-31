/*
 * The service worker. It keeps pages that the reader has opened, so that they work without a connection.
 * scripts/offline.mjs copies this file to dist/sw.js and fills in the three constants below.
 */
const BUILD = '__BUILD__';
/** Every file of this build that may be kept, with a hash of its content. */
const FILES = __FILES__;
/** The scripts, styles and fonts that each page needs. */
const PAGES = __PAGES__;

const PREFIX = 'tesoro-';
const CACHE = PREFIX + BUILD;
const FALLBACK = '/offline';
const CORE = [FALLBACK, '/offline-files.json', '/manifest.webmanifest', '/favicon.svg'];
const HASH = 'x-tesoro-hash';

/** Copies are stored under this path, without a query string. "/roadmap/" and "/roadmap" are the same page. */
const clean = (path) => path.replace(/(.)\/$/, '$1');

/** Stores a copy that remembers its hash. The copy also loses the "redirected" mark, which pages may not have. */
async function put(cache, path, response) {
  const headers = new Headers({ 'content-type': response.headers.get('content-type') ?? '', [HASH]: FILES[path] });
  await cache.put(path, new Response(await response.blob(), { headers }));
}

async function download(cache, path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  await put(cache, path, response);
}

/** Moves what the reader had saved to the new version, and downloads only what has changed. */
async function install() {
  const cache = await caches.open(CACHE);
  const wanted = new Set(CORE);
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX)) continue;
    for (const { url } of await (await caches.open(name)).keys()) {
      const { pathname } = new URL(url);
      if (FILES[pathname]) wanted.add(pathname);
    }
  }
  for (const path of [...wanted]) for (const needed of PAGES[path] ?? []) wanted.add(needed);

  const queue = [...wanted];
  const work = async () => {
    for (let path = queue.pop(); path; path = queue.pop()) {
      const saved = await caches.match(path);
      if (saved && saved.headers.get(HASH) === FILES[path]) await cache.put(path, saved);
      else await download(cache, path);
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
}

async function activate() {
  for (const name of await caches.keys()) {
    if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  }
  await self.clients.claim();
}

/** A page with everything it needs, so that it also looks right offline. */
async function keepPage(path, response) {
  const cache = await caches.open(CACHE);
  await put(cache, path, response);
  for (const needed of PAGES[path]) if (!(await caches.match(needed))) await download(cache, needed);
}

/** Text comes from the network when there is one, so that a correction reaches the reader at once. */
async function fresh(event, path) {
  const isPage = event.request.mode === 'navigate';
  try {
    const response = await fetch(event.request);
    if (response.ok && FILES[path]) {
      const copy = response.clone();
      const keep = PAGES[path] ? keepPage(path, copy) : caches.open(CACHE).then((cache) => put(cache, path, copy));
      event.waitUntil(keep.catch(() => {}));
    }
    return response;
  } catch (error) {
    const saved = (await caches.match(path)) ?? (isPage && (await caches.match(FALLBACK)));
    if (saved) return saved;
    throw error;
  }
}

/** Files in /_astro have a hash in their name, so a saved copy is never out of date. */
async function kept(event, path) {
  const saved = await caches.match(path);
  if (saved) return saved;
  const response = await fetch(event.request);
  if (response.ok && FILES[path]) {
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE).then((cache) => put(cache, path, copy)).catch(() => {}));
  }
  return response;
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const isPage = request.mode === 'navigate';
  // The /offline page asks for fresh copies in this way, and stores them itself.
  if (request.cache === 'no-cache' && !isPage) return;
  const path = clean(url.pathname);
  if (path.startsWith('/_astro/')) event.respondWith(kept(event, path));
  else if (isPage || FILES[path]) event.respondWith(fresh(event, path));
});
