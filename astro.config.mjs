/// <reference types="astro" />
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { copyFile, writeFile } from 'node:fs/promises';
import { optimizePages } from './scripts/optimize-pages.mjs';
import { readNotes } from './scripts/read-notes.mjs';
import remarkNotes, { noteIndex } from './src/plugins/remark-notes.mjs';
import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import remarkCitations from './src/plugins/remark-citations.mjs';
import rehypeBlocks from './src/plugins/rehype-blocks.mjs';

import { blogImages } from './src/plugins/blog-images.mjs';

const notes = readNotes(new URL('./src/content/blog/', import.meta.url));
const images = blogImages(notes);
const dependencies = new Map();

export default defineConfig({
  site: 'https://heyedwardchen.com',

  vite: {
    plugins: [{
      name: 'page-module-dependencies',
      generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === 'chunk' && chunk.isEntry && chunk.imports.length) {
            dependencies.set(chunk.fileName, chunk.imports.filter(path => path.startsWith('_astro/')));
          }
        }
      },
    }],
  },

  integrations: [
    tailwind(),
    images.integration,
    {
      name: 'publication-assets',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          for (const font of ['@fontsource-variable/jetbrains-mono', '@fontsource/newsreader']) {
            await copyFile(new URL('./node_modules/' + font + '/LICENSE', import.meta.url),
              new URL(font.split('/')[1] + '-LICENSE.txt', dir));
          }
          const { buildSocialImages } = await import('./scripts/build-social-images.mjs');
          const posts = JSON.parse(readFileSync(new URL('search-index.json', dir), 'utf8'));
          if (!posts.length) throw new Error('Refusing to publish an empty blog.');
          const searchAssets = await optimizePages(dir, posts, dependencies);
          await buildSocialImages(dir, posts);
          const files = ['search-index.json', 'reading-index.json', ...searchAssets, 'api/rss.xml', 'sitemap.xml'];
          for (const { slug } of posts) {
            files.push(slug.slice(1) + 'index.html', 'images/og/' + slug.split('/')[2] + '.png');
          }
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
    rehypePlugins: [images.rehype, rehypeBlocks],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: false,
    },
  },

  output: 'static',
});
