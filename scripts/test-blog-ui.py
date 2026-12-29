"""Run against a built site: python3 scripts/test-blog-ui.py [base URL].
Uses an already-installed Playwright, no project dependency changes.
Evidence is written under Hermes scratch (override BLOG_UI_EVIDENCE).
"""
import json, os, sys, subprocess
from urllib.parse import parse_qs, urlsplit
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4327'
OUT = Path(os.environ.get('BLOG_UI_EVIDENCE', '/Users/edward/.hermes/cache/scratch/blog-ui-evidence'))
OUT.mkdir(parents=True, exist_ok=True)
results = {'base': BASE, 'checks': [], 'screenshots': [], 'pageErrors': []}
def record(name, **data):
    results['checks'].append({'name': name, **data})
def shot(page, name):
    path = OUT / (name + '.png'); page.screenshot(path=str(path)); results['screenshots'].append(str(path))
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel='chrome')
    def local_assets(route):
        url=route.request.url
        if url.startswith(BASE+'/'): route.continue_()
        elif url.startswith('https://heyedwardchen.com/images/'):
            route.fulfill(path='dist'+url.removeprefix('https://heyedwardchen.com'))
        else: route.abort()
    def isolate(context):
        if '127.0.0.1' in BASE or 'localhost' in BASE:
            context.route('**/*', local_assets)
        context.set_default_timeout(6500)
    context = browser.new_context(timezone_id='America/Los_Angeles', viewport={'width':1600,'height':1000}, color_scheme='light', reduced_motion='reduce')
    isolate(context)
    page = context.new_page()
    page.on('pageerror', lambda e: results['pageErrors'].append(str(e)))
    paths = {'memory':'/blog/agent-long-term-memory/', 'mcp':'/blog/mcp-protocol-mechanisms/', 'moe':'/blog/moe-routing-load-balancing/', 'list':'/blog/', 'ordinary':'/blog/astro-blog-setup/'}
    try:
        for name, path in paths.items():
            assert page.goto(BASE+path, wait_until='domcontentloaded').status == 200
            page.wait_for_timeout(600)
            if name != 'list':
                source=Path('src/content/blog')/(path.strip('/').split('/')[-1]+'.md')
                node_script="import {readFileSync} from 'node:fs';import {remark} from 'remark';const t=remark().parse(readFileSync(process.argv[1],'utf8'));const codes=[];function walk(n){if(n.type==='code')codes.push(n.value);n.children?.forEach(walk)}walk(t);console.log(JSON.stringify(codes));"
                expected=json.loads(subprocess.check_output(['node','--input-type=module','-e',node_script,str(source)],text=True))
                actual=page.locator('.markdown-body pre code').all_text_contents()
                assert [c.rstrip('\n') for c in actual]==[c.rstrip('\n') for c in expected], name+' rendered code differs'
                record('rendered-code-preserved',page=name,blocks=len(actual))
            for width in [1600,1560,1440,1240,1239,1024,768,640,390,320]:
                page.set_viewport_size({'width':width,'height':1000 if width>768 else 844})
                page.wait_for_timeout(150)
                geom = page.evaluate('''() => {
                  const rect = s => {const e=document.querySelector(s); if(!e || !e.getClientRects().length)return null; const r=e.getBoundingClientRect(); return {left:r.left,right:r.right,width:r.width};};
                  return {viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,main:rect('.markdown-body')||rect('#posts-list'),toc:rect('.article-toc'),timeline:rect('.timeline-side'),overflow:[...document.querySelectorAll('main pre,.markdown-body img,main .table-scroll,main .post')].filter(e=>{const r=e.getBoundingClientRect();return getComputedStyle(e).visibility !== 'hidden' && r.width && (r.left < -1 || r.right>innerWidth+1)}).map(e=>e.tagName)};
                }''')
                assert geom['scrollWidth'] <= width, geom
                assert not geom['overflow'], geom
                if name != 'list':
                    blocks = page.locator('.markdown-body').evaluate("""body => {
                      const text = body.querySelector(':scope > p:not(:has(img))').getBoundingClientRect();
                      const tables = body.querySelectorAll('table');
                      const code = body.querySelectorAll(':scope > .code-block > pre');
                      const issues = [];
                      for (const table of tables) {
                        const rail = table.parentElement;
                        if (!rail.matches('.table-scroll') || getComputedStyle(table).display !== 'table'
                            || table.rows[0].getBoundingClientRect().width < rail.clientWidth - 2)
                          issues.push('table does not fill its scroll container');
                      }
                      for (const el of body.querySelectorAll(':scope > .code-block > pre, :scope > .table-scroll')) {
                        const box = el.getBoundingClientRect();
                        if (Math.abs(box.left - text.left) > 1 || Math.abs(box.right - text.right) > 1)
                          issues.push([el.className, box.left, box.right, text.left, text.right]);
                        if (el.scrollWidth > el.clientWidth) {
                          el.scrollLeft = 20;
                          if (!el.scrollLeft || window.scrollX) issues.push('cannot scroll inside block');
                          el.scrollLeft = 0;
                        }
                      }
                      return {tables:tables.length, code:code.length, issues};
                    }""")
                    assert not blocks['issues'], (name, width, blocks)
                    if name == 'memory': assert blocks['tables'] and blocks['code']
                    geom['blocks'] = blocks
                centers=page.locator('header.site .brand > span').evaluate_all("""parts=>parts.map(part=>{
                  const { top, height } = part.getBoundingClientRect();
                  return top + height/2;
                })""")
                assert len(centers)==3 and max(centers)-min(centers)<0.1, centers
                if width >= (1560 if name == 'list' else 1240):
                    rail = geom['timeline'] if name == 'list' else geom['toc']
                    assert rail, geom
                    assert (rail['left'] >= geom['main']['right']+10 if name=='list' else rail['right']+10 <= geom['main']['left']), geom
                    assert geom['main']['width'] == (1064 if name=='list' else min(1064, width-432)), geom
                else:
                    assert not geom['toc'] and not geom['timeline'], geom
                record('responsive', page=name, width=width, geometry=geom)
                if width in [1600,390]: shot(page, name+'-'+str(width))
            assert page.locator('.article-toc').count() == (0 if name == 'list' else 1)
            if name == 'ordinary': assert page.locator('.citation').count()==0
        page.set_viewport_size({'width':1600,'height':1000})
        page.goto(BASE+paths['list'],wait_until='domcontentloaded')
        archive=page.locator('#posts-list')
        total=archive.locator('.post').count()
        timeline=page.locator('.timeline-side')
        search=page.locator('#search-input')
        filters=page.locator('#tag-filters')
        tag=filters.locator('[data-tag="MCP"]')
        matched=archive.locator('.post:has(.pill:text-is("MCP"))').count()
        tag.click()
        assert matched and archive.locator('.post:visible').count()==matched
        assert page.locator('#archive-count').inner_text().startswith(f'{matched} / {total}')
        assert not timeline.is_visible() and 'tag=MCP' in page.url
        search.fill('MCP')
        page.wait_for_selector('#search-results:not([aria-busy]) .result-link')
        assert page.locator('#search-results .result-link').count()==matched and not archive.is_visible()
        assert not page.locator('#archive-count').is_visible()
        search.press('Escape')
        assert archive.is_visible() and not timeline.is_visible()
        page.go_back()
        page.wait_for_selector('.timeline-side')
        assert archive.locator('.post:visible').count()==total
        page.go_forward()
        page.wait_for_selector('[data-tag="MCP"][aria-pressed=true]')
        assert archive.locator('.post:visible').count()==matched
        filters.locator('[data-tag="all"]').click()
        search.fill('MCP')
        page.wait_for_selector('#search-results:not([aria-busy]) .result-link')
        assert page.locator('#search-results .result-link').count()>=matched
        for link in page.locator('#search-results .result-link').all():
            href = urlsplit(link.get_attribute('href')).path
            date = archive.locator(f'.post:has(h3 a[href="{href}"]) .date')
            assert link.locator('.result-date').text_content().strip() == date.text_content().strip()
        search.fill('Qwen3.5')
        page.wait_for_selector('.result-link mark')
        assert page.locator('.result-link').count() == page.locator('.result-link:has(mark)').count()
        search.fill('Qwen3.5 nonexistingword')
        page.wait_for_selector('.results-empty')
        record('version-search-and-utc-date')
        page.locator('#clear-search').click()
        assert timeline.is_visible()
        page.locator('#post-sort').select_option('updated')
        assert not timeline.is_visible() and 'sort=updated' in page.url
        updates=archive.locator('.post:not(.pinned)').evaluate_all('posts=>posts.map(p=>Number(p.dataset.updated))')
        assert updates==sorted(updates,reverse=True)
        record('filter-search-history',total=total,tagMatches=matched)
        for width in [320,390,430]:
            page.set_viewport_size({'width':width,'height':844})
            assert filters.locator('.tag:visible').count()==3
            titles=archive.locator('h3')
            assert titles.nth(1).evaluate('e=>e.getBoundingClientRect().bottom < innerHeight')
            page.locator('#toggle-tags').click()
            tag.click()
            assert tag.is_visible() and page.locator('#toggle-tags').get_attribute('aria-expanded')=='false'
            filters.locator('[data-tag="all"]').click()
            record('mobile-archive',width=width,firstTitle=titles.first.bounding_box()['y'])
        page.goto(BASE+paths['mcp'], wait_until='domcontentloaded')
        assert page.locator('.article-content #article-outline, .mobile-toc').count() == 0
        assert page.locator('h1').count() == 1
        assert not page.locator('header.hero').evaluate("e=>Array.from(e.childNodes).some(n=>n.nodeType===3 && n.textContent.trim())")
        for width in [1440, 1024, 390, 320]:
            page.set_viewport_size({'width':width, 'height':844})
            page.evaluate("window.scrollTo(0,0)")
            page.wait_for_timeout(120)
            if width < 1240:
                page.locator('#toc-open').click()
                page.keyboard.press('Escape')
                # Focus is restored on the animation frame after history traversal.
                page.wait_for_function('''() => history.state?.articleDialog == null &&
                    document.activeElement.matches('#toc-open[aria-expanded=false]')''')
                page.locator('#toc-open').click()
                page.wait_for_selector('#toc-drawer[open] #article-outline')
            toggle=page.locator('.toc-expand').first
            if toggle.get_attribute('aria-expanded')=='false': toggle.click()
            dots=page.locator('.toc-rail').evaluate("""rail => {
                const center = e => {
                    const style=getComputedStyle(e, '::before');
                    return e.getBoundingClientRect().x + parseFloat(style.left) + parseFloat(style.width)/2;
                };
                const links=Array.from(rail.querySelectorAll('.toc-link')).filter(a=>a.offsetWidth);
                return {line:center(rail), dots:links.map(center),
                        sizes:[...new Set(links.map(a=>getComputedStyle(a, '::before').width))].sort()};
            }""")
            assert dots['sizes']==['3px','5px'] and all(x==dots['line'] for x in dots['dots']), dots
            record('toc-alignment',width=width,center=dots['line'],dots=len(dots['dots']))
            if width==390: shot(page,'mcp-side-drawer')
            target=page.locator('.toc-group ol .toc-link').first
            anchor=target.get_attribute('href')[1:]
            target.click()
            page.wait_for_timeout(250)
            assert not page.locator('#toc-drawer').is_visible()
            assert page.evaluate("id=>document.getElementById(id).getBoundingClientRect().top >= document.querySelector('header.site').offsetHeight",anchor)
            if width >= 1240:
                assert target.get_attribute('aria-current')=='location'
            else:
                # Use the visible sticky button without scrolling the document to center it.
                before=page.evaluate('scrollY')
                box=page.locator('#toc-open').bounding_box()
                page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
                page.wait_for_selector('#toc-drawer[open] .toc-link[aria-current="location"]')
                assert target.get_attribute('aria-current')=='location'
                assert page.evaluate('scrollY')==before
                page.keyboard.press('Escape')
                page.wait_for_selector('#toc-open[aria-expanded=false]')
            record('side-navigation',width=width,anchor=anchor)
        page.evaluate("localStorage.setItem('edwardchen-lang', 'en')")
        page.reload(wait_until='domcontentloaded')
        page.wait_for_selector('#toc-open span:text-is("Contents")')
        for width in [320, 375, 390]:
            page.set_viewport_size({'width':width, 'height':844})
            brand, opener = page.locator('header.site .brand, #toc-open').evaluate_all(
                'els=>els.map(e=>e.getBoundingClientRect().y+e.offsetHeight/2)')
            assert abs(brand-opener)<1, (width, brand, opener)
            record('english-header',width=width)
        page.evaluate("localStorage.removeItem('edwardchen-lang')")
        sources = page.locator('.reference-item').count()
        assert sources > 0
        for key in ['mcp', 'moe']:
            page.goto(BASE+paths[key],wait_until='domcontentloaded')
            links = page.locator('.markdown-body sup a[href^="#"]')
            integrity=links.evaluate_all("""links=>({
              count:links.length,
              unique:new Set(links.map(a=>a.id)).size,
              broken:links.filter(a=>!a.id || !document.getElementById(a.hash.slice(1))).length,
              codeCites:links.filter(a=>a.closest('code')).length
            })""")
            assert integrity['count']==integrity['unique']>0 and integrity['broken']==integrity['codeCites']==0, integrity
            targets = links.evaluate_all('els=>els.map(a=>a.hash)')
            repeat = next((i for i,t in enumerate(targets) if t in targets[:i]),None)
            for width in [1600,390]:
                page.set_viewport_size({'width':width,'height':1000 if width==1600 else 844})
                for idx in sorted({0, 1, repeat or 0}):
                    origin=links.nth(idx)
                    origin_id=origin.get_attribute('id')
                    origin.click()
                    page.wait_for_selector('#source-preview:modal')
                    assert page.locator('#source-preview .reader-jump').get_attribute('href') == targets[idx]
                    assert page.locator('#source-links a').count()
                    page.locator('#source-preview .reader-jump').click()
                    page.wait_for_timeout(150)
                    assert page.evaluate('location.hash')==targets[idx]
                    destination=page.locator(targets[idx])
                    assert destination.bounding_box()['y'] >= page.locator('header.site').bounding_box()['height']-1
                    ref=destination.locator('xpath=./ancestor-or-self::li[1]')
                    ref.locator('a[href="#'+origin_id+'"]').click()
                    page.wait_for_timeout(150)
                    assert page.evaluate('location.hash')=='#'+origin_id
                    assert origin.bounding_box()['y'] >= page.locator('header.site').bounding_box()['height']-1
                record('citation-roundtrip',width=width,page=key,**integrity)
        page.set_viewport_size({'width':1600,'height':1000})
        page.evaluate("scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(150)
        record('citations', sources=sources)
        for selector in ['.tweaks-toggle','#back-to-top']:
            button=page.locator(selector); button.hover()
            style=button.evaluate('(e)=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,border:s.borderTopWidth,shadow:s.boxShadow,radius:s.borderRadius,width:e.offsetWidth,height:e.offsetHeight,label:e.getAttribute("aria-label")}}')
            assert style['bg']=='rgba(0, 0, 0, 0)' and style['border']=='0px' and style['shadow']=='none' and style['radius']=='0px', style
            assert style['width']>=44 and style['height']>=44 and style['label']
            button.focus(); page.keyboard.press('Tab'); page.keyboard.press('Shift+Tab')
            assert button.evaluate('e=>getComputedStyle(e).outlineStyle')!='none'
            record('icon-only', selector=selector, style=style)
        page.locator('.tweaks-toggle').click(); assert page.locator('.tweaks-menu').evaluate('e=>!e.inert')
        page.keyboard.press('Escape'); assert page.locator('.tweaks-menu').evaluate('e=>e.inert')
        page.locator('#back-to-top').click(); page.wait_for_timeout(1000); assert page.evaluate('scrollY')==0
        page.goto(BASE+paths['mcp']+'?utm_source=demo#old', wait_until='domcontentloaded')
        canonical = page.locator('link[rel=canonical]').get_attribute('href')
        page.evaluate("location.hash=document.querySelector('.toc-link').hash")
        expected = canonical + page.evaluate('location.hash')
        page.wait_for_function("url=>document.querySelector('.copy-share').dataset.shareUrl===url", arg=expected)
        for selector in ['.share-twitter', '.share-weibo']:
            assert parse_qs(urlsplit(page.locator(selector).get_attribute('href')).query)['url']==[expected]
        page.locator('.qr-share summary').click()
        page.wait_for_function("url=>new URL(document.querySelector('.share-qr-image').src).searchParams.get('data')===url",arg=expected)
        for lang in ['en', 'zh-CN']:
            page.locator('.tweaks-toggle').click()
            page.locator(f'[data-setting="lang"][data-value="{lang}"]').click()
            page.keyboard.press('Escape')
            page.locator('.qr-share summary').click()
            for width in [320, 360, 375, 390, 430, 520, 521]:
                page.set_viewport_size({'width':width,'height':844})
                panel = page.locator('.qr-popover').bounding_box()
                assert panel and panel['x'] >= 0 and panel['x']+panel['width'] <= width, (lang,width,panel)
        record('mobile-qr-geometry')
        page.evaluate('''() => {
          window.copies = [];
          Object.defineProperty(navigator, 'clipboard', {value: { writeText: async url => {
            window.copies.push(url);
            if (window.copies.length===1) throw new Error('denied');
          }}});
        }''')
        page.locator('.copy-share').click()
        manual = page.locator('.copy-fallback input')
        manual.wait_for()
        assert manual.input_value()==expected and manual.evaluate('el=>el.selectionEnd===el.value.length')
        assert page.evaluate('window.copies')==[expected]
        page.evaluate("history.replaceState(null, '', '#changed')")
        page.locator('.copy-share').click()
        assert not manual.is_visible() and page.evaluate('window.copies')==[expected,canonical+'#changed']
        record('share-anchor-and-clipboard-fallback')
        for mobile in [False,True]:
            ctx = browser.new_context(viewport={'width':390 if mobile else 1600,'height':844 if mobile else 1000}, is_mobile=mobile, has_touch=mobile, color_scheme='light', reduced_motion='reduce')
            isolate(ctx)
            pg=ctx.new_page(); pg.on('pageerror', lambda e: results['pageErrors'].append(str(e)))
            pg.goto(BASE+paths['moe'], wait_until='domcontentloaded')
            image=pg.locator('.markdown-body img.lightbox-enabled').first; trigger=pg.locator('.image-zoom-trigger').first
            image.scroll_into_view_if_needed(); pg.wait_for_function('document.querySelector(".markdown-body img").complete')
            assert image.evaluate('e=>e.naturalWidth>0'), 'Real article image failed to load'
            assert image.evaluate("""e => e.width > 0 && e.hasAttribute('width') && e.hasAttribute('height')
              && (e.src.endsWith('.svg') ? e.currentSrc === e.src && !e.srcset : e.currentSrc.endsWith('.webp'))""")
            original=pg.locator('.image-zoom-trigger').count()
            pg.evaluate("document.dispatchEvent(new Event('astro:page-load'));document.dispatchEvent(new Event('astro:page-load'))")
            assert pg.locator('.image-zoom-trigger').count()==original
            if mobile: image.tap()
            else: image.click()
            assert pg.locator('dialog.article-lightbox').evaluate('e=>e.open')
            pg.wait_for_function('''() => {
              const preview = document.querySelector('.lightbox-image');
              return preview.complete && preview.naturalWidth > 0;
            }''')
            assert pg.locator('.lightbox-image').evaluate("e=>e.src===document.querySelector('.markdown-body img').src")
            assert pg.evaluate('document.body.style.overflow')=='hidden'
            assert pg.locator('.lightbox-close').evaluate('e=>document.activeElement===e')
            pg.keyboard.press('Tab'); assert pg.locator('.lightbox-zoom').evaluate('e=>document.activeElement===e')
            pg.keyboard.press('Tab'); assert pg.locator('.lightbox-close').evaluate('e=>document.activeElement===e')
            pg.keyboard.press('Shift+Tab'); assert pg.locator('.lightbox-zoom').evaluate('e=>document.activeElement===e')
            pg.keyboard.press('Tab')
            if mobile: pg.locator('.lightbox-image').tap()
            else: pg.locator('.lightbox-image').click()
            assert pg.locator('.lightbox-zoom').get_attribute('aria-pressed')=='true'
            assert pg.locator('.lightbox-image').evaluate('e=>e.getBoundingClientRect().width===e.naturalWidth')
            if mobile:
                shot(pg, 'moe-lightbox-mobile-native-size')
                assert pg.locator('.lightbox-close').bounding_box()['x'] < 390
                background_y=pg.evaluate('window.scrollY')
                pg.locator('dialog.article-lightbox').evaluate('e=>{e.scrollLeft=120;e.scrollTop=100}')
                assert pg.locator('dialog.article-lightbox').evaluate('e=>e.scrollLeft')==120
                assert pg.evaluate('window.scrollY')==background_y
            pg.locator('.lightbox-zoom').click()
            assert pg.locator('.lightbox-zoom').get_attribute('aria-pressed')=='false'
            shot(pg,'moe-lightbox-'+('mobile' if mobile else 'desktop'))
            pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
            assert not pg.locator('dialog.article-lightbox').evaluate('e=>e.open')
            assert pg.evaluate('document.body.style.overflow')!='hidden'
            assert trigger.evaluate('e=>document.activeElement===e')
            trigger.press('Enter'); assert pg.locator('dialog.article-lightbox').evaluate('e=>e.open')
            pg.locator('.lightbox-close').click(); pg.wait_for_timeout(100)
            assert trigger.evaluate('e=>document.activeElement===e')
            trigger.click(); pg.mouse.click(4,100); pg.wait_for_timeout(100)
            assert not pg.locator('dialog.article-lightbox').evaluate('e=>e.open')
            trigger.click(); pg.evaluate("document.dispatchEvent(new Event('astro:before-swap'))")
            assert pg.evaluate('document.body.style.overflow')!='hidden' and pg.locator('.image-zoom-trigger').count()==0
            pg.evaluate("document.dispatchEvent(new Event('astro:page-load'))")
            assert pg.locator('.image-zoom-trigger').count()==original
            # Mobile dialog cleanup traverses history asynchronously. Finish
            # that traversal before starting an unrelated article navigation.
            pg.wait_for_function("!history.state?.articleDialog")
            record('lightbox', mobile=mobile, imageCount=original, imageSrc=image.get_attribute('src'), checks=['image-tap' if mobile else 'image-click','preview-zoom','Escape','close','backdrop','focus-return','focus-trap','keyboard-entry','scroll-lock','repeat-init','swap-cleanup'])
            pg.goto(BASE+'/blog/ui-design-acceptance/', wait_until='domcontentloaded')
            photo=pg.locator('.markdown-body img[src*="-mobile-"]').first
            photo.scroll_into_view_if_needed()
            photo.evaluate('e=>e.decode()')
            assert photo.evaluate("""e => e.currentSrc.endsWith('.webp') && e.src.endsWith('.png')
              && e.clientWidth <= 375 && e.clientWidth > 0 && e.getBoundingClientRect().right <= innerWidth""")
            if mobile: photo.tap()
            else: photo.click()
            assert pg.locator('dialog.article-lightbox').evaluate('e=>e.open')
            assert photo.evaluate('e=>e.currentSrc.endsWith(e.dataset.fullWebp)')
            assert pg.locator('.lightbox-image').get_attribute('src') == photo.evaluate('e=>e.currentSrc')
            pg.keyboard.press('Escape')
            pg.wait_for_function("!history.state?.articleDialog && !document.querySelector('dialog[open]')")
            record('responsive-screenshot', mobile=mobile, width=photo.bounding_box()['width'])
            ctx.close()
        assert not results['pageErrors'], results['pageErrors']
        results['passed']=True
    finally:
        (OUT/'results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
        browser.close()
print(json.dumps({'passed':results.get('passed',False),'checkGroups':len(results['checks']),'evidence':str(OUT)},ensure_ascii=False))
