import { postPath } from '../utils/paths.mjs';
import { library, saved, type Entry } from './library';

const dialog = document.querySelector<HTMLDialogElement>('#commands')!;
const input = dialog.querySelector('input')!;
const list = document.getElementById('command-list')!;
const text = (zh: string, en: string) => document.documentElement.lang === 'en' ? en : zh;
let posts: Entry[] = [];
let mode: 'all' | 'history' | 'excerpts' = 'all';
let excerpt = '';
let active = 0;
let options: HTMLElement[] = [];

function navigate(url: string) {
  const field = document.querySelector<HTMLInputElement>('#search-input');
  if (url === '/blog/#search-input' && field) {
    const focus = () => requestAnimationFrame(() => {
      field.focus({ preventScroll:true });
      field.select();
      field.scrollIntoView({ block:'center' });
    });
    if (history.state?.articleDialog) window.addEventListener('popstate', focus, { once:true });
    else focus();
    dialog.close();
    return;
  }
  if (history.state?.articleDialog) location.replace(url);
  else location.assign(url);
}

function choose(index: number, scroll = true) {
  if (!options.length) return;
  options[active]?.setAttribute('aria-selected', 'false');
  active = (index + options.length) % options.length;
  const item = options[active];
  input.setAttribute('aria-activedescendant', item.id);
  item.setAttribute('aria-selected', 'true');
  if (scroll) item.scrollIntoView({ block: 'nearest' });
}

function option(title: string, action: () => void, hint = '') {
  const item = document.createElement('div');
  item.setAttribute('role', 'option');
  item.setAttribute('aria-selected', 'false');
  const index = options.push(item) - 1;
  item.id = 'command-' + index;
  item.textContent = title;
  if (hint) {
    const meta = document.createElement('small');
    meta.textContent = hint;
    item.append(meta);
  }
  item.onpointermove = event => { if (event.pointerType === 'mouse') choose(index, false); };
  item.onmousedown = event => event.preventDefault();
  item.onclick = action;
  list.append(item);
}

function message(value: string) {
  const line = document.createElement('p');
  line.textContent = value;
  list.append(line);
  return line;
}

function show(next: typeof mode, value = '') {
  mode = next;
  excerpt = value;
  input.value = '';
  input.focus();
  render();
}

function render() {
  list.replaceChildren();
  options = [];
  active = 0;
  input.removeAttribute('aria-activedescendant');
  const query = input.value.trim().toLowerCase();
  const matches = (value: string) => value.toLowerCase().includes(query);
  const historyLabel = text('最近阅读', 'Recent reading');
  const excerptsLabel = text('我的摘录', 'My excerpts');
  const recent = saved('visits').flatMap(path => posts.filter(p => postPath(p.slug) === path));
  const article = (post: Entry, hint = '') => option(post.title, () => navigate(postPath(post.slug)), hint);
  input.placeholder = mode === 'all' ? dialog.getAttribute('aria-label')! : mode === 'history' ? historyLabel : excerptsLabel;
  if (mode === 'all') {
    if (query) {
      posts.filter(p => matches(p.title + ' ' + p.tags.join(' '))).slice(0, 8).forEach(p => article(p));
    } else recent.slice(0, 3).forEach(p => article(p, historyLabel));
    const action = (title: string, run: () => void) => { if (matches(title)) option(title, run, '↵'); };
    action(text('知识地图', 'Knowledge map'), () => navigate('/map/'));
    action(historyLabel, () => show('history'));
    action(excerptsLabel, () => show('excerpts'));
    if (posts.length) action(text('随机读一篇', 'Random article'), () => {
      const choices = posts.filter(p => postPath(p.slug) !== location.pathname);
      navigate(postPath((choices[Math.floor(Math.random() * choices.length)] || posts[0]).slug));
    });
    const dark = document.documentElement.dataset.theme === 'dark';
    action(dark ? text('切换浅色主题', 'Light theme') : text('切换深色主题', 'Dark theme'), () => {
      document.querySelector<HTMLButtonElement>('[data-setting=theme][data-value=' + (dark ? 'light' : 'dark') + ']')?.click();
      dialog.close();
    });
    option(text('全文搜索', 'Full-text search') + (query ? ' · ' + input.value.trim() : ''),
      () => navigate(query ? '/blog/?q=' + encodeURIComponent(input.value.trim()) : '/blog/#search-input'), '/');
  } else {
    if (mode === 'history') recent.filter(p => matches(p.title)).forEach(p => article(p));
    else if (excerpt && !query) {
      const content = message(excerpt);
      option(text('复制 Markdown', 'Copy Markdown'), async () => {
        try { await navigator.clipboard.writeText(excerpt); dialog.close(); }
        catch { getSelection()?.selectAllChildren(content); }
      });
      option(text('删除摘录', 'Delete excerpt'), () => {
        try {
          localStorage.setItem('reading:excerpts', JSON.stringify(saved('excerpts').filter(v => v !== excerpt)));
          show('excerpts');
        } catch { message(text('无法删除', 'Could not delete')); }
      });
    } else {
      if (query) excerpt = '';
      saved('excerpts').filter(matches).forEach(v => option(v.slice(0, 90), () => show('excerpts', v)));
    }
    if (!options.length) message(text('暂无记录', 'No entries'));
    option(text('返回', 'Back'), () => show(excerpt ? 'excerpts' : 'all'), '←');
  }
  list.scrollTop = 0;
  choose(0, false);
}

input.oninput = render;
input.onkeydown = event => {
  if (event.isComposing) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    choose(active + (event.key === 'ArrowDown' ? 1 : -1));
  } else if (event.key === 'Enter') {
    event.preventDefault();
    options[active]?.click();
  }
};

// Keep the bottom sheet above the software keyboard on touch screens.
function fit() {
  const viewport = window.visualViewport;
  if (!viewport || !dialog.open) return;
  dialog.style.bottom = Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px';
  dialog.style.setProperty('--command-height', Math.max(54, viewport.height - 90) + 'px');
}
dialog.addEventListener('close', () => {
  visualViewport?.removeEventListener('resize', fit);
  list.replaceChildren();
  input.value = excerpt = '';
});
window.addEventListener('pagehide', () => { if (dialog.open) dialog.close(); });

export function start() {
  if (!dialog.open) return;
  fit();
  visualViewport?.addEventListener('resize', fit);
  mode = 'all';
  excerpt = '';
  render();
  library().then(entries => {
    posts = entries;
    if (dialog.open) render();
  }).catch(() => { /* Full-text search and local commands remain available. */ });
}
