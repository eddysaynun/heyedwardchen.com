import { createGraph } from './map-graph';
import { saved, type Entry } from './library';
import { postPath } from '../utils/paths.mjs';
import { t } from '../utils/i18n';

const container = document.getElementById('connections')!;
const views = document.getElementById('map-views')!;
const text = (zh: string, en: string) => document.documentElement.lang === 'en' ? en : zh;
const label = (key: string) => t(key, document.documentElement.lang === 'en' ? 'en' : 'zh-CN');
const groupUrl = (field: string, key: string) => '?' + new URLSearchParams({ [field]: key });
const canvas = document.getElementById('map-network')!;
const filters = document.getElementById('map-filters')!;
const tagPanel = document.querySelector<HTMLDetailsElement>('#tags')!;
const tagLinks = tagPanel.querySelectorAll<HTMLAnchorElement>('a[data-tag]');
const body = document.getElementById('map-results')!;
const posts: Entry[] = [...body.querySelectorAll<HTMLElement>('[data-entry]')].map(row =>
  ({ ...JSON.parse(row.dataset.entry!), title: row.textContent! }));
const topics = new Map<string, number>();
for (const post of posts) topics.set(post.topic, (topics.get(post.topic) ?? 0) + 1);
const seriesNames = new Set(posts.flatMap(p => p.series ? [p.series] : []));
const tagNames = new Set([...tagLinks].map(a => a.dataset.tag!));
let highlight: ReturnType<typeof createGraph> | undefined;

function element<K extends keyof HTMLElementTagNameMap>(name: K, style: string, title = '') {
  const node = document.createElement(name);
  node.className = style;
  node.textContent = title;
  return node;
}

function link(href: string, style: string, title: string) {
  const node = element('a', style, title);
  node.href = href;
  return node;
}

function revealFilter() {
  const active = filters.querySelector<HTMLElement>('[aria-current]');
  if (!active) return;
  const row = active.parentElement!;
  const x = active.offsetLeft;
  if (x < row.scrollLeft || x + active.offsetWidth > row.scrollLeft + row.clientWidth) {
    row.scrollLeft = x - (row.clientWidth - active.offsetWidth) / 2;
  }
}

function render(resetTags = true) {
  const isList = location.pathname === '/tags/';
  const params = new URLSearchParams(location.search);
  function selected(field: string, choices: Set<string> | Map<string, number>) {
    const value = params.get(field);
    return value && choices.has(value) ? value : undefined;
  }
  const current = posts.find(p => p.slug === params.get('article'));
  const series = !current ? selected('series', seriesNames) : undefined;
  const tag = !current && !series ? selected('tag', tagNames) : undefined;
  const topic = !current && !series && !tag ? selected('topic', topics) : undefined;
  const all = !current && !topic && !series && !tag;
  document.title = label(isList ? 'tags.title' : 'map.title');
  for (const a of views.querySelectorAll('a')) {
    a.search = location.search;
    if (a.pathname === location.pathname) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (resetTags) tagPanel.open = isList && all;
  for (const a of tagLinks) {
    a.classList.toggle('on', a.dataset.tag === tag);
    if (a.dataset.tag === tag) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const visited = new Set(saved('visits'));
  const menu = element('nav', 'tags');
  function chip(field: string, key: string, title: string, active: boolean) {
    const a = link(field ? groupUrl(field, key) : location.pathname, active ? 'tag on' : 'tag', title);
    if (field === 'topic') a.dataset.topic = key;
    if (active) a.setAttribute('aria-current', 'page');
    menu.append(a);
    return a;
  }
  chip('', '', text('全部', 'All'), all);
  if (tag) {
    const clear = chip('', '', '#' + tag + ' ×', true);
    clear.setAttribute('aria-label', text('清除标签', 'Clear tag') + ' ' + tag);
  }
  for (const [key, count] of topics) {
    chip('topic', key, label(key), topic === key).append(element('span', 'ct', String(count)));
  }
  for (const name of seriesNames) chip('series', name, name, name === series);
  canvas.hidden = isList;
  const hub = element('div', 'map-hub');
  const list = element('ol', '');
  if (current) {
    hub.append(link(postPath(current.slug), '', current.title + ' ↗'));
    const tags = element('div', 'tags');
    for (const name of current.tags) tags.append(link(groupUrl('tag', name), 'tag', name));
    hub.append(tags);
  } else hub.textContent = series || tag || (topic ? label(topic) : text('全部文章', 'All articles'));

  function relation(post: Entry) {
    const reasons: string[] = [];
    let score = 0;
    if (current) {
      if (current.links.includes(post.slug)) { reasons.push(text('文中引用', 'Cited here')); score += 12; }
      if (post.links.includes(current.slug)) { reasons.push(text('引用本文', 'Links here')); score += 12; }
      if (post.series && post.series === current.series) { reasons.push(post.series); score += 6; }
      const common = post.tags.filter(name => current.tags.includes(name));
      reasons.push(...common.slice(0, 2));
      score += common.length;
    } else if (series ? post.series === series : tag ? post.tags.includes(tag) : !topic || post.topic === topic) {
      score = 1;
      reasons.push(series ? String(post.order).padStart(2, '0') : post.tags.filter(name => name !== tag).slice(0, 2).join(' · '));
    }
    return { post, score, reasons };
  }
  const results = posts.filter(p => p !== current).map(relation).filter(r => r.score)
    .sort((a, b) => series ? a.post.order! - b.post.order! : b.score - a.score);
  for (const { post, reasons } of results) {
    const row = element('li', 'map-branch');
    const seen = visited.has(postPath(post.slug));
    const read = link(postPath(post.slug), 'map-post' + (seen ? ' visited' : ''), post.title);
    const info = element('small', '', reasons.join(' · '));
    if (seen) info.prepend(element('b', '', text('看过', 'Visited') + (info.textContent ? ' · ' : '')));
    read.prepend(info);
    const focus = link(groupUrl('article', post.slug), 'map-refocus', '');
    focus.title = text('查看关联', 'Explore connections');
    focus.setAttribute('aria-label', focus.title + ' · ' + post.title);
    focus.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="5" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8 11l7-5M8 13l7 5"/></svg>';
    row.append(read, focus);
    list.append(row);
  }
  if (!results.length) {
    list.append(element('li', '', text('暂无关联文章', 'No related articles yet')));
  }
  body.replaceChildren(hub, list);
  const scroll = filters.firstElementChild?.scrollLeft || 0;
  filters.replaceChildren(menu);
  menu.scrollLeft = tag || all ? 0 : scroll;
  revealFilter();
  if (!isList) {
    const active = new Set(results.map(r => r.post));
    if (current) active.add(current);
    highlight ??= createGraph(posts);
    highlight(active, current, tag, visited);
  }
}

if (posts.length) {
  // Static links lead to the tag archives. Query-only links keep the active view.
  for (const a of tagLinks) a.href = groupUrl('tag', a.dataset.tag!);
  render();
  views.hidden = false;
  new ResizeObserver(revealFilter).observe(filters);
  container.addEventListener('click', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element && event.target.closest('a');
    const blank = event.target === document.getElementById('map-canvas');
    if (!blank && (!anchor || !['/map/', '/tags/'].includes(anchor.pathname))) return;
    event.preventDefault();
    if (anchor?.matches('.graph-node.selected[data-topic]')) {
      body.querySelector<HTMLAnchorElement>('.map-hub a')?.click();
      return;
    }
    const href = anchor?.href || location.pathname;
    if (new URL(href, location.href).href !== location.href) history.pushState(null, '', href);
    render();
    if (anchor?.matches('.graph-node, [data-view]') || blank) return;
    const focus = filters.querySelector<HTMLElement>('[aria-current]') || body.querySelector<HTMLElement>('.map-hub a');
    focus?.focus({ preventScroll:true });
    window.scrollTo({ top:0, behavior:'instant' });
  });
  window.addEventListener('popstate', () => render());
  document.addEventListener('i18n:change', () => render(false));
  window.addEventListener('pageshow', event => { if (event.persisted) render(false); });
}
