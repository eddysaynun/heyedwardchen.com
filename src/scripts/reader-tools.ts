import { remember } from './library';
import { showArticleDialog } from '../utils/article-dialog';

const article = document.querySelector<HTMLElement>('.markdown-body')!;
const text = (zh: string, en: string) => document.documentElement.lang === 'en' ? en : zh;
const byId = (id: string) => document.getElementById(id)!;
const citation = 'sup a[href^="#ref-"],sup a[href^="#reference-"]';
const preview = byId('source-preview') as HTMLDialogElement;
const excerpt = byId('excerpt') as HTMLDialogElement;
const area = excerpt.querySelector('textarea')!;
const message = excerpt.querySelector('[role=status]')!;

function sourceOf(link: HTMLAnchorElement) {
  return byId(link.hash.slice(1))?.closest('li');
}
function urls(item: HTMLElement) {
  return [...item.querySelectorAll<HTMLAnchorElement>('a[href]')].filter(a => /^https?:/i.test(a.getAttribute('href')!));
}
export function showSource(link: HTMLAnchorElement, hover: boolean) {
  const item = sourceOf(link);
  if (!item || !urls(item).length) return false;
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

preview.querySelector('.reader-jump')!.addEventListener('click', () => preview.close());

export function showExcerpt(range: Range) {
  byId('excerpt-title').textContent = text('Markdown 摘录', 'Markdown excerpt');
  byId('save-excerpt').textContent = text('保存到本机', 'Save locally');
  byId('copy-excerpt').textContent = text('复制摘录', 'Copy excerpt');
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
  message.textContent = '';
  showArticleDialog(excerpt);
}
byId('copy-excerpt').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(area.value);
    message.textContent = text('已复制', 'Copied');
  } catch {
    area.select();
    message.textContent = text('已选中，请手动复制', 'Selected. Copy manually.');
  }
});

byId('save-excerpt').addEventListener('click', () => {
  if (!area.value.trim()) return;
  message.textContent = remember('excerpts', area.value)
    ? text('已保存', 'Saved') : text('无法保存', 'Could not save');
});
