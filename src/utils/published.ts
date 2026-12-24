import { normalizeTags } from './taxonomy';
import { defaultSeries } from './series';
import { getCollection } from 'astro:content';
import { isPublished } from './publication.mjs';

export async function getPublishedPosts() {
  const now = new Date();
  const posts = await getCollection('blog', ({ data }) => isPublished(data, now));
  return posts.map(post => ({
    ...post,
    data: { ...defaultSeries(post), ...post.data, tags: normalizeTags(post.data.tags) },
  }));
}
