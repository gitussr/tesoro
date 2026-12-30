import { getCompleted } from '@/lib/progress';

export interface Entry {
  kind: 'chapter' | 'term' | 'project' | 'page';
  id?: string;
  title: string;
  aka?: string;
  note: string;
  href: string;
}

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
  debouncedSearch(
    query: string,
    options: object,
    delay: number,
  ): Promise<{ results: { data(): Promise<Page> }[] } | null>;
}

interface IndexedEntry {
  entry: Entry;
  title: string;
  words: string[];
  alias: string;
  chapter?: number;
  order: number;
}

interface Match {
  item: IndexedEntry;
  rank: number;
  position: number;
  highlights: string[];
  aliasMatch: boolean;
}

interface Recent {
  title: string;
  href: string;
  kind: Entry['kind'];
  note: string;
}

type Tone = 'blue' | 'green' | 'orange' | 'purple' | 'cyan' | 'yellow' | 'slate';

type Icon =
  | 'chapter'
  | 'term'
  | 'project'
  | 'page'
  | 'garage'
  | 'roadmap'
  | 'projects'
  | 'glossary'
  | 'resources'
  | 'recent'
  | 'section'
  | 'next'
  | 'chevron';

type Variant = 'continue' | 'answer' | 'full' | 'section' | 'normal';

interface Row {
  entry: Entry;
  variant?: Variant;
  icon?: Icon;
  tone?: Tone;
  meta?: string;
  description?: string;
  excerpt?: string;
  highlights?: string[];
}

interface Group {
  root: HTMLDivElement;
  rows: HTMLDivElement;
}

const STORAGE_KEY = 'tesoro-searches';
const MAX_RECENT = 5;
const MAX_PAGES = 6;
const MAX_SECTIONS = 3;
const FULL_TEXT_DELAY = 160;
const PLACES = ['garage', 'roadmap', 'projects', 'glossary'] as const;

const DEV_MESSAGE =
  'Search needs a built site. Run "npm run build" and then "npm run preview".';

const PAGE_STYLES: Record<string, { icon: Icon; tone: Tone }> = {
  garage: { icon: 'garage', tone: 'yellow' },
  'soro s garage': { icon: 'garage', tone: 'yellow' },
  roadmap: { icon: 'roadmap', tone: 'blue' },
  projects: { icon: 'projects', tone: 'orange' },
  glossary: { icon: 'glossary', tone: 'purple' },
  resources: { icon: 'resources', tone: 'cyan' },
  'getting started': { icon: 'page', tone: 'green' },
};

const KIND_STYLES: Record<Entry['kind'], { icon: Icon; tone: Tone }> = {
  chapter: { icon: 'chapter', tone: 'blue' },
  term: { icon: 'term', tone: 'purple' },
  project: { icon: 'project', tone: 'orange' },
  page: { icon: 'page', tone: 'green' },
};

let indexPromise: Promise<IndexedEntry[]> | undefined;
let cachedIndex: IndexedEntry[] | undefined;
let pagefindPromise: Promise<Pagefind> | undefined;
let activeController: AbortController | undefined;

function normalize(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function hrefKey(href: string): string {
  try {
    const url = new URL(href, window.location.href);
    const path = url.pathname.replace(/\/index\.html$/, '/').replace(/\/+$/, '') || '/';
    return `${url.origin}${path}${url.search}${url.hash}`;
  } catch {
    return href;
  }
}

function isLocalLink(href: unknown): href is string {
  if (typeof href !== 'string' || !href.trim()) return false;

  try {
    const url = new URL(href, window.location.href);
    return url.origin === window.location.origin && /^https?:$/.test(url.protocol);
  } catch {
    return false;
  }
}

function isKind(value: unknown): value is Entry['kind'] {
  return value === 'chapter' || value === 'term' || value === 'project' || value === 'page';
}

function isEntry(value: unknown): value is Entry {
  if (!value || typeof value !== 'object') return false;

  const entry = value as Partial<Entry>;
  return (
    isKind(entry.kind) &&
    typeof entry.title === 'string' &&
    entry.title.trim().length > 0 &&
    typeof entry.note === 'string' &&
    isLocalLink(entry.href) &&
    (entry.id === undefined || typeof entry.id === 'string') &&
    (entry.aka === undefined || typeof entry.aka === 'string')
  );
}

function prepareEntry(entry: Entry, order: number): IndexedEntry {
  const title = normalize(entry.title);
  const chapterNumber =
    entry.kind === 'chapter' ? /\bchapter\s+(\d+)\b/i.exec(entry.note)?.[1] : undefined;

  return {
    entry,
    title,
    words: title.split(' ').filter(Boolean),
    alias: normalize(entry.aka ?? ''),
    chapter: chapterNumber === undefined ? undefined : Number(chapterNumber),
    order,
  };
}

function loadIndex(): Promise<IndexedEntry[]> {
  if (cachedIndex) return Promise.resolve(cachedIndex);

  indexPromise ??= (async () => {
    const response = await fetch('/search-index.json', {
      credentials: 'same-origin',
    });

    if (!response.ok) throw new Error(`Search index returned ${response.status}`);

    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error('Invalid search index');

    const entries = data.filter(isEntry).map(prepareEntry);
    cachedIndex = entries;
    return entries;
  })().catch((error: unknown) => {
    indexPromise = undefined;
    throw error;
  });

  return indexPromise;
}

function loadPagefind(): Promise<Pagefind> {
  pagefindPromise ??= (async () => {
    // Pagefind is written after the site build.
    const path = '/pagefind/pagefind.js';
    const module: Pagefind = await import(/* @vite-ignore */ path);
    await module.options({ excerptLength: 18 });
    await module.init();
    return module;
  })().catch((error: unknown) => {
    pagefindPromise = undefined;
    throw error;
  });

  return pagefindPromise;
}

function readRecent(): Recent[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];

    const seen = new Set<string>();
    const recent: Recent[] = [];

    for (const value of data) {
      if (!isEntry(value)) continue;

      const key = hrefKey(value.href);
      if (seen.has(key)) continue;

      seen.add(key);
      recent.push({
        title: value.title,
        href: value.href,
        kind: value.kind,
        note: value.note,
      });

      if (recent.length === MAX_RECENT) break;
    }

    return recent;
  } catch {
    return [];
  }
}

function saveRecent(recent: Recent[]): void {
  try {
    if (recent.length) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(recent.slice(0, MAX_RECENT)));
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Search still works when storage is unavailable.
  }
}

function completedChapters(): Set<string> {
  try {
    return getCompleted();
  } catch {
    return new Set<string>();
  }
}

function oneEditApart(a: string, b: string): boolean {
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) {
    return false;
  }

  if (a === b) return false;

  let i = 0;
  let j = 0;
  let edits = 0;

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }

    if (++edits > 1) return false;

    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }

  return edits + (a.length - i) + (b.length - j) === 1;
}

function rankEntry(
  item: IndexedEntry,
  query: string,
  parts: string[],
  chapter: number | undefined,
): Match | undefined {
  const { title, words, alias } = item;

  const match = (
    rank: number,
    position = 0,
    highlights = parts,
    aliasMatch = false,
  ): Match => ({ item, rank, position, highlights, aliasMatch });

  if (chapter !== undefined && item.chapter === chapter) {
    return match(-1, 0, [String(chapter)]);
  }

  if (title === query) return match(0);
  if (title.startsWith(query)) return match(1);

  const wordPosition = title.indexOf(` ${query}`);
  if (wordPosition >= 0) return match(2, wordPosition + 1);

  if (parts.length > 1 && parts.every((part) => words.some((word) => word.startsWith(part)))) {
    return match(2, title.indexOf(parts[0] ?? '') + 1);
  }

  const position = title.indexOf(query);
  if (position >= 0) return match(3, position);

  if (parts.length > 1 && parts.every((part) => title.includes(part))) {
    return match(3, title.indexOf(parts[0] ?? ''));
  }

  if (alias) {
    if (alias === query) return match(4, 0, parts, true);
    if (alias.startsWith(query)) return match(4, 1, parts, true);
    if (alias.includes(query)) return match(4, 2, parts, true);

    const combined = `${title} ${alias}`;
    if (parts.length > 1 && parts.every((part) => combined.includes(part))) {
      return match(4, 3, parts, true);
    }
  }

  if (!parts.some((part) => part.length >= 4)) return undefined;

  const candidates = alias ? [...words, ...alias.split(' ')] : words;
  const highlights: string[] = [];
  let edits = 0;
  let aliasMatch = false;

  for (const part of parts) {
    const direct = candidates.find((word) => word.startsWith(part));
    if (direct) {
      highlights.push(part);
      if (!title.includes(part)) aliasMatch = true;
      continue;
    }

    if (edits || part.length < 4) return undefined;

    const corrected = candidates.find((word) => oneEditApart(part, word));
    if (!corrected) return undefined;

    highlights.push(corrected);
    if (!words.includes(corrected)) aliasMatch = true;
    edits++;
  }

  return edits === 1 ? match(5, 0, highlights, aliasMatch) : undefined;
}

function instantMatches(index: IndexedEntry[], raw: string): Match[] {
  const query = normalize(raw);
  if (!query) return [];

  const parts = query.split(' ');
  const number = /^(?:chapter\s*)?(\d+)$/.exec(query)?.[1];
  const chapter = number === undefined ? undefined : Number(number);

  const matches: Match[] = [];

  for (const item of index) {
    const match = rankEntry(item, query, parts, chapter);
    if (match) matches.push(match);
  }

  return matches.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.position - b.position ||
      a.item.title.length - b.item.title.length ||
      a.item.order - b.item.order,
  );
}

function rankSections(sections: SubResult[], query: string): SubResult[] {
  const words = normalize(query).split(' ').filter(Boolean);

  const missing = ({ title }: SubResult) => {
    const normalized = normalize(title);
    return Number(!words.every((word) => normalized.includes(word)));
  };

  return [...sections].sort((a, b) => missing(a) - missing(b));
}

function appendHighlighted(
  parent: HTMLElement,
  value: string,
  highlights: string[] = [],
): void {
  if (!highlights.length || !value) {
    parent.textContent = value;
    return;
  }

  // Keep offsets into the original string when folding accents and punctuation.
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let offset = 0;

  for (const char of value) {
    const start = offset;
    offset += char.length;

    const part = char.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

    for (const unit of part) {
      const letter = /[\p{L}\p{N}+#]/u.test(unit) ? unit : ' ';
      if (letter === ' ' && folded.endsWith(' ')) continue;

      folded += letter;

      for (let i = 0; i < letter.length; i++) {
        starts.push(start);
        ends.push(offset);
      }
    }
  }

  const ranges: Array<[number, number]> = [];

  for (const highlight of highlights) {
    const needle = normalize(highlight);
    if (!needle) continue;

    let from = 0;
    let at: number;

    while ((at = folded.indexOf(needle, from)) !== -1) {
      const start = starts[at];
      const end = ends[at + needle.length - 1];

      if (start !== undefined && end !== undefined) ranges.push([start, end]);
      from = at + needle.length;
    }
  }

  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);

  const merged: Array<[number, number]> = [];

  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }

  let cursor = 0;

  for (const [start, end] of merged) {
    if (start > cursor) parent.append(document.createTextNode(value.slice(cursor, start)));

    const mark = document.createElement('mark');
    mark.textContent = value.slice(start, end);
    parent.append(mark);
    cursor = end;
  }

  if (cursor < value.length) parent.append(document.createTextNode(value.slice(cursor)));
}

function appendExcerpt(parent: HTMLElement, excerpt: string): void {
  // Pagefind supplies escaped text with its own <mark> tags.
  const template = document.createElement('template');
  template.innerHTML = excerpt;

  function appendNodes(source: Node, destination: Node): void {
    for (const child of source.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        destination.appendChild(document.createTextNode(child.textContent ?? ''));
      } else if (child instanceof HTMLElement && child.tagName === 'MARK') {
        const mark = document.createElement('mark');
        mark.textContent = child.textContent;
        destination.appendChild(mark);
      } else {
        appendNodes(child, destination);
      }
    }
  }

  appendNodes(template.content, parent);
}

function pageStyle(entry: Entry): { icon: Icon; tone: Tone } {
  if (entry.kind === 'page') {
    return PAGE_STYLES[normalize(entry.title)] ?? KIND_STYLES.page;
  }

  return KIND_STYLES[entry.kind];
}

function placeEntry(index: IndexedEntry[], name: string): Entry | undefined {
  return index.find(
    (item) =>
      item.entry.kind === 'page' &&
      (item.title === name || (name === 'garage' && item.title === 'soro s garage')),
  )?.entry;
}

function span(className: string): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = `ts-search__${className}`;
  return element;
}

export function initSearch(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-search-dialog]')!;
  const opener = document.querySelector<HTMLButtonElement>('[data-search-open]')!;
  if (dialog.dataset.searchReady === 'true') return;

  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const { signal } = controller;

  dialog.dataset.searchReady = 'true';

  const find = <T extends HTMLElement>(name: string): T => {
    const element = dialog.querySelector<T>(`[data-search-${name}]`);
    if (!element) throw new Error(`Missing search element: ${name}`);
    return element;
  };

  const input = find<HTMLInputElement>('input');
  const clear = find<HTMLButtonElement>('clear');
  const close = find<HTMLButtonElement>('close');
  const historyClear = find<HTMLButtonElement>('history-clear');
  const results = find<HTMLDivElement>('results');
  const scroll = find<HTMLDivElement>('scroll');
  const status = find<HTMLParagraphElement>('status');
  const notice = find<HTMLParagraphElement>('notice');
  const loading = find<HTMLDivElement>('loading');
  const empty = find<HTMLDivElement>('empty');

  const key = opener.querySelector<HTMLElement>('[data-search-key]');
  if (key && /Mac|iPhone|iPad/.test(navigator.platform)) key.textContent = '⌘ K';

  const templates = new Map<string, HTMLTemplateElement>();

  for (const template of dialog.querySelectorAll<HTMLTemplateElement>(
    'template[data-search-icon]',
  )) {
    const name = template.dataset.searchIcon;
    if (name) templates.set(name, template);
  }

  let index = cachedIndex;
  let recent: Recent[] = [];
  let completed = new Set<string>();
  let revision = 0;
  let nextId = 0;
  let selected = -1;
  let composing = false;
  let indexFailed = false;
  let fullTextFailed = false;
  let fullText: Promise<Pagefind | null> | undefined;
  let pendingTimer: number | undefined;
  let announcementTimer: number | undefined;
  let viewportFrame: number | undefined;
  let returnFocus: HTMLElement | null = null;

  const options: HTMLAnchorElement[] = [];
  const entries = new WeakMap<HTMLAnchorElement, Entry>();
  const seen = new Set<string>();

  function icon(name: Icon): DocumentFragment {
    const template = templates.get(name);
    return template
      ? (template.content.cloneNode(true) as DocumentFragment)
      : document.createDocumentFragment();
  }

  function group(title: string, name: string, symbol?: Icon): Group {
    const root = document.createElement('div');
    root.className = `ts-search__group ts-search__group--${name}`;
    root.setAttribute('role', 'group');

    const heading = document.createElement('div');
    heading.className = 'ts-search__group-title';
    heading.id = `tesoro-search-group-${++nextId}`;
    heading.setAttribute('role', 'presentation');

    if (symbol) heading.append(icon(symbol));
    heading.append(document.createTextNode(title));

    root.setAttribute('aria-labelledby', heading.id);

    const rows = document.createElement('div');
    rows.className = 'ts-search__rows';
    rows.setAttribute('role', 'presentation');

    root.append(heading, rows);
    return { root, rows };
  }

  function addRow(target: Group, row: Row): boolean {
    const { entry, variant = 'normal', highlights = [] } = row;
    const key = hrefKey(entry.href);

    if (!isLocalLink(entry.href) || seen.has(key)) return false;
    seen.add(key);

    const style = pageStyle(entry);
    const link = document.createElement('a');

    link.href = entry.href;
    link.id = `tesoro-search-option-${++nextId}`;
    link.className = `ts-search__option ts-search__option--${variant}`;
    link.dataset.tone = row.tone ?? style.tone;
    link.dataset.kind = entry.kind;
    link.tabIndex = -1;
    link.setAttribute('role', 'option');
    link.setAttribute('aria-selected', 'false');

    const tile = span('tile');
    tile.setAttribute('aria-hidden', 'true');
    tile.append(icon(row.icon ?? style.icon));

    const copy = span('copy');
    const title = span('title');
    appendHighlighted(title, entry.title, highlights);
    copy.append(title);

    if (row.meta) {
      const meta = span('meta');
      appendHighlighted(meta, row.meta, highlights);
      copy.append(meta);
    }

    if (row.description) {
      const description = span('excerpt');
      appendHighlighted(description, row.description, highlights);
      copy.append(description);
    }

    if (row.excerpt) {
      const excerpt = span('excerpt');
      appendExcerpt(excerpt, row.excerpt);
      copy.append(excerpt);
    }

    const arrow = span('arrow');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.append(icon(variant === 'continue' ? 'next' : 'chevron'));

    link.append(tile, copy, arrow);
    target.rows.append(link);
    options.push(link);
    entries.set(link, entry);

    return true;
  }

  function appendGroup(target: Group): void {
    if (target.rows.childElementCount) results.append(target.root);
  }

  function select(position: number, reveal = false): void {
    const next = options[position];
    if (!next) return;

    options[selected]?.setAttribute('aria-selected', 'false');
    selected = position;
    next.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', next.id);

    if (!reveal) return;

    const bounds = scroll.getBoundingClientRect();
    const row = next.getBoundingClientRect();
    const margin = 10;

    if (row.height > bounds.height - margin * 2 || row.top < bounds.top + margin) {
      scroll.scrollTop += row.top - bounds.top - margin;
    } else if (row.bottom > bounds.bottom - margin) {
      scroll.scrollTop += row.bottom - bounds.bottom + margin;
    }
  }

  function selectFirst(): void {
    if (selected < 0 && options.length) select(0);
  }

  function reset(): void {
    window.clearTimeout(pendingTimer);
    window.clearTimeout(announcementTimer);
    pendingTimer = undefined;
    announcementTimer = undefined;

    input.removeAttribute('aria-activedescendant');
    results.replaceChildren();
    results.removeAttribute('aria-busy');
    seen.clear();
    options.length = 0;
    selected = -1;
    scroll.scrollTop = 0;
    empty.hidden = true;
    loading.hidden = true;
    historyClear.hidden = true;
    notice.hidden = true;
    notice.textContent = '';
    status.textContent = '';
  }

  function announce(count: number, query: string, immediate = false): void {
    window.clearTimeout(announcementTimer);

    const message = query
      ? `${count} ${count === 1 ? 'result' : 'results'} for “${query}”.`
      : `${count} ${count === 1 ? 'suggestion' : 'suggestions'}.`;

    if (immediate) {
      status.textContent = message;
      return;
    }

    announcementTimer = window.setTimeout(() => {
      if (dialog.open) status.textContent = message;
    }, 120);
  }

  function setNotice(message: string): void {
    notice.textContent = message;
    notice.hidden = !message;
  }

  function showAvailability(): void {
    if (indexFailed && fullTextFailed) {
      setNotice(
        import.meta.env.DEV
          ? DEV_MESSAGE
          : 'Search could not load. Check your connection and try again.',
      );
    } else if (fullTextFailed) {
      setNotice(
        import.meta.env.DEV
          ? DEV_MESSAGE
          : 'Chapter text is unavailable. You can still search titles and terms.',
      );
    } else if (indexFailed) {
      setNotice('Quick results could not load. Try again in a moment.');
    } else {
      setNotice('');
    }
  }

  function remember(entry: Entry): void {
    const key = hrefKey(entry.href);

    recent = [
      {
        title: entry.title,
        href: entry.href,
        kind: entry.kind,
        note: entry.kind === 'term' ? '' : entry.note,
      },
      ...recent.filter((item) => hrefKey(item.href) !== key),
    ].slice(0, MAX_RECENT);

    saveRecent(recent);
  }

  function renderHome(): void {
    const chapters = (index ?? [])
      .filter((item) => item.entry.kind === 'chapter')
      .sort(
        (a, b) =>
          (a.chapter ?? Number.MAX_SAFE_INTEGER) -
            (b.chapter ?? Number.MAX_SAFE_INTEGER) ||
          a.order - b.order,
      );

    const next = chapters.find(
      ({ entry }) => entry.id === undefined || !completed.has(entry.id),
    )?.entry;

    if (next) {
      const continuation = group('Continue', 'continue');
      addRow(continuation, {
        entry: next,
        variant: 'continue',
        meta: next.note,
      });
      appendGroup(continuation);
    }

    const places = group('Quick places', 'places');

    for (const name of PLACES) {
      const entry = placeEntry(index ?? [], name);
      if (!entry) continue;

      const label = name === 'garage' ? 'Garage' : entry.title;
      addRow(places, { entry: { ...entry, title: label } });
    }

    const history = group('Recent', 'recent', 'recent');

    for (const item of recent) {
      const current = index?.find(
        ({ entry }) => hrefKey(entry.href) === hrefKey(item.href),
      )?.entry;

      addRow(history, {
        entry: current ?? item,
        meta: item.kind === 'chapter' || item.kind === 'project' ? item.note : undefined,
      });
    }

    appendGroup(history);
    appendGroup(places);

    historyClear.hidden = recent.length === 0;
    selectFirst();

    if (indexFailed) showAvailability();
    announce(options.length, '', true);
  }

  function renderInstant(query: string): void {
    const matches = instantMatches(index ?? [], query);
    const instant = group('Top results', 'instant');
    let hasAnswer = false;

    for (const match of matches) {
      const { entry } = match.item;
      const isTerm = entry.kind === 'term';
      const answer = isTerm && !hasAnswer;

      let meta: string | undefined;

      if (isTerm) {
        meta = match.aliasMatch && entry.aka ? `Glossary · ${entry.aka}` : 'Glossary';
      } else if (entry.kind === 'chapter') {
        meta = entry.note;
      } else if (entry.kind === 'project') {
        meta = entry.note ? `Project · ${entry.note}` : 'Project';
      } else if (match.aliasMatch && entry.aka) {
        meta = entry.aka;
      }

      if (match.aliasMatch && entry.aka && !isTerm && entry.kind !== 'page') {
        meta = meta ? `${meta} · ${entry.aka}` : entry.aka;
      }

      const added = addRow(instant, {
        entry,
        variant: answer ? 'answer' : 'normal',
        meta,
        description: isTerm ? entry.note : undefined,
        highlights: match.highlights,
      });

      if (added && answer) hasAnswer = true;
    }

    appendGroup(instant);
    selectFirst();

    if (options.length) announce(options.length, query);
  }

  function appendFullText(pages: Page[], query: string): void {
    const chapters = group('In the chapters', 'full', 'chapter');
    const highlights = normalize(query).split(' ').filter(Boolean);

    for (const page of pages) {
      if (!isLocalLink(page.url)) continue;

      const title = page.meta.title?.trim() || page.url;
      const sections = rankSections(
        (page.sub_results ?? []).filter(
          (section) =>
            section.url.includes('#') &&
            isLocalLink(section.url) &&
            !seen.has(hrefKey(section.url)),
        ),
        query,
      ).slice(0, MAX_SECTIONS);

      addRow(chapters, {
        entry: {
          kind: 'chapter',
          title,
          href: page.url,
          note: page.meta.context ?? '',
        },
        variant: 'full',
        meta: page.meta.context,
        excerpt: sections.length ? undefined : page.excerpt,
        highlights,
      });

      for (const section of sections) {
        addRow(chapters, {
          entry: {
            kind: 'chapter',
            title: section.title || title,
            href: section.url,
            note: title,
          },
          variant: 'section',
          icon: 'section',
          tone: 'cyan',
          meta: section.title && section.title !== title ? title : page.meta.context,
          excerpt: section.excerpt,
          highlights,
        });
      }
    }

    // Append once so existing options, selection and scroll position stay intact.
    appendGroup(chapters);
    selectFirst();
  }

  function renderNoMatches(): void {
    empty.hidden = false;

    const suggestions = group('Try exploring', 'places');

    for (const name of ['roadmap', 'glossary']) {
      const entry = placeEntry(index ?? [], name);
      if (entry) addRow(suggestions, { entry });
    }

    appendGroup(suggestions);
    selectFirst();
  }

  function current(token: number): boolean {
    return dialog.open && !signal.aborted && token === revision;
  }

  async function searchFullText(query: string, token: number): Promise<void> {
    try {
      const engine = await fullText;
      if (!current(token)) return;

      if (!engine) {
        fullTextFailed = true;
      } else {
        const response = await engine.debouncedSearch(query, {}, FULL_TEXT_DELAY);
        if (!current(token) || !response) return;

        const settled = await Promise.allSettled(
          response.results.slice(0, MAX_PAGES).map((result) => result.data()),
        );

        if (!current(token)) return;

        const pages: Page[] = [];

        for (const result of settled) {
          if (result.status === 'fulfilled') pages.push(result.value);
        }

        fullTextFailed = settled.length > 0 && pages.length === 0;
        appendFullText(pages, query);
      }
    } catch {
      if (!current(token)) return;
      fullTextFailed = true;
    } finally {
      if (current(token)) {
        window.clearTimeout(pendingTimer);
        loading.hidden = true;
        results.removeAttribute('aria-busy');

        const count = options.length;
        if (!count && !indexFailed) renderNoMatches();

        showAvailability();
        announce(count, query);
      }
    }
  }

  function render(token: number): void {
    if (!current(token)) return;

    const query = input.value.trim();

    if (!query) {
      renderHome();
      return;
    }

    renderInstant(query);
    results.setAttribute('aria-busy', 'true');

    pendingTimer = window.setTimeout(() => {
      if (current(token)) loading.hidden = false;
    }, 240);

    void searchFullText(query, token);
  }

  function update(): void {
    const token = ++revision;
    reset();
    clear.hidden = input.value.length === 0;

    if (index || indexFailed) {
      render(token);
      return;
    }

    if (!input.value.trim() && recent.length) {
      renderHome();
    }

    results.setAttribute('aria-busy', 'true');

    pendingTimer = window.setTimeout(() => {
      if (current(token)) loading.hidden = false;
    }, 180);

    void loadIndex()
      .then((loaded) => {
        index = loaded;
        indexFailed = false;
      })
      .catch(() => {
        indexFailed = true;
      })
      .finally(() => {
        if (!current(token)) return;
        reset();
        render(token);
      });
  }

  function clearQuery(): void {
    input.value = '';
    input.focus({ preventScroll: true });
    update();
  }

  function fitViewport(): void {
    if (!dialog.open) return;

    const viewport = window.visualViewport;
    const height = viewport?.height ?? window.innerHeight;
    const top = viewport?.offsetTop ?? 0;

    dialog.style.setProperty('--ts-height', `${Math.round(height)}px`);
    dialog.style.setProperty('--ts-top', `${Math.round(top)}px`);
  }

  function scheduleViewport(): void {
    if (!dialog.open || viewportFrame !== undefined) return;

    viewportFrame = window.requestAnimationFrame(() => {
      viewportFrame = undefined;
      fitViewport();

      if (selected >= 0 && document.activeElement === input) {
        select(selected, true);
      }
    });
  }

  function warmIndex(): void {
    if (index) return;

    void loadIndex()
      .then((loaded) => {
        index = loaded;
        indexFailed = false;
      })
      .catch(() => {
        // Opening the dialog retries a failed prefetch.
      });
  }

  function anotherDialogOpen(): boolean {
    return Boolean(
      document.querySelector(
        'dialog[open], [role="dialog"][aria-modal="true"]:not([hidden]):not([aria-hidden="true"])',
      ),
    );
  }

  function open(): void {
    if (dialog.open || anotherDialogOpen()) return;

    returnFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : opener;

    index = cachedIndex ?? index;
    indexFailed = false;
    fullTextFailed = false;
    recent = readRecent();
    completed = completedChapters();
    input.value = '';
    composing = false;

    dialog.showModal();
    fitViewport();
    input.setAttribute('aria-expanded', 'true');
    input.focus({ preventScroll: true });

    fullText = loadPagefind().catch(() => null);
    update();
  }

  function dismiss(): void {
    if (!dialog.open) return;

    revision++;
    dialog.close();
  }

  function escape(): void {
    if (input.value.length) clearQuery();
    else dismiss();
  }

  function activate(link: HTMLAnchorElement, newTab: boolean): void {
    if (newTab) {
      const entry = entries.get(link);
      if (entry) remember(entry);

      window.open(link.href, '_blank', 'noopener,noreferrer');
      dismiss();
      return;
    }

    link.click();
  }

  opener.addEventListener('pointerenter', warmIndex, { signal });
  opener.addEventListener('focus', warmIndex, { signal });
  opener.addEventListener('click', open, { signal });
  close.addEventListener('click', dismiss, { signal });
  clear.addEventListener('click', clearQuery, { signal });

  clear.addEventListener(
    'mousedown',
    (event) => {
      event.preventDefault();
    },
    { signal },
  );

  historyClear.addEventListener(
    'click',
    () => {
      recent = [];
      saveRecent(recent);
      input.focus({ preventScroll: true });
      update();
    },
    { signal },
  );

  input.addEventListener(
    'compositionstart',
    () => {
      composing = true;
      revision++;
      window.clearTimeout(pendingTimer);
      loading.hidden = true;
    },
    { signal },
  );

  input.addEventListener(
    'compositionend',
    () => {
      composing = false;
      update();
    },
    { signal },
  );

  input.addEventListener(
    'input',
    (event) => {
      clear.hidden = input.value.length === 0;
      if (!composing && !(event instanceof InputEvent && event.isComposing)) update();
    },
    { signal },
  );

  results.addEventListener(
    'mousedown',
    (event) => {
      if (event.button === 0 && event.target instanceof Element && event.target.closest('a')) {
        event.preventDefault();
      }
    },
    { signal },
  );

  results.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;

      const link = event.target.closest<HTMLAnchorElement>('a[role="option"]');
      if (!link) return;

      const position = options.indexOf(link);
      if (position >= 0 && position !== selected) select(position);
    },
    { signal },
  );

  function followLink(event: MouseEvent): void {
    if (!(event.target instanceof Element)) return;

    const link = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!link || !dialog.contains(link)) return;

    const entry = entries.get(link);
    if (entry) remember(entry);

    // Leave the native link action intact, including same-page anchors and modifiers.
    dismiss();
  }

  dialog.addEventListener(
    'click',
    (event) => {
      if (event.target === dialog) {
        dismiss();
        return;
      }

      followLink(event);
    },
    { signal },
  );

  dialog.addEventListener(
    'auxclick',
    (event) => {
      if (event.button === 1) followLink(event);
    },
    { signal },
  );

  dialog.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      if (!composing) escape();
    },
    { signal },
  );

  dialog.addEventListener(
    'close',
    () => {
      if (dialog.open) return;

      revision++;
      reset();
      input.value = '';
      input.setAttribute('aria-expanded', 'false');
      clear.hidden = true;
      composing = false;

      if (viewportFrame !== undefined) {
        window.cancelAnimationFrame(viewportFrame);
        viewportFrame = undefined;
      }

      if (
        returnFocus?.isConnected &&
        (document.activeElement === document.body || document.activeElement === dialog)
      ) {
        returnFocus.focus({ preventScroll: true });
      }

      returnFocus = null;
    },
    { signal },
  );

  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.isComposing || composing || event.keyCode === 229) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        escape();
        return;
      }

      if (event.target !== input) return;

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!options.length) return;

        const step = event.key === 'ArrowDown' ? 1 : -1;
        const next =
          selected < 0
            ? step > 0
              ? 0
              : options.length - 1
            : (selected + step + options.length) % options.length;

        select(next, true);
        return;
      }

      if (event.key === 'Enter') {
        event.preventDefault();
        const link = options[selected];
        if (link) activate(link, event.ctrlKey || event.metaKey);
      }
    },
    { signal },
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.defaultPrevented || event.isComposing || event.altKey) return;

      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          Boolean(target.closest('input, textarea, select, [role="textbox"]')));

      const shortcut =
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'k';

      const slash =
        event.key === '/' &&
        !typing &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey;

      if (!shortcut && !slash) return;

      if (dialog.open) {
        event.preventDefault();
        input.focus({ preventScroll: true });
        if (shortcut) input.select();
        return;
      }

      if (anotherDialogOpen()) return;

      event.preventDefault();
      open();
    },
    { signal },
  );

  window.visualViewport?.addEventListener('resize', scheduleViewport, { signal });
  window.visualViewport?.addEventListener('scroll', scheduleViewport, { signal });
  window.addEventListener('resize', scheduleViewport, { signal });

  document.addEventListener(
    'astro:before-swap',
    () => {
      revision++;
      window.clearTimeout(pendingTimer);
      window.clearTimeout(announcementTimer);

      if (viewportFrame !== undefined) window.cancelAnimationFrame(viewportFrame);
      if (dialog.open) dialog.close();

      delete dialog.dataset.searchReady;
      controller.abort();
    },
    { signal, once: true },
  );
}

if (typeof document !== 'undefined') {
  document.addEventListener('astro:page-load', initSearch);
}
