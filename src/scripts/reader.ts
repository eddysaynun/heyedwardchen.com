import { showArticleDialog } from '../utils/article-dialog';
import { initReadingHistory } from './reading-history';
import { initPassages } from './passages';

const article = document.querySelector<HTMLElement>('.markdown-body')!;
const reader = document.getElementById('reader')!;
const root = document.documentElement;
const text = (zh: string, en: string) => root.lang === 'en' ? en : zh;
const byId = (id: string) => document.getElementById(id)!;
const citation = 'sup a[href^="#ref-"],sup a[href^="#reference-"]';
const preview = byId('source-preview') as HTMLDialogElement;
const quote = byId('quote-selection');
const excerpt = byId('excerpt') as HTMLDialogElement;
const area = excerpt.querySelector('textarea')!;
const message = excerpt.querySelector('[role=status]')!;

function translate() {
  for (const b of reader.querySelectorAll('.reader-close')) b.setAttribute('aria-label', text('关闭', 'Close'));
  quote.title = text('摘录为 Markdown', 'Save as Markdown');
  quote.setAttribute('aria-label', quote.title);
  byId('excerpt-title').textContent = text('Markdown 摘录', 'Markdown excerpt');
  byId('copy-excerpt').textContent = text('复制摘录', 'Copy excerpt');
}
translate();
document.addEventListener('i18n:change', translate);
for (const dialog of reader.querySelectorAll('dialog')) {
  dialog.querySelector('.reader-close')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  });
}

// Only hide navigation in response to reading gestures, not a fragment jump or scroll restoration.
const reveal = () => root.classList.remove('reading-down');
let gestureUntil = 0;
let last = scrollY;
let distance = 0;
function gesture() { gestureUntil = performance.now() + 800; }
window.addEventListener('wheel', gesture, { passive: true });
window.addEventListener('touchmove', gesture, { passive: true });
window.addEventListener('scroll', () => {
  const delta = scrollY - last;
  last = scrollY;
  if (scrollY < 140 || delta < -3 || scrollY + innerHeight >= root.scrollHeight - 2) {
    reveal();
    distance = 0;
    return;
  }
  if (delta <= 0 || performance.now() > gestureUntil) { distance = 0; return; }
  distance += delta;
  if (distance > 55 && scrollY > 160 && root.dataset.header === 'auto' &&
      !root.classList.contains('reading-down') && !document.querySelector('dialog[open],.tweaks-menu.open') &&
      getSelection()?.isCollapsed) {
    root.classList.add('reading-down');
  }
}, { passive: true });
for (const event of ['hashchange','pageshow','keydown','focusin','pointerdown']) {
  window.addEventListener(event, () => { gestureUntil = distance = 0; reveal(); }, true);
}
window.addEventListener('mousemove', event => { if (event.clientY < 36) reveal(); }, { passive: true });

function sourceOf(link: HTMLAnchorElement) {
  return byId(link.hash.slice(1))?.closest('li');
}
function urls(item: HTMLElement) {
  return [...item.querySelectorAll<HTMLAnchorElement>('a[href]')].filter(a => /^https?:/i.test(a.getAttribute('href')!));
}
let hoverTimer: number;
function dismissHover() {
  clearTimeout(hoverTimer);
  if (preview.classList.contains('reader-hover')) preview.close();
}
function showSource(link: HTMLAnchorElement, hover: boolean) {
  const item = sourceOf(link);
  if (!item || !urls(item).length) return false;
  dismissHover();
  if (preview.open) return true;
  // Handwritten sources have only one backlink, even for repeated citations.
  const back = item.querySelector<HTMLAnchorElement>('a[href^="#cite-"]');
  if (back && link.id) back.setAttribute('href', '#' + link.id);
  byId('source-title').textContent = text('参考资料 ', 'Source ') + link.textContent;
  const links = byId('source-links');
  links.replaceChildren();
  for (const source of urls(item)) {
    const anchor = document.createElement('a');
    anchor.textContent = (source.textContent || source.hostname) + ' ↗';
    anchor.href = source.href;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    const host = document.createElement('small');
    host.textContent = source.hostname;
    links.append(anchor, host);
  }
  const jump = preview.querySelector<HTMLAnchorElement>('.reader-jump')!;
  jump.href = link.hash;
  jump.textContent = text('跳至文末', 'Go to reference');
  preview.classList.toggle('reader-hover', hover);
  preview.removeAttribute('style');
  if (hover) {
    // Nonmodal hover must not take focus from a keyboard reader.
    preview.open = true;
    const r = link.getBoundingClientRect();
    const top = r.bottom + 8;
    preview.style.left = Math.max(8, Math.min(innerWidth - preview.offsetWidth - 8, r.left - 16)) + 'px';
    preview.style.top = Math.max(8, top + preview.offsetHeight < innerHeight ? top : r.top - preview.offsetHeight - 8) + 'px';
  } else {
    showArticleDialog(preview);
  }
  return true;
}
function sourceLink(event: Event) {
  return event.target instanceof Element && event.target.closest<HTMLAnchorElement>(citation);
}
article.addEventListener('click', event => {
  const link = sourceLink(event);
  if (link && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
      showSource(link, false)) event.preventDefault();
});
article.addEventListener('pointerover', event => {
  const link = sourceLink(event);
  if (!link || event.pointerType !== 'mouse' || !matchMedia('(hover:hover) and (min-width: 741px)').matches) return;
  clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(() => showSource(link, true), 220);
});
function leave() {
  clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(dismissHover, 180);
}
article.addEventListener('pointerout', event => { if (sourceLink(event)) leave(); });
preview.addEventListener('pointerenter', () => clearTimeout(hoverTimer));
preview.addEventListener('pointerleave', leave);
window.addEventListener('scroll', dismissHover, { passive: true });
document.addEventListener('keydown', event => { if (event.key === 'Escape') dismissHover(); });
preview.querySelector('.reader-jump')!.addEventListener('click', () => preview.close());

let selected: Range | undefined;
function positionQuote() {
  const selection = getSelection();
  quote.hidden = true;
  if (!selection?.rangeCount || selection.isCollapsed || !selection.toString().trim() ||
      !article.contains(selection.anchorNode) || !article.contains(selection.focusNode) || document.querySelector('dialog[open]')) return;
  const range = selection.getRangeAt(0);
  const parent = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
  if (parent?.closest('pre,button,.reference-item')) return;
  const box = range.getBoundingClientRect();
  if (box.bottom < 0 || box.top > innerHeight) return;
  selected = range.cloneRange();
  quote.style.left = Math.max(4, Math.min(innerWidth - 48, box.right - 24)) + 'px';
  quote.style.top = Math.max(4, Math.min(innerHeight - 48, box.bottom + 50 < innerHeight ? box.bottom + 4 : box.top - 48)) + 'px';
  quote.hidden = false;
}
let selectionTimer: number;
document.addEventListener('selectionchange', () => {
  clearTimeout(selectionTimer);
  selectionTimer = window.setTimeout(positionQuote, 120);
});
window.addEventListener('scroll', () => { quote.hidden = true; }, { passive: true });
quote.addEventListener('mousedown', event => event.preventDefault());
quote.addEventListener('click', () => {
  if (!selected) return;
  const range = selected;
  const selection = document.createElement('div');
  selection.append(range.cloneContents());
  selection.querySelectorAll('sup,button').forEach(el => el.remove());
  // A detached fragment has no layout. Preserve paragraph boundaries explicitly.
  selection.querySelectorAll('p,li,h2,h3,h4,blockquote').forEach(block => block.after('\n\n'));
  selection.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
  const value = (selection.textContent || '').replace(/\n{3,}/g, '\n\n');
  const heading = [...article.querySelectorAll<HTMLElement>('h2[id],h3[id],h4[id]')]
    .filter(h => range.comparePoint(h, 0) === -1).pop();
  const url = new URL(document.querySelector<HTMLLinkElement>('link[rel=canonical]')!.href);
  if (heading) url.hash = heading.id;
  const title = document.querySelector('h1')!.textContent + (heading ? ' · ' + heading.textContent : '');
  const sources = new Map<string, string>();
  for (const link of article.querySelectorAll<HTMLAnchorElement>(citation)) {
    if (!range.intersectsNode(link.closest('p,li,td') || link)) continue;
    const source = sourceOf(link);
    if (source) for (const a of urls(source)) sources.set(a.href, a.textContent || a.hostname);
  }
  const mdLink = (label: string, href: string) => '[' + label.replace(/[[\]]/g, '\\$&') + '](<' + href + '>)';
  area.value = ['> ' + value.trim().replace(/\n/g, '\n> '), '— ' + mdLink(title, url.href),
    [...sources].map(([href, name]) => '- ' + mdLink(name, href)).join('\n')].filter(Boolean).join('\n\n');
  quote.hidden = true;
  message.textContent = '';
  showArticleDialog(excerpt);
});
byId('copy-excerpt').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(area.value);
    message.textContent = text('已复制', 'Copied');
  } catch {
    area.select();
    message.textContent = text('已选中，请手动复制', 'Selected. Copy manually.');
  }
});

initPassages(article, text);
initReadingHistory(article, reader.dataset.revision!, text);
