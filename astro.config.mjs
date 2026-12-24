/// <reference types="astro" />
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { isPublished } from './src/utils/publication.mjs';
import remarkNotes, { noteIndex } from './src/plugins/remark-notes.mjs';
import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import remarkCitations from './src/plugins/remark-citations.mjs';

import cloudflare from "@astrojs/cloudflare";

// Astro compiles Markdown before the content collection can be queried.
function publicNotes() {
  const dir = new URL('./src/content/blog/', import.meta.url);
  if (!existsSync(dir)) return new Map();
  const posts = readdirSync(dir).filter(name => /\.mdx?$/.test(name)).map(name => {
    const { frontmatter: data } = parseFrontmatter(readFileSync(new URL(name, dir), 'utf8'));
    return { slug: data.slug ?? name.replace(/\.mdx?$/, ''), data };
  });
  return noteIndex(posts.filter(post => isPublished(post.data)));
}

function addImageAttributes() {
  return (tree) => {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;

      if (node.type === 'element' && node.tagName === 'img') {
        node.properties = {
          loading: 'lazy',
          decoding: 'async',
          ...node.properties,
        };
      }

      if (Array.isArray(node.children)) {
        node.children.forEach(visit);
      }
    };

    visit(tree);
  };
}

export default defineConfig({
  site: 'https://heyedwardchen.com',

  integrations: [
    tailwind(),
  ],

  markdown: {
    remarkPlugins: [remarkCitations, [remarkNotes, { names: publicNotes() }]],
    rehypePlugins: [addImageAttributes],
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
