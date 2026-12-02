"""Render the shared catalogue sidebar before any browser script runs."""
from functools import lru_cache
from pathlib import Path

import anyio
from bs4 import BeautifulSoup
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles


NAMES = {'tomica': '多美卡图鉴', 'pokemon': '宝可梦图鉴', 'gunpla': '高达模型',
         'minigt': 'MINI GT 图鉴', 'bburago': '比美高图鉴',
         'hotwheels': '风火轮图鉴', 'autoart': 'AUTOart 奥拓'}
DIECAST = ('minigt', 'bburago', 'hotwheels', 'autoart')
HASH_BOOTSTRAP = """(()=>{const hash=location.hash.slice(1).split('/')[0],kind=hash==='tomica-news'?'tomica':hash;if(!['tomica','pokemon'].includes(kind)||kind===document.body.dataset.catalog)return;document.body.dataset.catalog=kind;document.body.classList.toggle('pokemon-theme',kind==='pokemon');document.querySelectorAll('.sidebar [data-kind]').forEach(link=>link.classList.toggle('active',link.dataset.kind===kind));const logo=document.querySelector('.brand-icon img');if(logo){logo.src='/preview/icons/'+kind+'.png';logo.dataset.catalogIcon=kind;logo.alt=kind==='pokemon'?'宝可梦图鉴':'多美卡图鉴';}const favicon=document.querySelector('link[rel=icon]');if(favicon)favicon.href='/preview/icons/'+kind+'.png';document.title=(kind==='pokemon'?'宝可梦图鉴':'多美卡图鉴')+' · 小小藏家';})();"""


def icon(kind):
    filename = 'autoart-favicon.png' if kind == 'autoart' else kind + ('.svg' if kind in {'minigt', 'bburago'} else '.png')
    return '/preview/icons/' + filename


def set_icon(soup, host, kind):
    if host is None:
        return
    host.clear()
    host['class'] = [c for c in host.get('class', []) if c != 'ball-icon']
    image = soup.new_tag('img', src=icon(kind), alt=NAMES[kind])
    image['class'] = ['catalog-logo']
    image['data-catalog-icon'] = kind
    if kind in {'bburago', 'hotwheels'}:
        image['style'] = 'background:#182b43'
    host.append(image)


@lru_cache(maxsize=32)
def render_sidebar(filename, modified, size, kind):
    # Stat values are part of the key so changed local templates invalidate the cache.
    soup = BeautifulSoup(Path(filename).read_text(encoding='utf-8'), 'html.parser')
    for script in soup.select('script[src]'):
        source = script['src'].split('?')[0]
        if source in {'app.js', 'gunpla.js', 'diecast.js'}:
            separator = '&' if '?' in script['src'] else '?'
            script['src'] += separator + 'images=20261203-images1'
    nav = soup.select_one('.sidebar nav')
    if nav is None:
        return str(soup)
    for name in DIECAST:
        if nav.select_one('[data-diecast="' + name + '"]'):
            continue
        link = soup.new_tag('a', href='diecast.html?catalog=' + name)
        link['class'] = ['nav-item']
        link['data-diecast'] = name
        host = soup.new_tag('span')
        host['class'] = ['nav-icon']
        link.append(host)
        link.append(NAMES[name])
        nav.append(link)
    for name in NAMES:
        link = nav.select_one('#gunpla-nav' if name == 'gunpla' else '[data-kind="' + name + '"], [href*="catalog=' + name + '"]')
        if link is None:
            continue
        link['class'] = [c for c in link.get('class', []) if c != 'active'] + (['active'] if name == kind else [])
        host = link.select_one('.nav-icon')
        if host:
            host['class'] = host.get('class', []) + ['catalog-nav-icon']
        set_icon(soup, host, name)
    soup.body['data-catalog'] = kind
    if kind == 'pokemon' and 'pokemon-theme' not in soup.body.get('class', []):
        soup.body['class'] = soup.body.get('class', []) + ['pokemon-theme']
    set_icon(soup, soup.select_one('.brand-icon'), kind)
    favicon = soup.select_one('link[rel="icon"]')
    if favicon is None:
        favicon = soup.new_tag('link', rel='icon')
        soup.head.append(favicon)
    favicon['href'] = icon(kind)
    favicon['type'] = 'image/svg+xml' if kind in {'minigt', 'bburago'} else 'image/png'
    soup.title.string = NAMES[kind] + ' · 小小藏家'
    sheet = soup.new_tag('link', rel='stylesheet', href='/preview/catalog-branding.css?v=20261202-sidebar1')
    soup.head.append(sheet)
    if Path(filename).name == 'index.html':
        bootstrap = soup.new_tag('script')
        bootstrap.string = HASH_BOOTSTRAP
        soup.select_one('.sidebar').insert_after(bootstrap)
    return str(soup)


class PreviewFiles(StaticFiles):
    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        if not isinstance(response, FileResponse) or response.media_type != 'text/html':
            return response
        filename = Path(response.path)
        if filename.name not in {'index.html', 'gunpla.html', 'diecast.html'}:
            return response
        from urllib.parse import parse_qs
        query = parse_qs(scope.get('query_string', b'').decode())
        selected = query.get('catalog', [''])[0]
        kind = 'gunpla' if filename.name == 'gunpla.html' else (
            selected if selected in (DIECAST if filename.name == 'diecast.html' else ('tomica', 'pokemon'))
            else 'minigt' if filename.name == 'diecast.html' else 'tomica')
        stat = filename.stat()
        content = await anyio.to_thread.run_sync(render_sidebar, str(filename), stat.st_mtime_ns, stat.st_size, kind)
        return HTMLResponse(content, headers={'Cache-Control': 'private, no-store'})
