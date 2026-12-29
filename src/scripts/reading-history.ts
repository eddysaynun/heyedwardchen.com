import { remember } from './library';
import { trackPosition } from './reading-position';

export type Section = { id: string; title: string; lines: string[] };
type Snapshot = { revision: string; sections: Section[] };

function snapshot(article: HTMLElement, revision: string): Snapshot {
  const sections: Section[] = [{ id: '', title: document.querySelector('h1')!.textContent!, lines: [] }];
  for (const node of article.children) {
    if (node.matches('h2,h3,h4')) {
      sections.push({ id: node.id, title: node.textContent!, lines: [] });
    } else {
      if (node.matches('button')) continue;
      if (node.matches('.code-block')) {
        const code = node.querySelector('pre')?.textContent?.trim();
        if (code) sections.at(-1)!.lines.push(code);
        continue;
      }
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

export function initReadingHistory(article: HTMLElement, revision: string, text: (zh: string, en: string) => string) {
  remember('visits', location.pathname);
  const notice = document.getElementById('reading-notice')!;
  const resume = document.getElementById('resume-reading')!;
  const updates = document.getElementById('show-changes')!;
  const dialog = document.querySelector<HTMLDialogElement>('#article-changes')!;
  const accept = document.getElementById('accept-changes')!;
  const prefix = 'reading:snapshot:';
  const key = prefix + location.pathname;
  let progress = trackPosition(article, () => {
    progress = 0;
    refresh();
  });
  let changes = 0;
  let current: Snapshot;
  let dismissed = false;

  function refresh() {
    resume.hidden = !progress || !!location.hash;
    resume.textContent = text('继续阅读', 'Resume') + ' · ' + Math.round(progress * 100) + '%';
    updates.hidden = !changes;
    updates.textContent = text(changes + ' 处更新', changes + ' changes');
    notice.hidden = dismissed || location.hash.startsWith('#find=') || (resume.hidden && updates.hidden);
    document.getElementById('changes-title')!.textContent = text('上次阅读以来的更新', 'Changes since your last visit');
    accept.textContent = text('标为已读', 'Mark as read');
  }
  refresh();
  document.addEventListener('i18n:change', refresh);
  window.addEventListener('hashchange', refresh);
  notice.querySelector('button.reader-close')!.addEventListener('click', () => {
    dismissed = true;
    refresh();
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
  async function checkRevision() {
    try {
      const previous: Snapshot | null = JSON.parse(localStorage.getItem(key) || 'null');
      if (previous?.revision === revision) return;
      current = snapshot(article, revision);
      if (previous) {
        const { prepareChanges } = await import('./reading-changes');
        changes = prepareChanges(previous.sections, current.sections, text);
      }
      if (!changes) save();
      refresh();
    } catch { /* No local comparison is available. */ }
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(checkRevision, { timeout: 1500 });
  else setTimeout(checkRevision, 500);

  accept.addEventListener('click', () => {
    save();
    changes = 0;
    refresh();
    dialog.close();
  });
}
