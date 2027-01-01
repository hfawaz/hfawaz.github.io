import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    paperId: z.string().optional(),
    series: z
      .object({
        id: z.string(),
        title: z.string(),
        part: z.number().int().positive(),
        total: z.number().int().positive(),
        repoUrl: z.url().optional(),
        repoLabel: z.string().optional(),
      })
      .optional(),
    tags: z.array(z.string()).min(1),
    hideLeadFigure: z.boolean().optional(),
    figure: z
      .object({
        src: z.string(),
        width: z.number(),
        height: z.number(),
        alt: z.string(),
        caption: z.string(),
        pdf: z.url().optional(),
      })
      .optional(),
  }),
});

export const collections = { blog };
