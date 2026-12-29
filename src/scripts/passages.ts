// Match rendered text, including text split across inline emphasis and syntax tokens.
// Keep the DOM intact so code copying and citation anchors continue to work.
export function initPassages(article: HTMLElement, text: (zh: string, en: string) => string) {
  const bar = document.getElementById('find-passage')!;
  const prev = bar.querySelector<HTMLButtonElement>('#previous-hit')!;
  const next = bar.querySelector<HTMLButtonElement>('#next-hit')!;
  const status = bar.querySelector('span')!;
  let hits: HTMLElement[] = [];
  let index = 0;
  let term = '';
  function reset() {
    hits[index]?.classList.remove('passage-hit');
    if ('highlights' in CSS) CSS.highlights.delete('article-hit');
    bar.hidden = true;
  }
  function highlight(block: HTMLElement) {
    if (!('highlights' in CSS)) return;
    const nodes = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const ranges = [];
    while (nodes.nextNode()) {
      const node = nodes.currentNode;
      const value = (node.textContent || '').toLowerCase();
      const pos = value.indexOf(term);
      if (pos === -1 || pos + term.length > node.textContent!.length) continue;
      const r = new Range();
      r.setStart(node, pos);
      r.setEnd(node, pos + term.length);
      ranges.push(r);
    }
    CSS.highlights.set('article-hit', new Highlight(...ranges));
  }
  function show(i: number) {
    reset();
    const block = hits[i];
    if (!block) return;
    index = i;
    block.classList.add('passage-hit');
    highlight(block);
    bar.hidden = false;
    const content = block.textContent!;
    const start = content.toLowerCase().indexOf(term);
    status.textContent = content.slice(start, start + term.length) + ' · ' + (i + 1) + ' / ' + hits.length;
    prev.disabled = i === 0;
    next.disabled = i === hits.length - 1;
    block.scrollIntoView({block: block.offsetHeight > innerHeight * .6 ? 'start' : 'center', behavior: 'instant'});
  }
  function locate() {
    reset();
    if (!location.hash.startsWith('#find=')) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const query = params.get('find')!.trim().toLowerCase();
    if (!query) return;
    if (term !== query) {
      term = query;
      const blocks = article.querySelectorAll<HTMLElement>('p,h1,h2,h3,h4,h5,h6,li,td,th,pre,dt,dd,figcaption');
      hits = [...blocks].filter(el => el.textContent?.toLowerCase().includes(term) &&
        !el.querySelector('p,li,pre,td,th'));
      if (!hits.length) {
        const hero = document.querySelectorAll<HTMLElement>('.article-content .hero :is(h1,.lede)');
        hits = [...hero].filter(el => el.textContent?.toLowerCase().includes(term));
      }
    }
    const hit = Number(params.get('hit'));
    show(Number.isInteger(hit) && hit > 0 && hit <= hits.length ? hit - 1 : 0);
  }
  // Keep a single history entry while stepping through results. Shared URLs
  // can then restore this exact passage without changing the Back gesture.
  function navigate(hit: number) {
    const hash = hit ? '#find=' + encodeURIComponent(term) + (hit > 1 ? '&hit=' + hit : '') : '';
    history.replaceState(history.state, '', location.pathname + location.search + hash);
    window.dispatchEvent(new Event('hashchange'));
  }
  function translate() {
    prev.setAttribute('aria-label', text('上一处', 'Previous passage'));
    next.setAttribute('aria-label', text('下一处', 'Next passage'));
  }
  translate();
  document.addEventListener('i18n:change', translate);
  prev.addEventListener('click', () => navigate(index));
  next.addEventListener('click', () => navigate(index + 2));
  bar.querySelector('button.reader-close')!.addEventListener('click', () => navigate(0));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !bar.hidden && !document.querySelector('dialog[open]')) navigate(0);
  });
  window.addEventListener('hashchange', locate);
  locate();
}
