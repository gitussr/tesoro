import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** Files live at docs/<phase>/<module>/<chapter>.mdx, so phase and module come from the path. */
const docs = defineCollection({
  loader: glob({ base: './src/content/docs', pattern: '**/*.mdx' }),
  schema: z.object({
    title: z.string(),
    description: z.string().max(180),
    chapter: z.number().int().positive(),
    difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
    studyTime: z.string(),
    prerequisites: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    status: z.enum(['draft', 'published']).default('draft'),
  }),
});

/** Standalone pages, such as Getting Started. */
const guides = defineCollection({
  loader: glob({ base: './src/content/guides', pattern: '**/*.mdx' }),
  schema: z.object({ title: z.string(), description: z.string().max(180) }),
});

/** The field meanings are documented at the top of the file itself. */
const glossary = defineCollection({
  loader: file('./src/content/glossary/terms.yaml'),
  schema: z.object({
    term: z.string(),
    aka: z.string().optional(),
    definition: z.string().max(320),
    learn: z.string(),
    related: z.array(reference('glossary')).default([]),
  }),
});

/** The field meanings are documented at the top of the file itself. */
const projects = defineCollection({
  loader: file('./src/content/projects/projects.yaml'),
  schema: z.object({
    section: z.string(),
    summary: z.string().max(140),
    uses: z.string().max(60),
    icon: z.string(),
  }),
});

export const collections = { docs, guides, glossary, projects };
