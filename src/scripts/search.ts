import { labels } from './search-labels';
import { matchedTerm, searchExcerpt, searchPosts, type SearchPost } from '../utils/search';

const input = document.querySelector<HTMLInputElement>('#search-input');
const clear = document.querySelector<HTMLButtonElement>('#clear-search');
const container = document.querySelector<HTMLElement>('#search-results');
const list = container?.querySelector<HTMLElement>('.results-list');
const count = container?.querySelector<HTMLElement>('.results-count');
let data: SearchPost[] | undefined;
// Capture publication order before the visitor can re-sort the list.
export const rows = Array.from(document.querySelectorAll<HTMLElement>('#posts-list .post'));
const dates = new Map<string, string>();
let englishDate: Intl.DateTimeFormat | undefined;
function displayDate(iso: string) {
  if (language() === 'zh-CN') return dates.get(iso) ?? new Date(iso).toLocaleDateString('zh-CN', { timeZone: 'UTC' });
  englishDate ??= new Intl.DateTimeFormat('en', { timeZone: 'UTC' });
  return englishDate.format(new Date(iso));
}

export function tagsOf(row: HTMLElement) {
  return Array.from(row.getElementsByClassName('pill'), a => a.textContent!);
}

let summaries: SearchPost[] | undefined;
function archiveSummaries() {
  return summaries ??= rows.map(row => {
    const link = row.querySelector<HTMLAnchorElement>('h3 a')!;
    const date = row.querySelector<HTMLTimeElement>('time.date');
    // The static cards already contain the UTC dates for the default locale.
    if (date && language() === 'zh-CN') dates.set(date.dateTime, date.textContent!.trim());
    return {
      slug: link.pathname, title: link.textContent ?? '',
      description: row.querySelector('p')?.textContent ?? '',
      published: date?.dateTime ?? null,
      tags: tagsOf(row), content: '',
    };
  });
}
let loading: Promise<SearchPost[]> | undefined;
let request = 0;
let rendered = '';
const language = (): 'en' | 'zh-CN' => (document.documentElement.dataset.lang === 'en' ? 'en' : 'zh-CN');
const escape = (text: string) => text.replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]!));
function highlight(text: string, terms: string[]) {
  const query = matchedTerm(text, terms);
  if (!query) return escape(text);
  const pos = text.toLowerCase().indexOf(query);
  return `${escape(text.slice(0, pos))}<mark>${escape(text.slice(pos, pos + query.length))}</mark>${escape(text.slice(pos + query.length))}`;
}
function load() {
  return loading ??= (async () => {
    const url = input?.dataset.index;
    if (url && url !== '/search-index.json') {
      try {
        const compact = await fetch(url);
        if (compact.ok) {
          const bodies: Record<string, string> = await compact.json();
          const cards = archiveSummaries();
          if (cards.every(row => typeof bodies[row.slug] === 'string')) {
            return data = cards.map(row => ({ ...row, content: bodies[row.slug] }));
          }
        }
      } catch {
        // A tab left open over a deployment may reference a retired asset.
      }
    }
    const response = await fetch('/search-index.json');
    if (!response.ok) throw new Error('Search index unavailable');
    return data = await response.json() as SearchPost[];
  })().catch(error => { loading = undefined; throw error; });
}
// A synchronous visualViewport read during parsing forces the entire archive
// to lay out. Only consult it when the keyboard or viewport actually changes.
const archive = input?.closest('.archive');
const shortScreen = matchMedia('(max-height: 460px)');
let shortViewport = shortScreen.matches;
function compactSearch() {
  archive?.classList.toggle('compact-search', shortViewport && Boolean(input?.value.trim()));
}
function resize() {
  shortViewport = (window.visualViewport?.height ?? innerHeight) <= 460;
  compactSearch();
}
shortScreen.addEventListener('change', event => {
  shortViewport = event.matches;
  compactSearch();
});

let lastSearch: string | undefined;
export async function search(start = performance.now()) {
  const query = input?.value.trim() ?? '';
  if (!container || !list || !count || !clear) return;
  const params = new URLSearchParams(location.search);
  const key = JSON.stringify([query, params.get('tag'), params.get('sort'), language()]);
  if (lastSearch === key) return;
  lastSearch = key;
  compactSearch();
  clear.style.display = query ? 'grid' : 'none';
  container.hidden = !query;
  archive?.classList.toggle('searching', Boolean(query));
  const timeline = document.querySelector<HTMLElement>('.timeline-side');
  if (timeline) timeline.hidden = params.has('tag') || params.get('sort') === 'updated';
  const version = ++request;
  container.removeAttribute('aria-busy');
  if (!query) return;
  let first = true;
  const render = (posts: SearchPost[], pending: boolean) => {
    const results = searchPosts(posts, query, params.get('tag'));
    count.textContent = pending ? labels['search.loading'][language()]
      : labels['search.resultsCount'][language()].replace('{count}', String(results.length));
    const html = results.length ? results.map(({ post, terms }) => {
      // Keep the initial description when the query already matches the card.
      const term = matchedTerm(post.title + ' ' + post.description, terms.slice(0, 1))
        ? undefined : matchedTerm(post.content, terms);
      const excerpt = term ? searchExcerpt(post.content, term) : post.description;
      return `
      <li class="result-item"><a href="${escape(post.slug)}" class="result-link">
        ${post.published ? `<time class="result-date" datetime="${escape(post.published)}">${escape(displayDate(post.published))}</time>` : '<span class="result-date"></span>'}
        <div class="result-body"><h3 class="result-title">${highlight(post.title, terms)}</h3>
        <p class="result-description">${highlight(excerpt, terms)}</p>
        <div class="result-tags">${post.tags.slice(0, 3).map(tag => `<span>#${highlight(tag, terms)}</span>`).join('')}</div></div>
        <span class="result-arrow" aria-hidden="true">→</span></a></li>`;
    }).join('')
      : pending ? '' : `<li class="results-empty">${labels['search.noResults'][language()]}</li>`;
    if (html !== rendered) {
      list.innerHTML = html;
      rendered = html;
    }
    if (results.length && first) {
      performance.measure('blog:search-first', { start });
      first = false;
    }
    if (!pending) performance.measure('blog:search-full', { start });
  };
  if (data) return render(data, false);
  container.setAttribute('aria-busy', 'true');
  render(archiveSummaries(), true);
  try {
    const full = await load();
    if (version === request) render(full, false);
  } catch {
    if (version === request) {
      lastSearch = undefined;
      count.textContent = labels['search.error'][language()];
    }
  } finally {
    if (version === request) container.removeAttribute('aria-busy');
  }
}
function updateQuery() {
  const url = new URL(location.href);
  const query = input?.value.trim();
  if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
  if (url.href !== location.href) history.replaceState(null, '', url);
  void search();
}
export function restore() {
  if (input) input.value = new URL(location.href).searchParams.get('q') ?? '';
  void search();
}
let composing = false;
input?.addEventListener('compositionstart', () => { composing = true; });
input?.addEventListener('compositionend', () => { composing = false; updateQuery(); });
input?.addEventListener('input', event => {
  if (!composing && !(event as InputEvent).isComposing) updateQuery();
});
function prefetch() {
  // Some browsers dispatch a visual resize during initial layout. The soft
  // keyboard can only shrink the viewport after the field has received focus.
  window.visualViewport?.addEventListener('resize', resize);
  // Input will retry if the speculative download fails.
  if (!loading) void load().catch(() => {});
}
input?.addEventListener('focus', prefetch);
document.querySelector('.search')?.addEventListener('submit', event => { event.preventDefault(); if (!composing) updateQuery(); });
clear?.addEventListener('click', () => { if (input) input.value = ''; updateQuery(); input?.focus(); });
document.addEventListener('i18n:change', () => void search());

input?.addEventListener('keydown', event => {
  if (!event.isComposing && event.key === 'Escape' && input) {
    input.value = '';
    updateQuery();
  }
});
export function startSearch() {
  // A visitor may already have typed while the page was streaming.
  if (input && input.value !== input.defaultValue) updateQuery();
  else void search(0);
  if (input === document.activeElement) { resize(); prefetch(); }
}
