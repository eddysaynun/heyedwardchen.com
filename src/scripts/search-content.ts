import { mayContain, searchBits, maxBodies } from '../utils/search-filter.mjs';
import type { SearchPost } from '../utils/search';

type Filters = Record<string, [string, string]>;
let filters: Promise<Filters> | undefined;
let full: Promise<SearchPost[]> | undefined;
const bodies = new Map<string, Promise<string>>();

async function get(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Search index unavailable');
  return response;
}

function loadFilters(url: string) {
  return filters ??= get(url).then(r => r.json()).catch(error => {
    filters = undefined;
    throw error;
  });
}

function body(id: string) {
  if (!bodies.has(id)) {
    bodies.set(id, get('/_astro/body-' + id + '.txt').then(r => r.text()).catch(error => {
      bodies.delete(id);
      throw error;
    }));
  }
  return bodies.get(id)!;
}

function loadAll(url: string | undefined, cards: SearchPost[]) {
  return full ??= (async () => {
    if (url && url !== '/search-index.json') {
      try {
        const text = await (await get(url)).json();
        if (cards.every(card => typeof text[card.slug] === 'string')) {
          return cards.map(card => ({ ...card, content: text[card.slug] }));
        }
      } catch {
        // The page can outlive its hashed assets across a deployment.
      }
    }
    return (await get('/search-index.json')).json();
  })().catch(error => { full = undefined; throw error; });
}

export async function searchContent(cards: SearchPost[], query: string, tag: string | null,
  sources: DOMStringMap, current: () => boolean): Promise<SearchPost[]> {
  if (full || !sources.filter) return loadAll(sources.index, cards);
  const phrase = query.toLowerCase();
  if (!tag && sources.common?.split(' ').includes(phrase)) return loadAll(sources.index, cards);
  const terms = phrase.split(/\s+/).map(term => ({ term, bits: searchBits(term) }));
  try {
    const entries = await loadFilters(sources.filter);
    if (!current()) return [];
    const selected = cards.filter(card => !tag || tag === 'all' || card.tags.includes(tag));
    const requests = new Map<SearchPost, string>();
    for (const card of selected) {
      // A phrase in the title/description already has its final rank and excerpt.
      if ((card.title + '\n' + card.description).toLowerCase().includes(phrase)) continue;
      const [id, encoded] = entries[card.slug];
      const filter = atob(encoded);
      const meta = [card.title, card.description, ...card.tags].join('\n').toLowerCase();
      if (terms.every(({ term, bits }) => meta.includes(term) || mayContain(filter, bits))) {
        requests.set(card, id);
      }
    }
    // Broad queries are cheaper as one compressed request.
    if (requests.size > Math.min(maxBodies, cards.length / 2)) return loadAll(sources.index, cards);
    const posts = await Promise.all(selected.map(async card => {
      const id = requests.get(card);
      return id ? { ...card, content: await body(id) } : card;
    }));
    if (!current()) return [];
    // A misspelled word can match outside the exact-match candidates.
    if (/^[a-z]{5,32}$/.test(phrase) && !posts.some(p =>
      [p.title, p.description, p.content, ...p.tags].some(text => text.toLowerCase().includes(phrase)))) {
      return loadAll(sources.index, cards);
    }
    return posts;
  } catch {
    if (!current()) return [];
    return loadAll(sources.index, cards);
  }
}
