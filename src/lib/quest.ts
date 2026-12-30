/** What kind of level a chapter section is, and which levels this reader has cleared. */
export type LevelKind = 'mission' | 'lesson' | 'build' | 'bugs' | 'practice' | 'boss' | 'books' | 'cards';

export const levelNames: Record<LevelKind, string> = {
  mission: 'Mission',
  lesson: 'Lesson',
  build: 'Build',
  bugs: 'Bug hunt',
  practice: 'Practice',
  boss: 'Boss challenge',
  books: 'Library',
  cards: 'Final cards',
};

/** The colour of each kind of level, on the map and in the 3D world. */
export const levelColors: Record<LevelKind, string> = {
  mission: '#ffffff', lesson: '#ffffff', build: '#ffd98a', bugs: '#ffb8a6', practice: '#a9e8bc', boss: '#8b3fe0', books: '#a8dff8', cards: '#d3c2ff',
};

const patterns: [RegExp, LevelKind][] = [
  [/^Learning objectives/, 'mission'],
  [/^Project\b/, 'build'],
  [/^Common .*(errors|mistakes)/, 'bugs'],
  [/^Practical exercises/, 'practice'],
  [/^Challenge\b/, 'boss'],
  [/^Further reading/, 'books'],
  [/^Checkpoint/, 'cards'],
];

/** Reads the kind from the heading, so chapters need no extra markup. */
export function levelKind(heading: string): LevelKind {
  const title = levelTitle(heading);
  return patterns.find(([pattern]) => pattern.test(title))?.[1] ?? 'lesson';
}

/** "5.4 Returning a result" becomes "Returning a result". */
export const levelTitle = (heading: string) => heading.replace(/^\s*\d+\.\d+\s+/, '');

const KEY = 'tesoro-levels';

function read(): Record<string, string[]> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? (saved as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function getCleared(quest: string): Set<string> {
  const saved = read()[quest];
  return new Set(Array.isArray(saved) ? saved : []);
}

export function clearLevel(quest: string, level: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [quest]: [...getCleared(quest).add(level)] }));
  } catch {
    // The level still counts until the page is closed.
  }
  document.dispatchEvent(new Event('tesoro:progress'));
}
