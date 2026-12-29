import { z } from 'astro/zod';

export const blogSchema = z.object({
  title: z.string(),
  description: z.string(),
  pubDate: z.date().optional(),
  updatedDate: z.date().optional(),
  tags: z.array(z.string()).default([]),
  draft: z.boolean().default(false),
  series: z.string().trim().min(1).optional(),
  seriesOrder: z.number().int().positive().optional(),
  pinned: z.boolean().default(false),
});
