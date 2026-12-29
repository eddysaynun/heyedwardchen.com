// One same-URL history entry lets the browser Back gesture dismiss a modal
// without losing the article's original URL, fragment or scroll position.
export function showArticleDialog(dialog: HTMLDialogElement) {
  const opener = document.activeElement;
  const url = location.href;
  const { scrollX: left, scrollY: top } = window;
  dialog.showModal();
  if (!matchMedia('(pointer: coarse), (max-width: 1239px)').matches) return;

  const previous = history.state;
  const marker = performance.now();
  history.pushState({ articleDialog: marker }, '', url);
  const events = new AbortController();
  const options = { signal: events.signal };

  function onReturn() {
    events.abort();
    if (dialog.open) dialog.close();
    // Browsers can reapply the old fragment and blur the opener after popstate.
    requestAnimationFrame(() => {
      if (location.href !== url || dialog.open) return;
      if (window.scrollY !== top || window.scrollX !== left) {
        window.scrollTo({ left, top, behavior: 'instant' });
      }
      if (document.activeElement === document.body && opener instanceof HTMLElement) {
        opener.focus({ preventScroll: true });
      }
    });
  }
  window.addEventListener('popstate', onReturn, options);
  dialog.addEventListener('close', () => {
    if (history.state?.articleDialog === marker) history.back();
    else events.abort();
  }, options);

  // Replace the temporary entry with the destination. Back then goes directly
  // to the previous section. Leave modified clicks to the browser.
  dialog.addEventListener('click', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || history.state?.articleDialog !== marker) return;
    event.preventDefault();
    events.abort();
    history.replaceState(previous, '', location.href);
    dialog.close();
    location.replace(link.href);
  }, { ...options, capture: true });
}
