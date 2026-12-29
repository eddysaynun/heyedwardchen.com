import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { blogSchema } from '../src/utils/blog-schema.mjs';
import { isPublished } from '../src/utils/publication.mjs';

// Astro needs the public attachment list before the collection is compiled.
// Use the same validation for the staging directory and local builds.
export function readNotes(directory) {
  const dir = directory instanceof URL ? fileURLToPath(directory) : directory;
  if (!existsSync(dir)) return [];
  const notes = [];
  const now = new Date();
  for (const file of readdirSync(dir, { recursive: true })) {
    if (/\.mdx$/i.test(file)) throw new Error('MDX is not supported. Convert to Markdown: ' + file);
    if (!file.endsWith('.md') || file.includes('/') || /^[_.]/.test(file)) continue;
    const { frontmatter, content } = parseFrontmatter(readFileSync(join(dir, file), 'utf8'));
    const result = blogSchema.safeParse(frontmatter);
    if (!result.success) throw new Error(file + ': ' + result.error.message);
    if (isPublished(result.data, now)) {
      notes.push({ slug: frontmatter.slug ?? file.slice(0, -3), data: result.data, content });
    }
  }
  return notes;
}
