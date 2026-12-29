import { showArticleDialog } from '../utils/article-dialog';

type Section = { id: string; title: string; lines: string[] };
type Snapshot = { revision: string; sections: Section[] };
type Position = { id: string; offset: number; progress: number };

function snapshot(article: HTMLElement, revision: string): Snapshot {
  const sections: Section[] = [{ id: '', title: document.querySelector('h1')!.textContent!, lines: [] }];
  for (const node of article.children) {
    if (node.matches('h2,h3,h4')) {
      sections.push({ id: node.id, title: node.textContent!, lines: [] });
    } else {
      if (node.matches('button')) continue;
      // Ignore injected controls and include link destinations and figures.
      const block = node.querySelector('button') ? node.cloneNode(true) as Element : node;
      block.querySelectorAll('button').forEach(button => button.remove());
      const media = [...block.querySelectorAll('img')].map(img => img.alt + ' ' + img.getAttribute('src'));
      const links = [...block.querySelectorAll('a[href^="http"]')].map(a => a.getAttribute('href'));
      const content = [block.textContent!.trim(), ...media, ...links].filter(Boolean).join('\n');
      if (content) sections.at(-1)!.lines.push(content);
    }
  }
  return { revision, sections };
}

// Compare blocks within a section. Reordering unchanged paragraphs is still a change.
function compare(before: Section[], after: Section[]) {
  const old = new Map(before.map(s => [s.id, s]));
  const changes = [];
  for (const section of after) {
    const previous = old.get(section.id);
    old.delete(section.id);
    const left = previous?.lines ?? [];
    const right = section.lines;
    let start = 0;
    while (start < left.length && left[start] === right[start]) start++;
    if (previous && start === left.length && start === right.length && previous.title === section.title) continue;
    let end = 0;
    while (end < Math.min(left.length, right.length) - start && left.at(-1 - end) === right.at(-1 - end)) end++;
    changes.push({ section, kind: previous ? 'modified' : 'added',
      from: left.slice(start, left.length - end), to: right.slice(start, right.length - end) });
  }
  for (const section of old.values()) changes.push({ section, kind: 'removed', from: section.lines, to: [] });
  return changes;
}

export function initReadingHistory(article: HTMLElement, revision: string, text: (zh: string, en: string) => string) {
  const notice = document.getElementById('reading-notice')!;
  const resume = document.getElementById('resume-reading')!;
  const updates = document.getElementById('show-changes')!;
  const dialog = document.querySelector<HTMLDialogElement>('#article-changes')!;
  const accept = document.getElementById('accept-changes')!;
  const header = document.querySelector<HTMLElement>('header.site')!;
  const positionKey = 'reading:position:' + location.pathname;
  const prefix = 'reading:snapshot:';
  const key = prefix + location.pathname;
  const headings = [...article.querySelectorAll<HTMLElement>('h2[id],h3[id],h4[id]')];
  let position: Position | null = null;
  let changes: ReturnType<typeof compare> = [];
  let current: Snapshot;
  let dismissed = false;

  function refresh() {
    resume.hidden = !position || !!location.hash;
    resume.textContent = text('继续阅读', 'Resume') + ' · ' + Math.round((position?.progress || 0) * 100) + '%';
    updates.hidden = !changes.length;
    updates.textContent = text(changes.length + ' 处更新', changes.length + ' changes');
    notice.hidden = dismissed || location.hash.startsWith('#find=') || (resume.hidden && updates.hidden);
    document.getElementById('changes-title')!.textContent = text('上次阅读以来的更新', 'Changes since your last visit');
    accept.textContent = text('标为已读', 'Mark as read');
  }
  try {
    position = JSON.parse(localStorage.getItem(positionKey) || 'null');
    if (!position || !(position.progress > 0 && position.progress < 1)) position = null;
  } catch { /* Storage is optional. */ }
  refresh();
  document.addEventListener('i18n:change', refresh);
  window.addEventListener('hashchange', refresh);
  notice.querySelector('button.reader-close')!.addEventListener('click', () => {
    dismissed = true;
    refresh();
  });

  function bounds() {
    const box = article.getBoundingClientRect();
    return { top: box.top, distance: Math.max(0, box.height - innerHeight + header.offsetHeight + 16),
      line: header.offsetHeight + 16 };
  }
  function remember() {
    const { top, distance, line } = bounds();
    const progress = (line - top) / distance;
    // Jumping to the bibliography or stepping through search results doesn't
    // mean the reader finished the article.
    if (/^#(?:ref-|reference-|find=)/.test(location.hash)) return;
    try {
      if (!distance || progress >= .985) {
        localStorage.removeItem(positionKey);
      } else if (line - top > 160) {
        const heading = headings.findLast(h => h.getBoundingClientRect().top <= line);
        const offset = line - (heading || article).getBoundingClientRect().top;
        localStorage.setItem(positionKey, JSON.stringify({ progress, id: heading?.id || '', offset }));
      } else return;
      if (position) {
        position = null;
        refresh();
      }
    } catch { /* Private browsing or full storage. */ }
  }
  let timer: number | undefined;
  window.addEventListener('scroll', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => { timer = undefined; remember(); }, 450);
  }, { passive: true });
  window.addEventListener('pagehide', () => { if (timer !== undefined) remember(); });
  resume.addEventListener('click', () => {
    if (!position) return;
    const { top, distance, line } = bounds();
    const heading = headings.find(h => h.id === position!.id);
    const delta = heading ? heading.getBoundingClientRect().top + position.offset - line
      : top + position.progress * distance - line;
    position = null;
    refresh();
    window.scrollBy({ top: delta, behavior: 'instant' });
  });

  function save() {
    try {
      const payload = JSON.stringify(current);
      if (payload.length > 120000) return;
      // Limit local storage to the last twelve article snapshots.
      const recent: string[] = JSON.parse(localStorage.getItem('reading:recent') || '[]');
      const list = [key, ...recent.filter(k => typeof k === 'string' && k.startsWith(prefix) && k !== key)];
      for (const expired of list.slice(12)) localStorage.removeItem(expired);
      localStorage.setItem(key, payload);
      localStorage.setItem('reading:recent', JSON.stringify(list.slice(0, 12)));
    } catch { /* Reading never depends on storage availability. */ }
  }
  function checkRevision() {
    try {
      const previous: Snapshot | null = JSON.parse(localStorage.getItem(key) || 'null');
      if (previous?.revision === revision) return;
      current = snapshot(article, revision);
      if (previous) changes = compare(previous.sections, current.sections);
      if (!changes.length) save();
      refresh();
    } catch { /* No local comparison is available. */ }
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(checkRevision, { timeout: 1500 });
  else setTimeout(checkRevision, 500);

  updates.addEventListener('click', () => {
    const list = document.getElementById('changes-list')!;
    list.replaceChildren();
    for (const { section, kind, from, to } of changes) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      const label = kind === 'removed' ? text('删除', 'Removed') : kind === 'added' ? text('新增', 'Added') : text('修改', 'Edited');
      summary.textContent = label + ' · ' + section.title;
      details.append(summary);
      for (const [items, added] of [[from, false], [to, true]] as const) {
        if (!items.length) continue;
        const p = document.createElement('p');
        const small = document.createElement('small');
        small.textContent = added ? text('现在', 'Now') : text('之前', 'Before');
        p.classList.toggle('added', added);
        p.append(small, items.join('\n\n'));
        details.append(p);
      }
      if (kind !== 'removed' && section.id) {
        const link = document.createElement('a');
        link.href = '#' + encodeURIComponent(section.id);
        link.className = 'reader-jump';
        link.textContent = text('阅读此节', 'Read section');
        link.addEventListener('click', () => dialog.close());
        details.append(link);
      }
      details.open = !list.childElementCount;
      list.append(details);
    }
    showArticleDialog(dialog);
  });
  accept.addEventListener('click', () => {
    save();
    changes = [];
    refresh();
    dialog.close();
  });
}
