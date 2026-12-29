import { mayContain, searchBits, maxBodies } from '../utils/search-filter.mjs';
import type { SearchPost } from '../utils/search';

interface Filters {
  filters: Record<string, [string, string]>;
  excerpts: Record<string, Record<string, string>>;
}
let filters: Promise<Filters> | undefined;
let quick: Filters['excerpts'] = {};
let full: Promise<SearchPost[]> | undefined;
const bodies = new Map<string, Promise<string>>();
const recent = new Map<string, number>();

// Count distinct searches, not every prefix typed. Do not persist query history.
function frequentSearch(phrase: string) {
  const now = performance.now();
  for (const [word, time] of recent) {
    if (now - time > 30000 || phrase.startsWith(word) || word.startsWith(phrase)) recent.delete(word);
  }
  recent.set(phrase, now);
  return recent.size >= 3;
}

export function cachedSearch(query: string) {
  return !!full || Object.hasOwn(quick, query.toLowerCase());
}

async function get(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Search index unavailable');
  return response;
}

function loadFilters(url: string) {
  return filters ??= get(url).then(r => r.json()).then((data: Filters) => {
    if (!data.filters || !data.excerpts) throw new Error('Invalid search filter');
    quick = data.excerpts;
    return data;
  }).catch(error => {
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
  const frequent = frequentSearch(phrase);
  if (!tag && sources.common?.split(' ').includes(phrase)) return loadAll(sources.index, cards);
  const terms = phrase.split(/\s+/).map(term => ({ term, bits: searchBits(term) }));
  try {
    const { filters: entries, excerpts } = await loadFilters(sources.filter);
    if (!current()) return [];
    const selected = cards.filter(card => !tag || tag === 'all' || card.tags.includes(tag));
    if (Object.hasOwn(excerpts, phrase)) {
      const hits = excerpts[phrase];
      const matches = selected.map(card => hits[card.slug]
        ? { ...card, content: hits[card.slug], excerpt: hits[card.slug] } : card);
      if (!/^[a-z]{5,32}$/.test(phrase) || matches.some(card => card.content ||
          [card.title, card.description, ...card.tags].some(value => value.toLowerCase().includes(phrase)))) {
        return matches;
      }
    }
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
    const missing = [...requests.values()].filter(id => !bodies.has(id)).length;
    // Reuse fetched shards. On a fast connection, switch to one compressed
    // index when a series of searches would fetch most of the collection.
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string; downlink?: number }
    }).connection;
    const limited = connection?.saveData || (connection?.effectiveType && connection.effectiveType !== '4g')
      || (connection?.downlink ?? Infinity) < 2;
    if (missing > Math.min(maxBodies, cards.length / 2) ||
        (frequent && !limited && missing >= 3 && bodies.size + missing >= cards.length * .6)) {
      return loadAll(sources.index, cards);
    }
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
