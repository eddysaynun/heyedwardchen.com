/// <reference types="astro" />
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { isPublished } from './src/utils/publication.mjs';
import remarkNotes, { noteIndex } from './src/plugins/remark-notes.mjs';
import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import remarkCitations from './src/plugins/remark-citations.mjs';
import rehypeTables from './src/plugins/rehype-tables.mjs';

import { blogImages } from './src/plugins/blog-images.mjs';
import cloudflare from "@astrojs/cloudflare";

// Astro compiles Markdown before the content collection can be queried.
function publicNotes() {
  const dir = new URL('./src/content/blog/', import.meta.url);
  if (!existsSync(dir)) return [];
  const posts = readdirSync(dir).filter(name => /\.mdx?$/.test(name)).map(name => {
    const { frontmatter: data, content } = parseFrontmatter(readFileSync(new URL(name, dir), 'utf8'));
    return { slug: data.slug ?? name.replace(/\.mdx?$/, ''), data, content };
  });
  return posts.filter(post => isPublished(post.data));
}

const notes = publicNotes();
const images = blogImages(notes);

export default defineConfig({
  site: 'https://heyedwardchen.com',

  integrations: [
    tailwind(),
    images.integration,
    {
      name: 'publication-assets',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          const { buildSocialImages } = await import('./scripts/build-social-images.mjs');
          await buildSocialImages(dir);
          const files = ['search-index.json', 'api/rss.xml', 'sitemap.xml'];
          const hashes = Object.fromEntries(files.map(path => [
            path, createHash('sha256').update(readFileSync(new URL(path, dir))).digest('hex'),
          ]));
          await writeFile(new URL('build-info.json', dir), JSON.stringify({ builtAt: Date.now(), hashes }));
        },
      },
    },
    {
      name: 'legacy-tag-pages',
      hooks: {
        'astro:build:done': ({ dir }) => {
          // Former archive pages should never shadow a real numeric tag.
          for (let page = 2; page <= 7; page++) {
            const path = 'tags/' + page;
            if (!existsSync(new URL(path + '/index.html', dir))) {
              appendFileSync(new URL('_redirects', dir), '/' + path + ' /tags/ 301\n/' + path + '/ /tags/ 301\n');
            }
          }
        },
      },
    },
  ],

  markdown: {
    remarkPlugins: [remarkCitations, [remarkNotes, { names: noteIndex(notes) }]],
    rehypePlugins: [images.rehype, rehypeTables],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: false,
    },
  },

  output: "hybrid",
  adapter: cloudflare()
});
