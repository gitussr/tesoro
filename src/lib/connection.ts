/**
 * Watches the internet connection: 'on', 'slow' or 'off'. The browser only knows whether there is a cable
 * or Wi-Fi, so this also asks the site for a tiny answer and looks at how long that takes.
 */
export type Net = 'on' | 'slow' | 'off';

/** An answer without content that takes longer than this is slow. */
const SLOW = 1500;
const GIVE_UP = 8000;
/** Milliseconds to the next look. After one odd answer it looks again soon, before it says anything. */
const NEXT = { on: 30_000, slow: 10_000, off: 3000, unsure: 2000 };

export interface Connection {
  /** Looks at once. */
  check(): Promise<Net>;
}

export function watchConnection(change: (net: Net) => void): Connection {
  let net: Net = 'on';
  let lost = 0;
  let late = 0;
  let timer = 0;
  let stop: AbortController | undefined;
  let running: Promise<Net> | undefined;
  // "npm run dev" and /garage?net=off or ?net=slow show both without a broken connection.
  let trial = import.meta.env.DEV ? new URLSearchParams(location.search).get('net') : null;

  /** How long an answer takes, or nothing when there is none. */
  async function ask(): Promise<number | undefined> {
    if (trial) return trial === 'off' ? undefined : SLOW * 2;
    const url = new URL(`/favicon.svg?net=${Date.now()}`, location.href).href;
    const start = performance.now();
    stop = new AbortController();
    const limit = setTimeout(() => stop?.abort(), GIVE_UP);
    try {
      // The service worker leaves HEAD requests alone, so a saved copy never answers.
      await fetch(url, { method: 'HEAD', cache: 'no-store', signal: stop.signal });
      // The browser's own clock: a page that is busy drawing does not make the network look slow.
      return performance.getEntriesByName(url).at(-1)?.duration ?? performance.now() - start;
    } catch {
      return;
    } finally {
      clearTimeout(limit);
    }
  }
  async function look(): Promise<Net> {
    clearTimeout(timer);
    const took = await ask();
    let next = net;
    if (took === undefined) {
      lost++;
      if (lost > 1 || !navigator.onLine || trial) next = 'off';
    } else {
      lost = 0;
      const type = (navigator as { connection?: { effectiveType?: string } }).connection?.effectiveType;
      late = took > SLOW || type === '2g' || type === 'slow-2g' ? Math.min(2, late + 1) : Math.max(0, late - 1);
      if (late === 2 || trial) next = 'slow';
      else if (!late || net === 'off') next = 'on';
    }
    const unsure = next !== 'off' && (lost > 0 || late === 1);
    timer = window.setTimeout(() => document.hidden || check(), unsure ? NEXT.unsure : NEXT[next]);
    if (next !== net) change((net = next));
    return net;
  }
  const check = () => (running ??= look().finally(() => (running = undefined)));
  /** Something changed: an answer that is still on its way no longer counts. */
  async function again() {
    stop?.abort();
    await running;
    void check();
  }
  addEventListener('offline', again);
  addEventListener('online', again);
  document.addEventListener('visibilitychange', () => document.hidden || check());
  void check();
  return {
    check() {
      if (trial === 'off' && net === 'off') trial = null;
      return check();
    },
  };
}
