// Long-form write-ups live in the person's content folder: site/writeups/*.md
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { resolve } from 'node:path';

const SITE_DIR = resolve(process.env.SITE_DIR ?? 'site');

const writeups = defineCollection({
  loader: glob({ pattern: '*.md', base: `${SITE_DIR}/writeups` }),
  schema: z.object({
    title: z.string().min(1),
    date: z.coerce.date(),
    summary: z.string().min(1),
  }),
});

export const collections = { writeups };
