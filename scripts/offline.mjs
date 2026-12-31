/**
 * Runs after the build and pagefind. Lists every file with a hash and writes:
 *   dist/offline-files.json   for the /offline page, which can save all of them
 *   dist/sw.js                the service worker, from scripts/sw.js
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 12);

/** Not needed offline: ready-made search windows that the site does not use, and files for search engines. */
const skipped = /^\/(404\.html|play\/|robots\.txt|sitemap|sw\.js|offline-files\.json|pagefind\/pagefind-(component-ui|modular-ui|ui|highlight)\.)/;

const files = {};
const contents = {};
let size = 0;
for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const full = join(entry.parentPath, entry.name);
  const file = `/${relative(dist, full).replaceAll('\\', '/')}`;
  if (skipped.test(file)) continue;
  const data = readFileSync(full);
  const path = file.endsWith('/index.html') ? file.slice(0, -'/index.html'.length) || '/' : file;
  files[path] = hash(data);
  if (/\.(html|js|css)$/.test(file)) contents[path] = data.toString();
  // Close to what the reader downloads. Fonts, pictures and the pagefind index are compressed already.
  const packed = /\.(html|js|css|json|svg|webmanifest)$/.test(file);
  size += packed ? brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length : data.length;
}

/** Everything a page loads at once: its styles, scripts, Latin fonts and pictures, and the scripts that those import. */
function needs(page) {
  const found = new Set();
  const visit = (text, pattern) => {
    for (const [, name] of text.matchAll(pattern)) {
      const path = `/_astro/${name}`;
      if (!files[path] || found.has(path)) continue;
      found.add(path);
      if (path.endsWith('.js')) visit(contents[path], /(?:from|import)\s*["']\.\/([^"']+)["']/g);
    }
  };
  visit(contents[page], /\/_astro\/([\w.~-]+\.(?:css|js|woff2|webp))/g);
  return [...found];
}

const pages = {};
const titles = {};
for (const [path, text] of Object.entries(contents)) {
  if (/\.(js|css)$/.test(path)) continue;
  pages[path] = needs(path);
  titles[path] = text.match(/<title>(.*?)<\/title>/s)?.[1].split(' · ')[0] ?? path;
}
// The worker cannot be installed without these.
for (const path of ['/', '/offline', '/manifest.webmanifest', '/favicon.svg']) {
  if (!files[path]) throw new Error(`${path} is missing from the build.`);
}

const worker = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
const build = hash(JSON.stringify(files) + worker);
const list = JSON.stringify({ build, size, files, titles });
writeFileSync(join(dist, 'offline-files.json'), list);
files['/offline-files.json'] = hash(list);

const values = { __BUILD__: build, __FILES__: JSON.stringify(files), __PAGES__: JSON.stringify(pages) };
writeFileSync(join(dist, 'sw.js'), worker.replace(/__(?:BUILD|FILES|PAGES)__/g, (name) => values[name]));
console.log(`Offline: ${Object.keys(files).length} files, ${Object.keys(pages).length} pages, about ${(size / 1e6).toFixed(1)} MB to download`);
