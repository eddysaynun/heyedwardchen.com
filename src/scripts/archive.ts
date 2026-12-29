import './search';
import { canonicalTag } from '../utils/taxonomy';
const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#tag-filters [data-tag]'));
const toggle = document.querySelector<HTMLButtonElement>('#toggle-tags');
const filters = document.getElementById('tag-filters')!;
const list = document.getElementById('posts-list')!;
const count = document.getElementById('matched-count')!;
const posts = Array.from(list.querySelectorAll<HTMLElement>('.post'));
const sort = document.querySelector<HTMLSelectElement>('#post-sort')!;
function setExpanded(expand: boolean) {
  filters.classList.toggle('expanded', expand);
  toggle?.setAttribute('aria-expanded', String(expand));
  filters.scrollTop = 0;
}
toggle?.addEventListener('click', () => setExpanded(!filters.classList.contains('expanded')));
filters.parentElement?.addEventListener('keydown', event => {
  if (event.key === 'Escape' && filters.classList.contains('expanded')) {
    setExpanded(false);
    toggle?.focus();
  }
});
let currentOrder = 'published';
function applyFilters() {
  const url = new URL(location.href);
  const params = url.searchParams;
  const requested = canonicalTag(params.get('tag') || 'all');
  const tag = buttons.find(b => b.dataset.tag === requested)?.dataset.tag ?? 'all';
  if (params.has('tag') && (params.get('tag') !== tag || tag === 'all')) {
    if (tag === 'all') params.delete('tag'); else params.set('tag', tag);
    history.replaceState(null, '', url);
  }
  const order = params.get('sort') === 'updated' ? 'updated' : 'published';
  sort.value = order;
  buttons.forEach(button => {
    const active = button.dataset.tag === tag;
    button.classList.toggle('on', active);
    button.setAttribute('aria-pressed', String(active));
  });
  if (order !== currentOrder) {
    currentOrder = order;
    posts.sort((a, b) => Number(b.dataset.pinned === 'true') - Number(a.dataset.pinned === 'true') ||
      Number(b.dataset[order]) - Number(a.dataset[order]));
    list.replaceChildren(...posts);
  }
  posts.forEach(post => {
    post.hidden = tag !== 'all' && !JSON.parse(post.dataset.tags!).includes(tag);
  });
  count.textContent = tag === 'all' ? '' : posts.filter(p => !p.hidden).length + ' / ';
  setExpanded(false);
  document.dispatchEvent(new Event('blog:filter'));
}
function update(key: string, value?: string) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
  if (url.href !== location.href) history.pushState(null, '', url);
  applyFilters();
}
buttons.forEach(button => button.addEventListener('click', () =>
  update('tag', button.dataset.tag === 'all' ? undefined : button.dataset.tag)));
sort.addEventListener('change', () => update('sort', sort.value === 'updated' ? 'updated' : undefined));
window.addEventListener('popstate', applyFilters);
applyFilters();
