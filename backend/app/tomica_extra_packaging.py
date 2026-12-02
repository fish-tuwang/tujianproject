"""Reviewed external packaging: exact model identities, local originals, no remote image hotlinks."""
from functools import lru_cache
import hashlib
import json
import re
from urllib.parse import urlsplit

import httpx

from .audit import audit
from .config import ROOT
from .tomica_mall_media import media_directories

MANIFEST = ROOT / 'backend/data/tomica-extra-packaging.json'
IDENTITY = ('id', 'series', 'number', 'generation', 'name_original')
SEED = 'https://117.72.11.77/tomica-image-seed-20261124/'


@lru_cache(maxsize=1)
def records():
    return json.loads(MANIFEST.read_text(encoding='utf-8')) if MANIFEST.exists() else {}


def validate(record):
    page = urlsplit(record['source_url'])
    image = record['image']
    photo = urlsplit(image['url'])
    collector = (page.netloc == photo.netloc == 'tomica1970.jp'
                 and re.fullmatch(r'/tomica/kaisetu[^/]*/[\w.-]+\.html', page.path)
                 and re.fullmatch(r'/tomica/photo[^/]*/[\w.-]+\.(?:jpg|jpeg|png)', photo.path, re.I))
    shop = re.fullmatch(r'/SHOP/(\d+)\.html', page.path)
    codes = [shop[1]] if shop else []
    # Older KENBOX pages retain their original shorter image SKU.
    if shop and re.fullmatch(r'2010001\d{6}', shop[1]):
        codes.append('2010' + shop[1][-6:])
    kenbox = (page.netloc == 'ken-box.com' and shop
              and photo.netloc == 'image1.shopserve.jp'
              and re.fullmatch(r'/ken-box\.com/pic-labo/llimg/(?:' + '|'.join(codes) + r')_\d+\.jpg', photo.path)
              and (not photo.query or re.fullmatch(r't=\d{14}', photo.query)))
    hobby_id = re.fullmatch(r'/(\d{8})', page.path)
    hobby = (page.netloc == photo.netloc == 'www.1999.co.jp' and hobby_id
             and re.fullmatch(r'/itbig\d+/' + hobby_id[1] + r'p\d*\.jpg', photo.path)
             and re.fullmatch(r'\d{13}', record.get('jan', '')))
    if (not (collector or kenbox or hobby) or page.scheme != 'https' or photo.scheme != 'https'
            or page.query or (photo.query and not kenbox) or page.fragment or photo.fragment
            or image['url'] not in record['gallery_urls']
            or record.get('review') != 'visual_review_20261202'
            or not re.fullmatch(r'[a-f0-9]{64}', image['sha256'])
            or not all(isinstance(record.get(key), str) for key in IDENTITY)
            or not all(record.get(key) for key in ('id', 'series', 'number', 'name_original'))):
        raise ValueError('Packaging identity/source has not been reviewed')
    return image['sha256']


def cached(record, settings):
    digest = validate(record)
    return next((d / (digest + '.image') for d in media_directories(settings)
                 if (d / (digest + '.image')).is_file()), None)


def enrich(value, settings):
    if not isinstance(value, dict):
        return value
    from .tomica_clear_photos import enrich as enrich_clear_photos
    value = enrich_clear_photos(value, settings)
    listing = 'items' in value
    for item in value.get('items', []) if listing else [value]:
        record = records().get(item.get('id'))
        if not record or any(str(item.get(key, '')) != record[key] for key in IDENTITY):
            continue
        path = cached(record, settings)
        if path is None:
            continue
        url = '/api/tomica-mall-images/' + record['image']['sha256']
        if listing:
            # Official, verified boxes retain priority over collector references.
            if item.get('packaging_verified'):
                continue
            item.update(image_url=None, source_image_url=None, preview_image_url=url,
                        image_status='ready', image_attribution=record['source_name'])
        else:
            item['packaging_gallery'] = [{'url': url, 'caption': record['caption']}]
    return value


def coverage(settings):
    rows = records()
    return {'reviewed_models': len(rows), 'cached_models': sum(cached(r, settings) is not None for r in rows.values())}


def warm(settings, stop):
    from .tomica_mall_backfill import valid_image
    directory = media_directories(settings)[0]
    directory.mkdir(parents=True, exist_ok=True)
    failed = []
    with httpx.Client(timeout=25, follow_redirects=False) as client:
        for model_id, record in records().items():
            if stop.is_set():
                return
            digest = validate(record)
            existing = cached(record, settings)
            if existing and hashlib.sha256(existing.read_bytes()).hexdigest() == digest:
                continue
            target = directory / (digest + '.image')
            try:
                with client.stream('GET', SEED + digest + '.image') as response:
                    response.raise_for_status()
                    chunks, size = [], 0
                    for chunk in response.iter_bytes():
                        size += len(chunk)
                        if size > 20 * 1024 * 1024:
                            raise ValueError('Packaging image exceeds size limit')
                        chunks.append(chunk)
                body = valid_image(b''.join(chunks))
                if hashlib.sha256(body).hexdigest() != digest:
                    raise ValueError('Packaging checksum mismatch')
                temporary = target.with_suffix('.tmp')
                temporary.write_bytes(body)
                temporary.replace(target)
                audit('tomica_extra_packaging_cached', model_id=model_id, sha256=digest)
            except Exception as error:
                failed.append({'model_id': model_id, 'error': type(error).__name__})
    result = dict(coverage(settings), failures=failed)
    (directory.parent / 'extra-packaging-state.json').write_text(json.dumps(result), encoding='utf-8')
    audit('tomica_extra_packaging_finished', **result)
