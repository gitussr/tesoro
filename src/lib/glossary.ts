import { getCollection, render, type CollectionEntry } from 'astro:content';
import { pad, phases } from '@/config/curriculum';
import { getChapters } from '@/lib/docs';

export interface Term {
  id: string;
  term: string;
  aka?: string;
  definition: string;
  /** Where the term is taught. `planned` means that no chapter covers it yet. */
  learn: { href: string; label: string; phase: number; planned: boolean };
  related: { id: string; term: string }[];
}

/** Every term in alphabetical order, with its links resolved and checked. */
export async function getTerms(): Promise<Term[]> {
  const entries = await getCollection('glossary');
  const terms = await Promise.all(
    entries.map(async ({ id, data }) => ({
      id,
      term: data.term,
      aka: data.aka,
      definition: data.definition,
      learn: await resolveLearn(id, data.learn),
      related: data.related.map((reference) => {
        const match = entries.find((entry) => entry.id === reference.id);
        if (!match) throw new Error(`Glossary term "${id}": related term "${reference.id}" does not exist.`);
        return { id: match.id, term: match.data.term };
      }),
    })),
  );
  return terms.sort((a, b) => a.term.localeCompare(b.term, 'en'));
}

async function resolveLearn(id: string, target: string): Promise<Term['learn']> {
  const [path = '', anchor] = target.split('#');
  const isChapter = path.includes('/');
  const moduleSlug = isChapter ? path.split('/')[1] : path;
  const phase = phases.find(({ modules }) => modules.some(({ slug }) => slug === moduleSlug));
  const module = phase?.modules.find(({ slug }) => slug === moduleSlug);
  if (!phase || !module) throw new Error(`Glossary term "${id}": module "${moduleSlug}" does not exist.`);

  if (isChapter) {
    const all: CollectionEntry<'docs'>[] = await getCollection('docs');
    const entry = all.find((chapter) => chapter.id === path);
    const heading = entry && (await render(entry)).headings.find(({ slug }) => slug === anchor);
    if (!heading) throw new Error(`Glossary term "${id}": "${target}" is not a chapter section.`);

    // A chapter that is still a draft is not in the public build, so point to its module instead.
    if ((await getChapters()).some((chapter) => chapter.entry.id === path)) {
      const { chapter, title } = entry.data;
      return { href: `/docs/${target}`, label: `Chapter ${chapter}: ${title}`, phase: phase.number, planned: false };
    }
  }
  return {
    href: `/roadmap#${module.slug}`,
    label: `Module ${pad(module.number)}: ${module.title}`,
    phase: phase.number,
    planned: true,
  };
}
