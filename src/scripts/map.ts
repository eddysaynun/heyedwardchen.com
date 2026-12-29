import { createGraph } from './map-graph';
import { saved, type Entry } from './library';
import { postPath } from '../utils/paths.mjs';
import { t } from '../utils/i18n';

const container = document.getElementById('connections')!;
const views = document.getElementById('map-views')!;
const text = (zh: string, en: string) => document.documentElement.lang === 'en' ? en : zh;
const label = (key: string) => t(key, document.documentElement.lang === 'en' ? 'en' : 'zh-CN');
const groupUrl = (field: string, key: string) => '/map/?' + new URLSearchParams({ [field]: key });
const canvas = document.getElementById('map-network')!;
const filters = document.getElementById('map-filters')!;
const body = document.getElementById('map-results')!;
const posts: Entry[] = [...body.querySelectorAll<HTMLElement>('[data-entry]')].map(row =>
  ({ ...JSON.parse(row.dataset.entry!), title: row.textContent! }));
const highlight = createGraph(posts);
let view = 'graph';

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

function render() {
  const params = new URLSearchParams(location.search);
  const current = posts.find(p => p.slug === params.get('article'));
  const topics = [...new Set(posts.map(p => p.topic))];
  const topic = topics.find(key => key === params.get('topic'));
  const series = posts.find(p => p.series === params.get('series'))?.series;
  const tag = posts.flatMap(p => p.tags).find(tag => tag === params.get('tag'));
  const visited = new Set(saved('visits'));
  const menu = element('nav', 'tags');
  function chip(field: string, key: string, title: string, active: boolean) {
    const a = link(field ? groupUrl(field, key) : '/map/', active ? 'tag on' : 'tag', title);
    if (field === 'topic') a.dataset.topic = key;
    if (active) a.setAttribute('aria-current', 'page');
    menu.append(a);
  }
  chip('', '', text('全部', 'All'), !current && !topic && !series && !tag);
  for (const key of topics) chip('topic', key, label(key), !series && !current && !tag && topic === key);
  for (const name of new Set(posts.map(p => p.series))) {
    if (name) chip('series', name, name, !current && name === series);
  }
  canvas.hidden = view !== 'graph';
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
  menu.scrollLeft = scroll;
  const active = new Set(results.map(r => r.post));
  if (current) active.add(current);
  highlight(active, current, tag, visited);
  for (const button of views.querySelectorAll('button')) button.setAttribute('aria-pressed', String(view === button.dataset.view));
  views.hidden = false;
}

if (posts.length) {
  render();
  for (const button of views.querySelectorAll('button')) {
    button.onclick = () => { view = button.dataset.view!; render(); };
  }
  container.addEventListener('click', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element && event.target.closest('a');
    const blank = event.target === document.getElementById('map-canvas');
    if (!blank && (!anchor || anchor.pathname !== '/map/')) return;
    event.preventDefault();
    if (anchor?.matches('.graph-node.selected[data-topic]')) {
      body.querySelector<HTMLAnchorElement>('.map-hub a')?.click();
      return;
    }
    const href = anchor?.href || '/map/';
    if (new URL(href, location.href).href !== location.href) history.pushState(null, '', href);
    render();
    if (anchor?.matches('.graph-node') || blank) return;
    const focus = filters.querySelector<HTMLElement>('[aria-current]') || body.querySelector<HTMLElement>('.map-hub a');
    focus?.focus({ preventScroll:true });
    window.scrollTo({ top:0, behavior:'instant' });
  });
  window.addEventListener('popstate', render);
  document.addEventListener('i18n:change', render);
  window.addEventListener('pageshow', event => { if (event.persisted) render(); });
}
