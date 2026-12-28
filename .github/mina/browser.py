"""Render local release files at their canonical URLs, with external traffic blocked."""
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit,unquote,quote
from pathlib import Path
import json,os
from risk import tree,HTML
cfg=json.loads(Path(__file__).with_name('publication.json').read_text())
plan=json.loads((Path(os.environ['RUNNER_TEMP'])/'mina-risk.json').read_text())
root=Path(cfg['public_root']).resolve()
prefix=cfg['site_url']
site=urlsplit(prefix)
def serve(route):
    u=urlsplit(route.request.url)
    if u.netloc!=site.netloc or not u.path.startswith(site.path):
        return route.abort()
    file=(root/unquote(u.path[len(site.path):])).resolve()
    if file.is_dir():file=file/'index.html'
    if not file.is_relative_to(root) or not file.is_file():return route.fulfill(status=404,body='Missing')
    if route.request.resource_type=='media':
        return route.fulfill(status=204,body='')
    route.fulfill(path=file)
def controls(page):
    page.locator('#q').fill('袋の底')
    page.locator('#search-list a[href*="episodes/camino-01.html"]').first.click(timeout=7000)
    page.wait_for_url(prefix+'episodes/camino-01.html')
    page.locator('a.cta').click()
    for episode in range(1,9):
        for panel in range(1,7):
            page.wait_for_url(prefix+f'episodes/camino-{episode:02d}.html#panel-{panel}',timeout=6500)
            item=page.locator(f'#panel-{panel}')
            item.scroll_into_view_if_needed()
            img=item.locator('img')
            img.evaluate('el => el.decode()')
            assert img.evaluate('el=>el.naturalWidth>0')
            item.locator('a').click(timeout=6500)
    page.wait_for_url(prefix+'arcs/camino.html',timeout=7000)
    assert page.locator('.cards li').count()==8
    page.goto(prefix,wait_until='load')
    print('All 48 Camino panels decoded and navigated')
pages=set(['index.html']+cfg['samples'])
for p in plan['html']:
    path=Path(p).resolve()
    if path.is_relative_to(root) and path.suffix.lower() in HTML:
        rel=path.relative_to(root)
        if rel.parts[0] not in cfg['exclude'] and not any(k.startswith('.') for k in rel.parts):
            pages.add(rel.as_posix())
with sync_playwright() as pw:
    for engine,width in [(pw.chromium,1366),(pw.webkit,390)]:
        browser=engine.launch()
        ctx=browser.new_context(viewport={'width':width,'height':860},service_workers='block',reduced_motion='reduce')
        ctx.route('**/*',serve)
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        for p in sorted(pages):
            url=prefix+quote(p.removesuffix('index.html') if Path(p).name=='index.html' else p)
            response=page.goto(url,wait_until='load',timeout=20000)
            assert response and response.ok,(p,response)
            if p==cfg['control'][0]:controls(page)
            assert page.title().strip() and page.locator('body').count(),p
            if p=='index.html' or p in cfg['samples']:
                assert page.locator('body').inner_text().strip(),p
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 2'),('overflow',width,p)
            assert not errors,(p,errors)
        print(engine.name,width,len(pages),'OK',flush=True)
        browser.close()
