/** Client-side search dialog. Markup is in components/navigation/Search.astro. */

interface SubResult {
  title: string;
  url: string;
  excerpt: string;
}

interface Page {
  url: string;
  excerpt: string;
  meta: { title?: string; context?: string };
  sub_results: SubResult[];
}

interface Pagefind {
  options(options: { excerptLength: number }): Promise<void>;
  init(): Promise<void>;
  /** Resolves to null when a newer search has replaced this one. */
  debouncedSearch(
    query: string,
    options: object,
    delay: number,
  ): Promise<{ results: { data(): Promise<Page> }[] } | null>;
}

const MAX_PAGES = 6;
const MAX_SECTIONS = 3;
const HINT = 'Type to search. Use the arrow keys to move through results.';

let pagefind: Promise<Pagefind> | undefined;

function loadPagefind(): Promise<Pagefind> {
  pagefind ??= (async () => {
    // The file exists only after a build, so the bundler must not try to resolve it.
    const path = '/pagefind/pagefind.js';
    const module: Pagefind = await import(/* @vite-ignore */ path);
    await module.options({ excerptLength: 18 });
    await module.init();
    return module;
  })();
  // Let the next search try again after a network failure.
  pagefind.catch(() => (pagefind = undefined));
  return pagefind;
}

function createLink(url: string, title: string, className: string): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = url;
  link.className = className;
  const heading = document.createElement('span');
  heading.className = 'block font-bold';
  heading.textContent = title;
  link.append(heading);
  return link;
}

function appendText(link: HTMLElement, text: string, asHtml = false): void {
  const element = document.createElement('span');
  element.className = 'block text-sm text-muted';
  // Pagefind escapes page text in excerpts and adds only <mark> elements.
  if (asHtml) element.innerHTML = text;
  else element.textContent = text;
  link.append(element);
}

/** Sections whose title contains every search word come first. Otherwise page order is kept. */
function rankSections(sections: SubResult[], query: string): SubResult[] {
  const words = query.toLowerCase().split(/\s+/);
  const missing = ({ title }: SubResult) =>
    Number(!words.every((word) => title.toLowerCase().includes(word)));
  return sections.toSorted((a, b) => missing(a) - missing(b));
}

function renderPage(page: Page, query: string): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'pb-2';
  const title = page.meta.title ?? page.url;
  const pageLink = createLink(page.url, title, 'search-result');
  item.append(pageLink);

  // A sub-result without an anchor is the page itself.
  const anchored = page.sub_results.filter(({ url }) => url.includes('#'));
  const sections = rankSections(anchored, query).slice(0, MAX_SECTIONS);
  if (page.meta.context) appendText(pageLink, page.meta.context);
  if (sections.length === 0) appendText(pageLink, page.excerpt, true);

  for (const section of sections) {
    const link = createLink(section.url, section.title, 'search-result search-section');
    appendText(link, section.excerpt, true);
    item.append(link);
  }
  return item;
}

export function initSearch(): void {
  const find = <T extends Element>(name: string) => document.querySelector<T>(`[data-search-${name}]`)!;
  const dialog = find<HTMLDialogElement>('dialog');
  const input = find<HTMLInputElement>('input');
  const status = find<HTMLElement>('status');
  const results = find<HTMLElement>('results');

  if (/Mac|iPhone|iPad/.test(navigator.platform)) find('key').textContent = '⌘ K';

  function open() {
    if (dialog.open || document.querySelector('dialog[open]')) return;
    dialog.showModal();
    input.select();
    if (!input.value) status.textContent = HINT;
    loadPagefind().catch(() => {});
  }

  async function search() {
    const query = input.value.trim();
    if (!query) {
      results.replaceChildren();
      status.textContent = HINT;
      return;
    }
    try {
      const response = await (await loadPagefind()).debouncedSearch(query, {}, 150);
      if (!response) return;
      const pages = await Promise.all(
        response.results.slice(0, MAX_PAGES).map((result) => result.data()),
      );
      if (query !== input.value.trim()) return;
      results.replaceChildren(...pages.map((page) => renderPage(page, query)));
      results.scrollTop = 0;
      const count = response.results.length;
      status.textContent = count
        ? `${count} ${count === 1 ? 'page matches' : 'pages match'} "${query}"`
        : `Nothing matches "${query}". Try a shorter or more general word.`;
    } catch {
      results.replaceChildren();
      status.textContent = import.meta.env.DEV
        ? 'Search needs a built site. Run "npm run build" and then "npm run preview".'
        : 'Search could not load. Check your connection and try again.';
    }
  }

  find('open').addEventListener('click', open);
  find('close').addEventListener('click', () => dialog.close());
  input.addEventListener('input', () => void search());

  dialog.addEventListener('click', (event) => {
    // Clicks on the backdrop report the dialog itself. Following a link to this page must also close it.
    if (event.target === dialog || (event.target as Element).closest('a')) dialog.close();
  });

  dialog.addEventListener('keydown', (event) => {
    const links = [...results.querySelectorAll('a')];
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      links[Math.min(index + 1, links.length - 1)]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (index > 0) links[index - 1]!.focus();
      else input.focus();
    } else if (event.key === 'Enter' && document.activeElement === input && !event.isComposing) {
      event.preventDefault();
      links[0]?.click();
    }
  });

  document.addEventListener('keydown', (event) => {
    const typing = (event.target as Element).closest?.('input, textarea, select, [contenteditable]');
    const shortcut = (event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'k';
    if (shortcut || (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey)) {
      event.preventDefault();
      open();
    }
  });
}
