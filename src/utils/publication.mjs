/** @param {{ draft?: boolean, pubDate?: Date }} data */
export function isPublished(data, now = new Date()) {
  return !data.draft && (!data.pubDate || data.pubDate <= now);
}
