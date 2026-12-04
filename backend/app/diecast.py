"""Manufacturer snapshots with private, persistent original-image caching."""
from copy import deepcopy
from contextlib import asynccontextmanager
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import re
import threading
import time
import anyio
from itertools import zip_longest
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import httpx
from fastapi import APIRouter, Query, Request
from fastapi.responses import Response

from .audit import audit, configure_audit
from .config import ROOT
from .reference_images import image_type
from .repository import CatalogError
from .sources.diecast import mini_detail, brand_name
from .car_search import matches_car, compact

@asynccontextmanager
async def lifespan(app):
    job = start(app)
    try:
        yield
    finally:
        job.stop.set()
        job.thread.join(timeout=5)


router = APIRouter(prefix='/diecast', lifespan=lifespan)
KINDS = {'minigt': 'MINI GT', 'bburago': '比美高', 'hotwheels': '风火轮', 'autoart': 'AUTOart 奥拓'}
SNAPSHOT = ROOT / 'backend/data/diecast-catalog.json'
AUTOART_SNAPSHOT = ROOT / 'backend/data/autoart-catalog.json'
MAX_BYTES = 20 * 1024 * 1024


def image_key(url):
    return hashlib.sha256(url.encode()).hexdigest()


def thumbnail(url):
    parts = urlsplit(url)
    if parts.hostname != 'cdn.shopify.com':
        return url
    query = dict(parse_qsl(parts.query))
    query['width'] = '640'
    return urlunsplit(parts._replace(query=urlencode(query)))


def cover_url(row):
    url = row.get('cover_url') or next(iter(row['gallery_urls']), None)
    return thumbnail(url) if url else None


def valid_url(url):
    parts = urlsplit(url)
    return (parts.scheme == 'https' and not parts.username and not parts.password
            and parts.port in (None, 443) and not parts.fragment
            and ((parts.netloc == 'minigt.tsm-models.com' and parts.path.startswith('/upload/'))
                 or (parts.netloc == 'autoartmodels.de' and parts.path.startswith('/wp-content/uploads/'))
                 or (parts.netloc == 'cdn.shopify.com' and parts.path.startswith('/s/files/'))))


@lru_cache(maxsize=1)
def snapshot():
    if not SNAPSHOT.exists():
        return {'items': [], 'coverage': {}, 'collected_at': None}
    value = json.loads(SNAPSHOT.read_text(encoding='utf-8'))
    if value.get('schema_version') != 1:
        raise ValueError('Unsupported diecast snapshot')
    if AUTOART_SNAPSHOT.exists():
        extra = json.loads(AUTOART_SNAPSHOT.read_text(encoding='utf-8'))
        if extra.get('schema_version') != 1 or any(r.get('catalog') != 'autoart' for r in extra['items']):
            raise ValueError('Unsupported AUTOart snapshot')
        value['items'].extend(extra['items'])
        value['coverage'].update(extra['coverage'])
    seen = set()
    for row in value['items']:
        if row['catalog'] not in KINDS or row['id'] in seen or (not row['gallery_urls'] and row['catalog'] != 'autoart'):
            raise ValueError('Invalid diecast identity')
        seen.add(row['id'])
        if not all(valid_url(url) for url in [cover_url(row), *row['gallery_urls']] if url):
            raise ValueError('Untrusted diecast image')
    return value


class DiecastCache:
    def __init__(self, settings):
        self.settings = settings
        root = Path(settings.artifact_dir)
        self.directory = (root if root.is_absolute() else ROOT / root) / 'diecast'
        self.directory.mkdir(parents=True, exist_ok=True)
        self.rows = {r['id']: deepcopy(r) for r in snapshot()['items']}
        self.urls = {}
        self.lock = threading.RLock()
        self.network = threading.BoundedSemaphore(3)
        self.pacing = threading.Lock()
        self.last = {}
        self.stop = threading.Event()
        self.thread = None
        for row in self.rows.values():
            path = self.directory / (row['id'] + '.json')
            try:
                value = json.loads(path.read_text(encoding='utf-8'))
                if row['catalog'] == 'minigt' and value.get('gallery_urls') and all(valid_url(u) for u in value['gallery_urls']):
                    value['brand'] = brand_name(value.get('brand') or '') or row.get('brand')
                    row.update(value)
            except (OSError, ValueError):
                pass
            self.register(row)

    def register(self, row):
        with self.lock:
            for url in [cover_url(row), *row['gallery_urls']]:
                if not url:
                    continue
                if not valid_url(url):
                    raise ValueError('Untrusted diecast image')
                for resource in [url, thumbnail(url)]:
                    self.urls[image_key(resource)] = resource

    def fetch(self, url):
        # Bounded connections and host pacing, shared by warmup and requests.
        with self.network:
            host = urlsplit(url).hostname
            with self.pacing:
                interval = 2 if host in {'minigt.tsm-models.com', 'autoartmodels.de'} else .5
                delay = max(0, interval - (time.monotonic() - self.last.get(host, 0)))
                if self.stop.wait(delay):
                    raise OSError('Service stopping')
                self.last[host] = time.monotonic()
            with httpx.Client(timeout=20, follow_redirects=False) as client:
                with client.stream('GET', url, headers={'User-Agent': 'LittleAtlasCatalog/1.0'}) as response:
                    response.raise_for_status()
                    data = bytearray()
                    for part in response.iter_bytes():
                        data.extend(part)
                        if len(data) > MAX_BYTES:
                            raise ValueError('Image exceeds size limit')
                    return bytes(data)

    def image(self, digest):
        with self.lock:
            url = self.urls.get(digest)
        if not url:
            raise CatalogError('NOT_FOUND', '图片未收录', 404)
        target = self.directory / (digest + '.image')
        if target.is_file():
            body = target.read_bytes()
            image_type(body)
            return body
        body = self.fetch(url)
        image_type(body)
        # Each writer has a unique temporary path; concurrent readers see only complete files.
        temporary = target.with_suffix('.' + str(threading.get_ident()) + '.tmp')
        temporary.write_bytes(body)
        temporary.replace(target)
        return body

    def detail(self, identity):
        with self.lock:
            row = deepcopy(self.rows.get(identity))
        if row is None:
            raise CatalogError('NOT_FOUND', '车型未收录', 404)
        if row['catalog'] == 'minigt' and not row.get('detail_collected'):
            try:
                values = mini_detail(self.fetch(row['source_url']).decode('utf-8', errors='replace'))
                if values['gallery_urls'] and all(valid_url(u) for u in values['gallery_urls']):
                    row.update({k: v for k, v in values.items() if v is not None})
                    self.register(row)
                    with self.lock:
                        self.rows[identity] = row
                    path = self.directory / (identity + '.json')
                    temporary = path.with_suffix('.' + str(threading.get_ident()) + '.tmp')
                    temporary.write_text(json.dumps(values), encoding='utf-8')
                    temporary.replace(path)
            except (httpx.HTTPError, OSError, ValueError) as error:
                audit('diecast_detail_failed', identity=identity, error=type(error).__name__)
        return row

    def warm(self):
        from .tomica_clear_photos import warm as warm_clear_photos
        warm_clear_photos(self.settings, self.stop)
        # Interleave brands in display order so each landing page warms first.
        groups = [sorted([r for r in self.rows.values() if r['catalog'] == kind],
                         key=lambda r: (r.get('release_year') is None, -(r.get('release_year') or 0), r['name'].casefold(), r['id']))
                  for kind in KINDS]
        rows = [row for group in zip_longest(*groups) for row in group if row]
        def cover(row):
            if self.stop.is_set():
                return
            try:
                if cover_url(row):
                    self.image(image_key(cover_url(row)))
            except (httpx.HTTPError, OSError, ValueError) as error:
                audit('diecast_cover_failed', identity=row['id'], error=type(error).__name__)
        with ThreadPoolExecutor(max_workers=2) as pool:
            for _ in pool.map(cover, rows):
                if self.stop.is_set():
                    return
        audit('diecast_covers_warmed', models=len(self.rows))
        for identity in list(self.rows):
            if self.stop.is_set():
                return
            row = self.detail(identity)
            for url in row['gallery_urls']:
                if self.stop.is_set():
                    return
                try:
                    self.image(image_key(url))
                except (httpx.HTTPError, OSError, ValueError) as error:
                    audit('diecast_gallery_failed', identity=identity, error=type(error).__name__)
        audit('diecast_warm_finished', models=len(self.rows))


def start(app):
    cache = DiecastCache(app.state.settings)
    configure_audit(cache.directory.parent.parent / 'logs', channels={'collection'})
    app.state.diecast = cache
    cache.thread = threading.Thread(target=cache.warm, name='diecast-cache', daemon=True)
    cache.thread.start()
    return cache


def cache_for(request):
    # Lazily available for clients/tests not entering the ASGI lifespan.
    if not hasattr(request.app.state, 'diecast'):
        request.app.state.diecast = DiecastCache(request.app.state.settings)
    return request.app.state.diecast


def public(row, detail=False):
    result = {k: v for k, v in row.items() if k not in {'source_url', 'cover_url', 'gallery_urls', 'description'}}
    result['image_url'] = '/api/diecast/images/' + image_key(cover_url(row)) if cover_url(row) else None
    if detail:
        result['gallery'] = ['/api/diecast/images/' + image_key(url) for url in row['gallery_urls']]
        result['description'] = row.get('description', '')
    return result


@router.get('/images/{digest}')
async def image(digest: str, request: Request):
    if not re.fullmatch(r'[a-f0-9]{64}', digest):
        raise CatalogError('NOT_FOUND', '图片未收录', 404)
    cache = request.app.state.cache
    key = 'diecast-image:' + digest
    def load():
        body = cache.get(key)
        if body is None:
            body = cache_for(request).image(digest)
            cache.set(key, body, ttl=86400)
        return body, image_type(body)
    try:
        body, mime = await anyio.to_thread.run_sync(load, limiter=request.app.state.image_limiter)
    except (httpx.HTTPError, OSError, ValueError):
        raise CatalogError('SOURCE_IMAGE_UNAVAILABLE', '原图暂不可用，请稍后重试', 502)
    etag = '"' + hashlib.sha256(body).hexdigest() + '"'
    headers = {'ETag': etag, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff'}
    if request.headers.get('if-none-match') == etag:
        return Response(status_code=304, headers=headers)
    return Response(body, media_type=mime, headers=headers)


def catalogue(kind, request):
    if kind not in KINDS:
        raise CatalogError('NOT_FOUND', '图鉴未收录', 404)
    store = cache_for(request)
    with store.lock:
        return [deepcopy(r) for r in store.rows.values() if r['catalog'] == kind]


def index_year(row):
    return row.get('published_year') if row['catalog'] in {'hotwheels', 'bburago', 'autoart'} else row.get('release_year')


@router.get('/{kind}/filters')
def filters(kind: str, request: Request):
    rows = catalogue(kind, request)
    return {'years': sorted({index_year(r) for r in rows if index_year(r)}, reverse=True),
            'unknown_year': any(index_year(r) is None for r in rows),
            **{key: sorted({r[key] for r in rows if r.get(key)}) for key in ['brand', 'scale', 'series', 'edition']},
            'coverage': snapshot()['coverage'].get(kind, {}), 'collected_at': snapshot()['collected_at']}


@router.get('/{kind}')
def listing(kind: str, request: Request, q: str = Query('', max_length=100), brand: str = '',
            scale: str = '', series: str = '', edition: str = '', year: str = '',
            page: int = Query(1, ge=1, le=100000), page_size: int = Query(20, ge=1, le=100)):
    rows = catalogue(kind, request)
    needle = compact(q)
    rows = [r for r in rows if (not needle or matches_car(
                {'number': r['sku'], 'name_original': r['name'], 'brand': r.get('brand')}, q))
            and all(not v or r.get(k) == v for k, v in [('brand', brand), ('scale', scale), ('series', series), ('edition', edition)])
            and (not year or str(index_year(r) or 'unknown') == year)]
    rows.sort(key=lambda r: (index_year(r) is None, -(index_year(r) or 0), r['name'].casefold(), r['id']))
    if kind in {'hotwheels', 'bburago', 'autoart'}:
        rows.sort(key=lambda r: r.get('published_at') or '', reverse=True)
    total = len(rows)
    return {'items': [public(r) for r in rows[(page - 1) * page_size:page * page_size]],
            'total': total, 'page': page, 'page_size': page_size, 'total_pages': max(1, (total + page_size - 1) // page_size)}


@router.get('/{kind}/{identity}')
def detail(kind: str, identity: str, request: Request):
    if kind not in KINDS or not identity.startswith(kind + '-'):
        raise CatalogError('NOT_FOUND', '车型未收录', 404)
    return public(cache_for(request).detail(identity), detail=True)
