interface TextNode {
  type: string;
  value?: string;
  alt?: string;
  children?: TextNode[];
}

export function toSearchText(node: TextNode): string {
  if (node.type === 'html') return '';
  if (node.type === 'image') return node.alt ?? '';
  if (node.value !== undefined) return node.value;
  return (node.children ?? []).map(toSearchText).join(node.type === 'paragraph' || node.type === 'heading' ? '' : ' ').replace(/\s+/g, ' ').trim();
}

export function searchExcerpt(content: string, query: string): string {
  const match = content.toLowerCase().indexOf(query.toLowerCase());
  const start = Math.max(0, match - 45);
  const end = start + 180;
  return `${start ? '…' : ''}${content.slice(start, end)}${end < content.length ? '…' : ''}`;
}

export interface SearchPost {
  title: string; description: string; slug: string;
  published: string | null; tags: string[]; content: string;
}

// A single typo in an English word can fall back to a nearby spelling.
// Never split version numbers, symbols or Chinese phrases into partial hits.
function oneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export function searchPosts(posts: SearchPost[], query: string, tag?: string | null) {
  const phrase = query.trim().toLowerCase();
  if (!phrase) return [];
  const terms = [...new Set(phrase.split(/\s+/))];
  const candidates = posts.filter(p => !tag || tag === 'all' || p.tags.includes(tag)).map(post => ({
    post, text: [post.title, post.description, post.content, ...post.tags].join('\n').toLowerCase(),
  }));
  const matches = candidates.filter(({ text }) => terms.every(term => text.includes(term)));
  if (!matches.length && /^[a-z]{5,32}$/.test(phrase)) {
    return candidates.flatMap(({ post, text }) => {
      const word = text.match(/[a-z]+/g)?.find(word => oneEdit(phrase, word));
      return word ? [{ post, terms: [word] }] : [];
    });
  }
  return matches.map(({ post, text }) => ({
    post, terms: terms.length > 1 ? [phrase, ...terms] : terms,
    rank: post.title.toLowerCase().includes(phrase) ? 2 : Number(text.includes(phrase)),
  })).sort((a, b) => b.rank - a.rank);
}

export function matchedTerm(text: string, terms: string[]) {
  const lower = text.toLowerCase();
  return terms.find(term => lower.includes(term));
}
