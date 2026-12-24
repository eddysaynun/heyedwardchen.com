import { postPath } from '../utils/paths.mjs';
import remarkNotes, { noteIndex } from '../plugins/remark-notes.mjs';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import { toSearchText } from '../utils/search';
import type { APIRoute } from 'astro';
import { getPublishedPosts } from '../utils/published';
import { sortPostsByPinnedAndDate } from '../utils/posts';

export const prerender = true;

export const GET: APIRoute = async () => {
  const posts = sortPostsByPinnedAndDate(await getPublishedPosts());

  const parser = remark().use(remarkGfm).use(remarkNotes, { names: noteIndex(posts) });
  const data = posts.map((post, index) => ({
    id: index,
    title: post.data.title,
    description: post.data.description,
    slug: postPath(post.slug),
    published: post.data.pubDate?.toISOString() ?? null,
    tags: post.data.tags,
    content: toSearchText(parser.runSync(parser.parse(post.body), { data: { astro: { frontmatter: post.data } } })),
  }));

  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json' },
  });
};
