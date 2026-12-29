import { defineCollection } from 'astro:content';
import { blogSchema } from '../utils/blog-schema.mjs';

export const collections = {
  blog: defineCollection({ type: 'content', schema: blogSchema }),
};
