import { showArticleDialog } from '../utils/article-dialog';
import type { Section } from './reading-history';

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

export function prepareChanges(before: Section[], after: Section[], text: (zh: string, en: string) => string) {
  const changes = compare(before, after);
  const dialog = document.querySelector<HTMLDialogElement>('#article-changes')!;
  const updates = document.getElementById('show-changes')!;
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
  return changes.length;
}
