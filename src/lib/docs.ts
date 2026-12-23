import { getCollection, type CollectionEntry } from 'astro:content';
import { phases, type Module, type Phase } from '@/config/curriculum';

export interface Chapter {
  entry: CollectionEntry<'docs'>;
  phase: Phase;
  module: Module;
  href: string;
}

/** Drafts appear in `astro dev`, and in builds only when SHOW_DRAFTS=true. */
const showDrafts = import.meta.env.DEV || process.env.SHOW_DRAFTS === 'true';

/** Every visible chapter, in curriculum order. */
export async function getChapters(): Promise<Chapter[]> {
  const entries = await getCollection(
    'docs',
    ({ data }) => showDrafts || data.status === 'published',
  );

  return entries.map(toChapter).sort(
    (a, b) =>
      a.module.number - b.module.number || a.entry.data.chapter - b.entry.data.chapter,
  );
}

function toChapter(entry: CollectionEntry<'docs'>): Chapter {
  const [phaseSlug, moduleSlug, ...rest] = entry.id.split('/');
  const phase = phases.find(({ slug }) => slug === phaseSlug);
  const module = phase?.modules.find(({ slug }) => slug === moduleSlug);

  if (!phase || !module || rest.length !== 1) {
    throw new Error(
      `"${entry.id}" does not match the curriculum. Expected docs/<phase>/<module>/<chapter>.mdx ` +
        'using slugs from src/config/curriculum.ts.',
    );
  }
  return { entry, phase, module, href: `/docs/${entry.id}` };
}
