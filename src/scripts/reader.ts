import { initReadingHistory } from './reading-history';

const article = document.querySelector<HTMLElement>('.markdown-body')!;
const reader = document.getElementById('reader')!;
const root = document.documentElement;
const text = (zh: string, en: string) => root.lang === 'en' ? en : zh;
const byId = (id: string) => document.getElementById(id)!;
const citation = 'sup a[href^="#ref-"],sup a[href^="#reference-"]';
const preview = byId('source-preview') as HTMLDialogElement;
const quote = byId('quote-selection');
const tools = () => import('./reader-tools');

function translate() {
  for (const b of reader.querySelectorAll('.reader-close')) b.setAttribute('aria-label', text('关闭', 'Close'));
  quote.title = text('摘录为 Markdown', 'Save as Markdown');
  quote.setAttribute('aria-label', quote.title);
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

let hoverTimer: number;
let pendingSource = 0;
function dismissHover() {
  clearTimeout(hoverTimer);
  pendingSource++;
  if (preview.classList.contains('reader-hover')) preview.close();
}
async function openSource(link: HTMLAnchorElement, hover: boolean) {
  dismissHover();
  const request = pendingSource;
  const module = await tools().catch(() => null);
  if ((hover && request !== pendingSource) || document.querySelector('dialog:modal')) return;
  if (!module?.showSource(link, hover) && !hover) location.hash = link.hash;
}
function sourceLink(event: Event) {
  return event.target instanceof Element && event.target.closest<HTMLAnchorElement>(citation);
}
article.addEventListener('click', event => {
  const link = sourceLink(event);
  if (link && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    void openSource(link, false);
  }
});
article.addEventListener('pointerover', event => {
  const link = sourceLink(event);
  if (!link || event.pointerType !== 'mouse' || !matchMedia('(hover:hover) and (min-width: 741px)').matches) return;
  clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(() => openSource(link, true), 220);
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
  void tools().catch(() => {});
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
quote.addEventListener('click', async () => {
  if (!selected) return;
  const range = selected;
  const module = await tools().catch(() => null);
  if (!module || document.querySelector('dialog:modal')) return;
  quote.hidden = true;
  module.showExcerpt(range);
});

async function loadPassages() {
  if (!location.hash.startsWith('#find=')) return;
  window.removeEventListener('hashchange', loadPassages);
  try {
    const { initPassages } = await import('./passages');
    initPassages(article, text);
  } catch {
    window.addEventListener('hashchange', loadPassages);
  }
}
window.addEventListener('hashchange', loadPassages);
void loadPassages();
initReadingHistory(article, reader.dataset.revision!, text);
