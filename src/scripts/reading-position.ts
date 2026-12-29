// Keep the old heading and page ratio as fallbacks for earlier visits.
type Position = {
  id: string; offset: number; progress: number;
  expanded?: boolean;
  block?: number; key?: string; previous?: string; next?: string; fraction?: number;
};

export function trackPosition(article: HTMLElement, dismiss: () => void) {
  const storage = 'reading:position:' + location.pathname;
  const header = document.querySelector<HTMLElement>('header.site')!;
  const blocks = [...article.children].filter(node => !node.matches('button,script,style'));
  const headings = blocks.filter(node => node.matches('h2[id],h3[id],h4[id]'));
  const keys = new Map<Element, string>();
  function key(i: number) {
    const node = blocks[i];
    if (!node) return '';
    if (!keys.has(node)) {
      const content = node.matches('.code-block') ? node.querySelector('pre') : node;
      const value = content?.textContent?.trim() || node.querySelector('img')?.alt || '';
      keys.set(node, node.tagName + ':' + value.slice(0, 64) + value.slice(64).slice(-24));
    }
    return keys.get(node)!;
  }

  let saved: Position | undefined;
  try {
    const value = JSON.parse(localStorage.getItem(storage) || 'null');
    if (value?.progress > 0 && value.progress < 1) saved = value;
  } catch { /* Local storage is optional. */ }

  function bounds() {
    const { top, height } = article.getBoundingClientRect();
    const line = header.offsetHeight + 16;
    return { top, line, distance: Math.max(0, height - innerHeight + line) };
  }

  function locate(p: Position) {
    if (p.block === undefined || !p.key) return;
    if (key(p.block) === p.key && (!p.previous || key(p.block - 1) === p.previous) &&
        (!p.next || key(p.block + 1) === p.next)) return blocks[p.block];
    // An edit can move the paragraph, change its text, or remove it.
    let best = -1;
    let score = 0;
    for (let i = 0; i < blocks.length; i++) {
      const weight = (key(i) === p.key ? 4 : 0) +
        (p.previous && key(i - 1) === p.previous ? 1 : 0) +
        (p.next && key(i + 1) === p.next ? 1 : 0);
      const rank = weight - Math.abs(i - p.block) / blocks.length;
      if (rank > score) { best = i; score = rank; }
    }
    return blocks[best];
  }

  function restore(p: Position) {
    const { top, line, distance } = bounds();
    const block = locate(p);
    if (p.expanded && block?.matches('.foldable')) {
      block.querySelector<HTMLButtonElement>('.code-fold[aria-expanded=false]')?.click();
    }
    const rect = block?.getBoundingClientRect();
    const heading = headings.find(h => h.id === p.id);
    const target = rect && p.fraction !== undefined ? rect.top + rect.height * p.fraction
      : heading ? heading.getBoundingClientRect().top + p.offset : top + p.progress * distance;
    window.scrollBy({ top: target - line, behavior: 'instant' });
  }

  let current: Position | undefined;
  function remember() {
    const { top, line, distance } = bounds();
    const progress = (line - top) / distance;
    try {
      if (!distance || progress >= .985) {
        current = undefined;
        localStorage.removeItem(storage);
      } else if (line - top > 160 && blocks.length) {
        // Binary search avoids measuring every paragraph on a long page.
        let lo = 0, hi = blocks.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (blocks[mid].getBoundingClientRect().bottom <= line) lo = mid + 1;
          else hi = mid;
        }
        const rect = blocks[lo].getBoundingClientRect();
        const heading = headings.findLast(h => h.getBoundingClientRect().top <= line);
        current = {
          progress, id: heading?.id || '', offset: line - (heading || article).getBoundingClientRect().top,
          expanded: blocks[lo].matches('.foldable.expanded') || undefined,
          block: lo, key: key(lo), previous: key(lo - 1), next: key(lo + 1),
          fraction: (line - rect.top) / Math.max(1, rect.height),
        };
        localStorage.setItem(storage, JSON.stringify(current));
      } else {
        current = undefined;
        return;
      }
      if (saved) { saved = undefined; dismiss(); }
    } catch { /* Keep reading when persistence is blocked. */ }
  }

  let timer: number | undefined;
  let jumping = false;
  function fragment() {
    clearTimeout(timer);
    timer = undefined;
    current = undefined;
    jumping = /^#(?:ref-|reference-|code-\d+|find=)/.test(location.hash);
  }
  fragment();
  window.addEventListener('hashchange', fragment);
  // A search jump is temporary. Resume saving on the next reading gesture.
  const reading = () => { if (!document.querySelector('dialog:modal')) jumping = false; };
  for (const event of ['wheel', 'touchmove']) window.addEventListener(event, reading, { passive: true });
  window.addEventListener('keydown', e => {
    if (['PageDown','PageUp','ArrowDown','ArrowUp','Home','End',' '].includes(e.key)) reading();
  });
  window.addEventListener('scroll', () => {
    if (jumping) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => { timer = undefined; remember(); }, 450);
  }, { passive: true });
  function flush() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    remember();
  }
  window.addEventListener('pagehide', flush);
  window.addEventListener('scrollend', flush);
  document.getElementById('resume-reading')!.addEventListener('click', () => {
    if (!saved) return;
    current = saved;
    saved = undefined;
    dismiss();
    restore(current);
  });

  // Keep the same block when rotation or a typography setting reflows it.
  let width = 0;
  new ResizeObserver(([entry]) => {
    if (width && width !== entry.contentRect.width && current) restore(current);
    width = entry.contentRect.width;
  }).observe(article);
  new MutationObserver(() => { if (current) restore(current); }).observe(document.documentElement, {
    attributeFilter: ['data-typeface', 'data-density'],
  });
  return saved?.progress || 0;
}
