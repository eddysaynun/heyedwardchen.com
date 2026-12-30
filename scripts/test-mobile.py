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
    def local_assets(route):
        if route.request.url.startswith(base + '/'):
            route.continue_()
        else:
            route.abort()

    page.context.route('**/*', local_assets)

    # Auto-hiding the header must leave the desktop outline visible and usable.
    desktop = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    desktop.set_default_timeout(8000)
    desktop.route('**/*', local_assets)
    desktop.on('pageerror', lambda error: errors.append(str(error)))
    desktop.goto(base + article)
    desktop.mouse.move(720, 450)
    desktop.mouse.wheel(0, 750)
    desktop.wait_for_selector('html.reading-down .article-toc [aria-current=location]')
    assert desktop.locator('header.site').evaluate("e => getComputedStyle(e).opacity === '0'")
    assert desktop.locator('.article-toc').evaluate("e => getComputedStyle(e).opacity === '1'")
    desktop.locator('.article-toc a[href="#heading"]').click()
    desktop.wait_for_selector('.article-toc a[href="#heading"][aria-current=location]')
    desktop.close()

    # Delay the client module and then the index separately.
    modules, index = [], []
    page.route('**/*.js', lambda r: modules.append(r))
    compact = '**/_astro/filter-*.json'
    downloads = []
    page.on('request', lambda req: downloads.append(req.url) if '/_astro/body-' in req.url or '/_astro/search-' in req.url else None)
    page.route(compact, lambda r: index.append(r))
    page.goto(base + '/blog/?sort=updated', wait_until='commit')
    field = page.locator('#search-input')
    page.wait_for_selector('#posts-list')
    assert not index
    field.fill('PUBLIC_SERIES_ONE')
    page.wait_for_selector('#search-results[aria-busy] .result-link')
    for selector in ['#posts-list', '#archive-count', '.sort-control', '.timeline-side']:
        assert not page.locator(selector).is_visible(), selector
    for width, height in [(320, 310), (390, 360), (844, 220)]:
        page.set_viewport_size({'width': width, 'height': height})
        page.wait_for_selector('.compact-search')
        box = page.locator('.result-title').first.bounding_box()
        assert 0 < box['y'] < box['y'] + box['height'] <= height
        if width == 844:
            assert box['y'] + box['height'] <= height - 35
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
    page.wait_for_function("performance.getEntriesByName('blog:search-first').length > 0")
    for _ in range(80):
        if index:
            break
        page.wait_for_timeout(25)
    assert len(index) == 1 and not downloads, (len(index), downloads)
    index[0].continue_()
    page.wait_for_selector('#search-results:not([aria-busy]) .result-link')
    assert results.locator('.result-link').get_attribute('href') == article + '#find=body-only-needle'
    assert downloads and all('/_astro/body-' in url for url in downloads), downloads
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
    assert len(fallbacks) == 1 and '/_astro/search-' in downloads[-1]
    assert results.locator('.result-link').get_attribute('href') == article + '#find=body-only-needle'
    assert not page.locator('#posts-list').is_visible()
    page.locator('#clear-search').tap()
    assert page.locator('#posts-list').is_visible() and page.locator('#archive-count').is_visible()
    page.unroute(compact)

    # A missing body or a stale compact index must still yield complete results.
    page.route('**/_astro/body-*.txt', lambda r: r.fulfill(status=404))
    page.route('**/_astro/search-*.json', lambda r: r.fulfill(status=404))
    page.goto(base + '/blog/?q=body-only-needle')
    page.wait_for_selector('#search-results:not([aria-busy]) .result-link')
    assert results.locator('.result-link').get_attribute('href') == article + '#find=body-only-needle'
    page.unroute('**/_astro/body-*.txt')
    page.unroute('**/_astro/search-*.json')

    # A full-text result lands on the actual paragraph, including after fallback.
    results.locator('.result-link').tap()
    hit = page.locator('.passage-hit')
    hit.wait_for()
    assert 'body-only-needle' in hit.text_content()
    assert page.locator('#find-passage').is_visible()
    page.locator('#find-passage .reader-close').tap()
    assert not hit.count() and not urlsplit(page.url).fragment
    quote = page.locator('#quote-selection')
    assert not quote.is_visible()
    page.locator('.markdown-body p').filter(has_text='body-only-needle').evaluate("""e => {
      const r = new Range();
      r.setStartBefore(e.previousElementSibling);
      r.setEndAfter(e);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    }""")
    quote.wait_for()
    assert quote.bounding_box()['width'] >= 44 and quote.locator('svg').bounding_box()['width'] <= 28
    quote.tap()
    page.wait_for_selector('#excerpt:modal')
    excerpt = page.locator('#excerpt textarea').input_value()
    assert 'scrolling.\n> \n> 引用' in excerpt and 'body-only-needle' in excerpt, excerpt
    page.locator('#save-excerpt').tap()
    assert page.evaluate("JSON.parse(localStorage.getItem('reading:excerpts'))[0]") == excerpt
    assert 'https://example.org/' in excerpt and article + '#nested-heading' in excerpt, excerpt
    page.keyboard.press('Escape')
    page.wait_for_function("!history.state?.articleDialog && !document.querySelector('dialog[open]')")
    page.goto(base + article + '#find=scrolling')
    page.locator('#next-hit').tap()
    shared = page.url
    assert shared.endswith('#find=scrolling&hit=2')
    assert page.locator('.copy-share').get_attribute('data-share-url').endswith('#find=scrolling&hit=2')
    page.reload()
    page.wait_for_selector('#find-passage span:text("2 / 12")')
    page.keyboard.press('Control+k')
    page.wait_for_selector('#command-input:focus')
    page.locator('#command-input').fill('PUBLIC_SERIES_TWO')
    page.wait_for_selector('#command-list [role=option]:text("PUBLIC_SERIES_TWO")')
    page.keyboard.press('Escape')
    page.wait_for_function("!history.state?.articleDialog && !document.querySelector('dialog[open]')")
    page.keyboard.press('/')
    page.wait_for_selector('#search-input:focus')

    page.goto(base + article)
    page.evaluate('document.fonts.ready.then(() => true)')
    assert not page.evaluate(r"""performance.getEntriesByType('resource').some(r =>
      /\/(reader-tools|reading-changes|passages)\./.test(r.name))""")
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

    # The extra tools share the copy toggle and preserve the original code.
    page.evaluate('navigator.clipboard.writeText = async text => {window.copied = text}')
    page.locator('.code-tools [data-tool=wrap]').first.tap()
    assert pre.evaluate('e=>e.scrollWidth <= e.clientWidth + 1')
    page.locator('.code-tools [data-tool=numbers]').first.tap()
    assert pre.locator('.line:visible').count() == len(original.splitlines())
    page.locator('.code-tools [data-tool=numbers]').first.tap()
    page.locator('.code-tools [data-tool=full]').first.tap()
    page.wait_for_selector('.code-screen:modal')
    assert page.locator('.code-screen code').text_content() == original
    page.go_back()
    page.wait_for_selector('.code-screen', state='detached')
    assert page.url == base + article
    page.locator('.code-tools [data-tool=link]').first.tap()
    assert page.evaluate('window.copied') == base + article + '#code-1'
    # Use the default code layout for the absolute-pixel resume check below.
    page.locator('.code-tools [data-tool=wrap]').first.tap()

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
        before = page.evaluate('scrollY')
        citation.tap()
        page.wait_for_selector('#source-preview:modal')
        assert not urlsplit(page.url).fragment and page.locator('#source-links a').count()
        page.go_back()
        page.wait_for_selector('#source-preview[open]', state='detached')
        assert abs(page.evaluate('scrollY') - before) < 2
        citation.tap()
        page.locator('#source-preview .reader-jump').tap()
        page.wait_for_url('**/#reference-1')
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

    # Save a partial read and simulate an edit between two visits.
    page.set_viewport_size({'width': 390, 'height': 844})
    page.evaluate("localStorage.removeItem('reading:position:' + location.pathname)")
    page.evaluate("scrollTo({top: 520, behavior:'instant'})")
    page.wait_for_function("""() => localStorage.getItem('reading:snapshot:' + location.pathname) &&
      localStorage.getItem('reading:position:' + location.pathname)""")
    page.evaluate("""() => {
      const key = 'reading:snapshot:' + location.pathname;
      const saved = JSON.parse(localStorage.getItem(key));
      saved.revision = 'previous';
      saved.sections[1].lines.push('Earlier paragraph');
      localStorage.setItem(key, JSON.stringify(saved));
    }""")
    page.goto(base + article + '#reference-1')
    page.wait_for_function('scrollY > 700')
    page.wait_for_timeout(550)
    assert not page.locator('#resume-reading').is_visible()
    page.goto(base + '/blog/')
    page.goto(base + article)
    page.locator('#show-changes').tap()
    assert 'Earlier paragraph' in page.locator('#changes-list').inner_text()
    page.locator('#accept-changes').tap()
    page.wait_for_function("!history.state?.articleDialog")
    assert page.evaluate("""JSON.parse(localStorage.getItem('reading:snapshot:' + location.pathname)).revision
      === document.querySelector('#reader').dataset.revision""")
    page.locator('#resume-reading').tap()
    page.wait_for_function('Math.abs(scrollY - 520) < 2')
    page.mouse.move(180, 380)
    page.mouse.wheel(0, 220)
    page.wait_for_selector('html.reading-down')
    page.mouse.wheel(0, -110)
    page.wait_for_selector('html.reading-down', state='detached')
    page.locator('.tweaks-toggle').tap()
    page.locator('[data-setting=header][data-value=fixed]').tap()
    page.keyboard.press('Escape')
    page.mouse.wheel(0, 220)
    page.wait_for_function('scrollY > 760')
    assert not page.locator('html.reading-down').count()
    # Scroll to the matching token inside a wide code block, even when
    # the article uses deferred rendering. Never rewrite the highlighted DOM.
    page.goto(base + article + '#find=far-right-token')
    page.wait_for_selector('pre.passage-hit')
    assert pre.evaluate("""e => {
      const r = [...CSS.highlights.get('article-hit')][0].getBoundingClientRect();
      const box = e.getBoundingClientRect();
      return e.scrollLeft > 0 && r.left >= box.left && r.right <= box.right &&
        r.top > document.querySelector('header.site').offsetHeight && r.bottom < innerHeight;
    }""")
    page.goto(base + article + '#find=splitneedletext')
    page.wait_for_selector('p.passage-hit')
    assert page.evaluate("[...CSS.highlights.get('article-hit')][0].toString()") == 'splitNeedleText'
    page.evaluate("localStorage.removeItem('reading:position:' + location.pathname)")
    page.mouse.wheel(0, -260)
    page.wait_for_function("""() => {
      const s = JSON.parse(localStorage.getItem('reading:position:' + location.pathname));
      return s?.key && Number.isFinite(s.fraction);
    }""")
    page.set_viewport_size({'width': 740, 'height': 390})
    page.locator('.tweaks-toggle').tap()
    assert page.locator('#tweaks-menu').evaluate('e => e.scrollHeight <= e.clientHeight')
    page.keyboard.press('Escape')
    page.set_viewport_size({'width': 390, 'height': 844})
    page.goto(base + '/tags/')
    assert page.locator('nav.top a.active[href="/map/"]').is_visible()
    assert not page.locator('nav.top a[href="/tags/"]').count()
    assert page.locator('[data-view=list][aria-current=page]').is_visible()
    tags = page.locator('#tags a')
    if tags.count() > 15:
        assert page.locator('#tags a:visible').count() == 15
        page.locator('#tags button[data-batch]').tap()
        assert page.locator('#tags a:visible').count() == min(30, tags.count())
    # The same tag selection survives a view switch, history and a reload.
    page.locator('#tags a[data-tag="2"]').tap()
    page.wait_for_url(base + '/tags/?tag=2')
    assert page.locator('#map-results .map-post').count() == 3
    page.locator('[data-view=graph]').tap()
    page.wait_for_url(base + '/map/?tag=2')
    page.wait_for_selector('#map-network .graph-node')
    assert page.locator('.graph-node[data-topic]:not(.dim)').count() == 3
    page.go_back()
    page.wait_for_selector('[data-view=list][aria-current=page]')
    assert page.url == base + '/tags/?tag=2' and not page.locator('#map-network').is_visible()
    page.go_forward()
    page.reload()
    page.wait_for_selector('.graph-node.junction.selected')
    assert page.url == base + '/map/?tag=2'
    page.locator('#tags summary').tap()
    assert page.locator('#tags [data-tag="2"][aria-current=page]').is_visible()
    page.locator('#map-filters .on').tap()
    page.wait_for_url(base + '/map/')
    assert not page.locator('.graph-node.dim').count()
    assert page.locator('#map-lines .series').count()
    assert page.locator('nav.top a[href="/map/"]').is_visible()
    page.locator('[data-zoom=in]').tap()
    page.wait_for_selector('#map-canvas.zoomed')
    page.locator('[data-zoom=reset]').tap()
    page.locator('.graph-node[data-topic]').first.tap()
    page.wait_for_selector('.graph-node.selected')
    assert 'article=' in page.url
    page.locator('[data-view=list]').tap()
    assert not page.locator('#map-network').is_visible()
    page.locator('#connections nav a:text("Test series")').tap()
    assert page.locator('.map-post').first.get_attribute('href') == article
    page.set_viewport_size({'width': 320, 'height': 640})
    page.reload()
    assert page.locator('#map-filters [aria-current]').evaluate("""e => {
      const chip = e.getBoundingClientRect(), row = e.parentElement.getBoundingClientRect();
      return chip.left >= row.left - 1 && chip.right <= row.right + 1;
    }""")
    assert page.locator('.map-post').first.get_attribute('href') == article
    page.locator('.map-refocus').first.tap()
    page.wait_for_selector('.map-hub a')
    assert page.locator('.map-hub a').first.get_attribute('href') == article
    assert not errors, errors
    browser.close()
    server.shutdown()
print('Mobile UI checks passed.')
