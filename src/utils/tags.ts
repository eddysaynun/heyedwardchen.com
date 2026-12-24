import { getPublishedPosts } from './published';

export interface TagEntry {
  name: string;
  count: number;
}

export const TAGS_PER_PAGE = 12;

export async function getAllTagsWithCounts(): Promise<TagEntry[]> {
  return countTags(await getPublishedPosts());
}

export function countTags(posts: { data: { tags: string[] } }[]): TagEntry[] {
  const counts = new Map<string, number>();
  for (const { data } of posts) {
    for (const tag of data.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return Array.from(counts, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

export function paginateTags(tags: TagEntry[], page: number) {
  const totalPages = Math.max(1, Math.ceil(tags.length / TAGS_PER_PAGE));
  const start = (page - 1) * TAGS_PER_PAGE;
  return {
    items: tags.slice(start, start + TAGS_PER_PAGE),
    totalPages,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  };
}
