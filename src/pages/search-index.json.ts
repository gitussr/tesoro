import type { APIRoute } from 'astro';
import { site } from '@/config/site';
import { getChapters } from '@/lib/docs';
import { getTerms } from '@/lib/glossary';
import { getProjects } from '@/lib/projects';
import type { Entry } from '@/lib/search';

/** Titles and definitions only, so that search can answer before the full-text index has loaded. */
export const GET: APIRoute = async () => {
  const entries: Entry[] = [
    ...(await getChapters()).map(({ entry, phase, href }) => ({
      kind: 'chapter' as const, id: entry.id, title: entry.data.title, note: `Phase ${phase.number}, Chapter ${entry.data.chapter}`, href,
    })),
    ...(await getTerms()).map(({ id, term, aka, definition }) => ({ kind: 'term' as const, title: term, aka, note: definition, href: `/glossary#${id}` })),
    ...(await getProjects()).flatMap(({ chapter, projects }) =>
      projects.map(({ title, href }) => ({ kind: 'project' as const, title, note: `Chapter ${chapter.entry.data.chapter}`, href })),
    ),
    { kind: 'page', title: 'SORO’s Garage', note: '', href: '/garage' },
    { kind: 'page', title: 'Getting started', note: site.guide.label, href: site.guide.href },
    ...[...site.navigation, ...site.library].map(({ label, href }) => ({ kind: 'page' as const, title: label, note: '', href })),
  ];
  return new Response(JSON.stringify(entries), { headers: { 'Content-Type': 'application/json' } });
};
