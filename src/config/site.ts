export const site = {
  name: 'Tesoro',
  description:
    'LLM engineering documentation, from a first Python program to production systems.',
  themeStorageKey: 'tesoro-theme',
  repository: 'https://github.com/gitussr/tesoro',
  /** For someone who is new. Linked from the home page and the footer, and found by the search. */
  guide: { label: 'New to code?', href: '/getting-started' },
  navigation: [
    { label: 'Roadmap', href: '/roadmap' },
    { label: 'Projects', href: '/projects' },
  ],
  /** To look things up. Linked from the footer and found by the search, not in the menus. */
  library: [
    { label: 'Glossary', href: '/glossary' },
    { label: 'Resources', href: '/resources' },
  ],
} as const;
