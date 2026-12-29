/**
 * 文章排序工具
 * 支持置顶文章优先，然后按日期倒序排列
 */

export interface BlogPost {
  data: {
    pubDate?: Date;
    pinned?: boolean;
    [key: string]: unknown;
  };
  slug: string;
  [key: string]: unknown;
}

/**
 * 按置顶和日期排序文章
 * @param posts 文章数组
 * @returns 排序后的文章数组（置顶在前，各自按日期倒序）
 */
export function sortPostsByPinnedAndDate<T extends BlogPost>(posts: T[]): T[] {
  return [...posts].sort((a, b) =>
    Number(!!b.data.pinned) - Number(!!a.data.pinned) ||
    (b.data.pubDate?.getTime() ?? -Infinity) - (a.data.pubDate?.getTime() ?? -Infinity));
}

export function formatDate(date: Date, locale = 'zh-CN', options: Intl.DateTimeFormatOptions = {}) {
  return date.toLocaleDateString(locale, { ...options, timeZone: 'UTC' });
}

export function groupPostsByYearMonth<T extends BlogPost>(posts: T[]): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  for (const post of posts) {
    const key = post.data.pubDate?.toISOString().slice(0, 7) ?? 'undated';
    (groups[key] ??= []).push(post);
  }
  return groups;
}

export function hasUpdate({ pubDate, updatedDate }: { pubDate?: Date; updatedDate?: Date }) {
  return updatedDate && (!pubDate || updatedDate.toISOString().slice(0, 10) > pubDate.toISOString().slice(0, 10));
}
