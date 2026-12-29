import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import type { Nodes } from 'mdast';
import remarkNotes, { noteIndex } from '../plugins/remark-notes.mjs';
import { getPublishedPosts } from './published';
import { postPath } from './paths.mjs';
import { sortPostsByPinnedAndDate } from './posts';
import { groupByTopic } from './tags';
import { getSeriesPosts } from './series';
import type { Entry } from '../scripts/library';

export async function readingIndex(site?: URL) {
  const posts = sortPostsByPinnedAndDate(await getPublishedPosts());
  const paths = new Map(posts.map(post => [postPath(post.slug), post.slug]));
  const parser = remark().use(remarkGfm).use(remarkNotes, { names: noteIndex(posts) });
  const entries = groupByTopic(posts).flatMap(({ key, articles }) => articles.map((post): Entry => {
    const { slug, data: { title, tags, series } } = post;
    const links = new Set<string>();
    function visit(node: Nodes) {
      if (node.type === 'link' && site) {
        const base = new URL(postPath(slug), site);
        if (!URL.canParse(node.url, base)) return;
        const url = new URL(node.url, base);
        const target = paths.get(url.pathname.replace(/\/?$/, '/'));
        if (url.origin === site.origin && target && target !== slug) links.add(target);
      }
      if ('children' in node) node.children.forEach(visit);
    }
    visit(parser.runSync(parser.parse(post.body)));
    const order = series ? getSeriesPosts(posts, series).indexOf(post) + 1 : undefined;
    return { slug, title, tags, topic: key, series, order, links: [...links] };
  }));
  return entries;
}
