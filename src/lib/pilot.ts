/** The visitor: what SORO asked on arrival, and what they have earned. Kept in this browser only. */
export type Realm = 'iron' | 'water' | 'paper' | 'root';
export const realms: { id: Realm; name: string }[] = [
  { id: 'iron', name: 'Emerald board' },
  { id: 'water', name: 'Ocean board' },
  { id: 'paper', name: 'Snow board' },
  { id: 'root', name: 'Ember board' },
];
export interface Pilot {
  name: string;
  role: 'Newcomer' | 'Prompter' | 'Builder';
  realm: Realm;
  /** Right answers in the mind scan, 0 to 3. */
  signal: number;
}
/** Also read in GameLayout.astro, before the first paint. */
const KEY = 'tesoro-pilot';

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function getPilot(): Pilot | undefined {
  const saved = read(KEY) as Partial<Pilot> | null;
  if (!saved || typeof saved !== 'object' || typeof saved.name !== 'string') return undefined;
  const realm = realms.find(({ id }) => id === saved.realm)?.id ?? 'iron';
  return { role: 'Newcomer', signal: 0, ...saved, name: saved.name, realm };
}

export function savePilot(pilot: Pilot): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pilot));
  } catch {
    // It still counts until the page is closed.
  }
  setRealm(pilot.realm);
  document.dispatchEvent(new Event('tesoro:pilot'));
}

export function setRealm(realm: Realm): void {
  document.documentElement.dataset.realm = realm;
}

/** Everything that was really earned: gems of cleared levels, and stars of the garage. */
export function getEarned(): { gems: number; stars: number; level: number } {
  const count = (value: unknown): number => (Array.isArray(value) ? value.length : value && typeof value === 'object' ? Object.values(value).reduce((sum: number, item) => sum + count(item), 0) : 0);
  const gems = count(read('tesoro-levels'));
  const garage = read('tesoro-garage');
  const stars = garage && typeof garage === 'object' ? Object.values(garage).reduce((sum: number, item) => sum + (Number(item) || 0), 0) : 0;
  return { gems, stars, level: 1 + Math.floor((gems + stars) / 5) };
}
