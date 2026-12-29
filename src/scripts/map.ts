import { library, saved, type Entry } from './library';
import { postPath } from '../utils/paths.mjs';
import { t } from '../utils/i18n';

const container = document.getElementById('connections')!;
const views = document.getElementById('map-views')!;
const text = (zh: string, en: string) => document.documentElement.lang === 'en' ? en : zh;
const label = (key: string) => t(key, document.documentElement.lang === 'en' ? 'en' : 'zh-CN');
const groupUrl = (field: string, key: string) => '/map/?' + new URLSearchParams({ [field]: key });
let view = matchMedia('(max-width:760px)').matches ? 'list' : 'tree';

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

function render(posts: Entry[]) {
  const params = new URLSearchParams(location.search);
  const current = posts.find(p => p.slug === params.get('article'));
  const topics = [...new Set(posts.map(p => p.topic))];
  const topic = topics.find(key => key === params.get('topic')) || topics[0];
  const series = posts.find(p => p.series === params.get('series'))?.series;
  const tag = posts.flatMap(p => p.tags).find(tag => tag === params.get('tag'));
  const visited = new Set(saved('visits'));
  const menu = element('nav', 'tags');
  function chip(field: string, key: string, title: string, active: boolean) {
    const a = link(groupUrl(field, key), active ? 'tag on' : 'tag', title);
    if (active) a.setAttribute('aria-current', 'page');
    menu.append(a);
  }
  for (const key of topics) chip('topic', key, label(key), !series && !current && !tag && topic === key);
  for (const name of new Set(posts.map(p => p.series))) {
    if (name) chip('series', name, name, !current && name === series);
  }
  const body = element('div', 'map-body ' + view);
  const hub = element('div', 'map-hub');
  const list = element('ol', '');
  if (current) {
    hub.append(link(postPath(current.slug), '', current.title + ' ↗'));
    const tags = element('div', 'tags');
    for (const name of current.tags) tags.append(link(groupUrl('tag', name), 'tag', name));
    hub.append(tags);
  } else hub.textContent = series || tag || label(topic);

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
      if (!score && current.topic === post.topic) { reasons.push(label(post.topic)); score++; }
    } else if (series ? post.series === series : tag ? post.tags.includes(tag) : post.topic === topic) {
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
    body.classList.remove('tree');
    list.append(element('li', '', text('暂无关联文章', 'No related articles yet')));
  }
  body.append(hub, list);
  container.replaceChildren(menu, body);
  for (const button of views.querySelectorAll('button')) button.setAttribute('aria-pressed', String(view === button.dataset.view));
  views.hidden = false;
}

library().then(posts => {
  if (!posts.length) return;
  render(posts);
  for (const button of views.querySelectorAll('button')) {
    button.onclick = () => { view = button.dataset.view!; render(posts); };
  }
  // Stay in the chosen view while moving between topics and individual posts.
  container.addEventListener('click', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element && event.target.closest('a');
    if (!link || link.pathname !== '/map/') return;
    event.preventDefault();
    if (link.href !== location.href) history.pushState(null, '', link.href);
    render(posts);
    const focus = container.querySelector<HTMLElement>('[aria-current],.map-hub a') || container.querySelector<HTMLElement>('.map-hub')!;
    if (!focus.matches('a')) focus.tabIndex = -1;
    focus.focus({ preventScroll:true });
    window.scrollTo({ top:0, behavior:'instant' });
  });
  window.addEventListener('popstate', () => render(posts));
  document.addEventListener('i18n:change', () => render(posts));
  window.addEventListener('pageshow', event => { if (event.persisted) render(posts); });
}).catch(() => { /* The static topics link remains usable offline. */ });
