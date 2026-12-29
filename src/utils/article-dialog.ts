// One same-URL history entry lets the browser Back gesture dismiss a modal
// without losing the article's original URL, fragment or scroll position.
export function showArticleDialog(dialog: HTMLDialogElement) {
  const opener = document.activeElement;
  dialog.showModal();
  if (!matchMedia('(pointer: coarse), (max-width: 1239px)').matches) return;

  const previous = history.state;
  const marker = performance.now();
  history.pushState({ articleDialog: marker }, '', location.href);
  const events = new AbortController();
  const options = { signal: events.signal };

  window.addEventListener('popstate', () => {
    events.abort();
    if (dialog.open) dialog.close();
  }, options);
  dialog.addEventListener('close', () => {
    events.abort();
    if (history.state?.articleDialog !== marker) return;
    // Traversing a URL with a fragment can blur the native dialog's opener.
    window.addEventListener('popstate', () => {
      setTimeout(() => {
        if (document.activeElement === document.body && opener instanceof HTMLElement) {
          opener.focus({ preventScroll: true });
        }
      }, 0);
    }, { once: true });
    history.back();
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
