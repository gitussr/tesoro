import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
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

export const collections = { docs, guides };
