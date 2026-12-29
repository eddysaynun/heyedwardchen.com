"""Exercise the temporary build from test-blog.mjs without a blog checkout."""
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


dist = Path(sys.argv[1])
article = '/blog/' + sys.argv[2] + '/'
with ThreadingHTTPServer(('127.0.0.1', 0), partial(StaticFiles, directory=dist)) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    browser = pw.chromium.launch(channel=os.getenv('BLOG_BROWSER', 'chrome') or None)
    page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True,
                            is_mobile=True, device_scale_factor=2, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)
    page.context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base + '/') else r.abort())

    # Delay the client module and then the index separately.
    modules, index = [], []
    page.route('**/*.js', lambda r: modules.append(r))
    compact = '**/_astro/search-*.json'
    page.route(compact, lambda r: index.append(r))
    page.goto(base + '/blog/?sort=updated', wait_until='commit')
    field = page.locator('#search-input')
    page.wait_for_selector('#posts-list')
    assert not index
    field.fill('PUBLIC_SERIES_ONE')
    page.wait_for_selector('#search-results[aria-busy] .result-link')
    for selector in ['#posts-list', '#archive-count', '.sort-control', '.timeline-side']:
        assert not page.locator(selector).is_visible(), selector
    for width, height in [(320, 310), (390, 360)]:
        page.set_viewport_size({'width': width, 'height': height})
        page.wait_for_selector('.compact-search')
        box = page.locator('.result-title').first.bounding_box()
        assert 0 < box['y'] < box['y'] + box['height'] <= height
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_selector('.compact-search', state='detached')
    assert field.evaluate("e => new FormData(e.form).get('sort')") == 'updated'
    page.unroute('**/*.js')
    for route in modules:
        route.continue_()
    page.wait_for_load_state('domcontentloaded')
    results = page.locator('#search-results')
    page.wait_for_selector('#search-results[aria-busy] .result-link')
    assert field.input_value() == 'PUBLIC_SERIES_ONE'
    assert parse_qs(urlsplit(page.url).query) == {'sort': ['updated'], 'q': ['PUBLIC_SERIES_ONE']}
    assert page.locator('footer.site').bounding_box()['y'] >= 843
    field.dispatch_event('compositionstart')
    field.fill('zhong')
    assert 'zhong' not in page.url
    field.dispatch_event('compositionend')
    assert 'q=zhong' in page.url
    field.fill('body-only-needle')
    assert not results.locator('.result-link').count()
    assert len(index) == 1
    index[0].continue_()
    page.wait_for_selector('#search-results:not([aria-busy]) .result-link')
    assert results.locator('.result-link').get_attribute('href') == article
    page.unroute(compact)
    assert page.evaluate("performance.getEntriesByName('blog:search-first').length > 0")
    assert page.evaluate("performance.getEntriesByName('blog:search-full').length === 1")
    page.set_viewport_size({'width': 390, 'height': 360})
    page.locator('#clear-search').tap()
    assert field.input_value() == ''
    assert page.locator('#posts-list').is_visible() and page.locator('.sort-control').is_visible()
    page.locator('#toggle-tags').tap()
    assert page.locator('#toggle-tags').get_attribute('aria-expanded') == 'true'
    page.set_viewport_size({'width': 390, 'height': 844})

    # A bookmarked query preloads exactly once and can fall back after a release.
    fallbacks = []
    page.route(compact, lambda r: (fallbacks.append(r.request.url), r.fulfill(status=404)))
    page.goto(base + '/blog/?q=body-only-needle')
    page.wait_for_selector('#search-results:not([aria-busy]) .result-link')
    assert len(fallbacks) == 1
    assert not page.locator('#posts-list').is_visible()
    page.locator('#clear-search').tap()
    assert page.locator('#posts-list').is_visible() and page.locator('#archive-count').is_visible()
    page.unroute(compact)

    page.goto(base + article)
    page.evaluate('document.fonts.ready.then(() => true)')
    for width in [320, 390]:
        page.set_viewport_size({'width': width, 'height': 844})
        for selector in ['.article-pager a', '.series-nav a']:
            assert page.locator(selector).evaluate_all("""links => links.length && links.every(link => {
                const box = link.getBoundingClientRect();
                return box.height >= 44 && box.width >= 44 && box.left >= 0 && box.right <= innerWidth;
            })"""), (width, selector)
    page.evaluate("""() => Object.defineProperty(navigator, 'clipboard', {
      value: {writeText: async text => {window.copied = text}}
    })""")
    pre = page.locator('.code-block pre').first
    copy = page.locator('.copy-code-btn').first
    pre.evaluate("e=>e.scrollIntoView({block:'center'})")
    assert copy.evaluate("e=>getComputedStyle(e).opacity==='0' && getComputedStyle(e).pointerEvents==='none'")
    pre.tap()
    assert copy.evaluate("e=>getComputedStyle(e).opacity==='1'")
    before = copy.bounding_box()
    assert pre.evaluate('e=>{e.scrollLeft=e.scrollWidth;return e.scrollLeft>0}')
    assert copy.bounding_box() == before
    assert before['y'] + before['height'] <= pre.locator('code').bounding_box()['y']
    copy.tap()
    assert page.evaluate('window.copied') == pre.locator('code').text_content()
    pre.tap()
    assert copy.evaluate("e=>getComputedStyle(e).opacity==='0'")
    pre.focus()
    page.keyboard.press('Tab')
    assert copy.evaluate("e=>e===document.activeElement && getComputedStyle(e).opacity==='1'")
    page.keyboard.press('Escape')

    page.evaluate("() => { navigator.clipboard.writeText = async () => { throw Error('denied') } }")
    pre.tap()
    copy.tap()
    page.wait_for_selector('.code-copy-toast.show:text("手动复制")')
    selected = page.evaluate('getSelection().getRangeAt(0).cloneContents().textContent')
    original = pre.locator('code').text_content()
    assert selected == original, (repr(selected), repr(original))
    page.evaluate('getSelection().removeAllRanges()')

    photo = page.locator('.markdown-body img[data-full-webp]')
    photo.scroll_into_view_if_needed()
    photo.evaluate('e=>e.decode()')
    assert photo.evaluate('e=>e.currentSrc.endsWith(e.dataset.fullWebp)')
    photo.tap()
    assert page.locator('.lightbox-image').evaluate('e=>e.src') == photo.evaluate('e=>e.currentSrc')
    page.go_back()
    page.wait_for_selector('.article-lightbox[open]', state='detached')
    assert page.url == base + article
    refs = page.locator('.citation a').evaluate_all("links=>links.map(e=>e.getBoundingClientRect())")
    assert len(refs) >= 2 and all(min(r['width'], r['height']) >= 24 for r in refs)
    assert refs[0]['right'] <= refs[1]['left'] or refs[0]['bottom'] <= refs[1]['top']

    for width in (667, 740, 844):
        page.set_viewport_size({'width': width, 'height': 390})
        citation = page.locator('.citation a').first
        citation.evaluate("e=>scrollBy(0, e.getBoundingClientRect().y - 300)")
        page.wait_for_selector('#back-to-top:visible')
        assert page.evaluate("""()=>['.tweaks-toggle','#back-to-top'].every(sel=>
          document.querySelector(sel).getBoundingClientRect().bottom <=
          document.querySelector('header.site').getBoundingClientRect().bottom)""")
        citation.tap()
        assert urlsplit(page.url).fragment == 'reference-1'
        page.evaluate("history.replaceState(null,'',location.pathname)")

    page.locator('.markdown-body').evaluate("e=>e.scrollIntoView({block:'end'})")
    page.wait_for_function("document.querySelector('#reading-progress-bar').style.transform==='scaleX(1)'")
    page.locator('#toc-open').tap()
    page.wait_for_selector('#toc-drawer[open] .toc-link[aria-current=location]')
    page.go_back()
    page.wait_for_selector('#toc-open[aria-expanded=false]')
    assert page.url == base + article
    page.locator('#toc-open').tap()
    page.locator('#toc-drawer .toc-link').first.tap()
    page.wait_for_url('**/#heading')
    # A real fragment navigation can make Back scroll to the heading again
    # after popstate, even when the reader has moved well past it.
    heading_y = page.evaluate('scrollY')
    page.locator('.markdown-body').evaluate("e=>e.scrollIntoView({block:'end'})")
    page.wait_for_function("document.querySelector('#reading-progress-bar').style.transform==='scaleX(1)'")
    reading_y = page.evaluate('scrollY')
    assert reading_y > heading_y + 100
    for dismiss in ('back', 'escape'):
        box = page.locator('#toc-open').bounding_box()
        page.touchscreen.tap(box['x'] + box['width']/2, box['y'] + box['height']/2)
        opened_y = page.evaluate('scrollY')
        page.wait_for_selector('#toc-drawer[open]')
        if dismiss == 'back':
            page.go_back()
        else:
            page.keyboard.press('Escape')
        page.wait_for_selector('#toc-open[aria-expanded=false]')
        page.wait_for_function("!history.state?.articleDialog")
        page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
        assert urlsplit(page.url).fragment == 'heading'
        returned_y = page.evaluate('scrollY')
        assert abs(returned_y - reading_y) <= 1, (dismiss, heading_y, reading_y, opened_y, returned_y)
    page.go_back()
    page.wait_for_url(base + article)
    assert not errors, errors
    browser.close()
    server.shutdown()
print('Mobile UI checks passed.')
