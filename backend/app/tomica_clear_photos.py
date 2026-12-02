"""Visually reviewed, same-livery photographs supplement low-resolution references."""
from functools import lru_cache
import hashlib
import json
import re

import httpx

from .audit import audit
from .config import ROOT
from .reference_images import image_type
from .tomica_mall_media import media_directories


@lru_cache(maxsize=1)
def records():
    path = ROOT / 'backend/data/tomica-clear-photos.json'
    value = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    for row in value.values():
        if row.get('review') != 'same_livery_visual_review_20261202':
            raise ValueError('Unreviewed livery')
        for image in row['images']:
            if (not re.fullmatch(r'https://blog-imgs-110\.fc2\.com/n/e/k/nekogumioz3/s-DSC\d+\.jpg', image['url'])
                    or not re.fullmatch(r'[a-f0-9]{64}', image['sha256'])
                    or image['width'] < 400 or image['height'] < 300):
                raise ValueError('Unreviewed clear photograph')
    return value


def local(image, settings):
    digest = image['sha256']
    return next((d / (digest + '.image') for d in media_directories(settings)
                 if (d / (digest + '.image')).is_file()), None)


def enrich(value, settings):
    if 'items' in value:
        return value
    record = records().get(value.get('id'))
    if not record or any(str(value.get(k, '')) != record[k] for k in ['series', 'number', 'generation']):
        return value
    photos = [{'url': '/api/tomica-mall-images/' + p['sha256'], 'caption': record['caption']}
              for p in record['images'] if local(p, settings)]
    value['clear_gallery'] = photos
    if photos:
        for variant in value.get('variants', []):
            if variant.get('variant_code') == record['variant_code']:
                variant.update(image_url=photos[0]['url'], preview_image_url=photos[0]['url'])
        if value.get('source_image_url') == 'http://tomica.minibird.jp/t-tomica/number/tomica%20collection2%20537.jpg':
            value.update(image_url=photos[0]['url'], preview_image_url=photos[0]['url'])
    return value


def warm(settings, stop):
    directory = media_directories(settings)[0]
    directory.mkdir(parents=True, exist_ok=True)
    with httpx.Client(timeout=20, follow_redirects=False) as client:
        for model_id, row in records().items():
            for image in row['images']:
                if stop.is_set():
                    return
                if local(image, settings):
                    continue
                try:
                    if stop.wait(2):
                        return
                    response = client.get(image['url'])
                    response.raise_for_status()
                    data = response.content
                    image_type(data)
                    if len(data) > 5 * 1024 * 1024 or hashlib.sha256(data).hexdigest() != image['sha256']:
                        raise ValueError('Clear image checksum mismatch')
                    target = directory / (image['sha256'] + '.image')
                    temporary = target.with_suffix('.clear.tmp')
                    temporary.write_bytes(data)
                    temporary.replace(target)
                    audit('tomica_clear_photo_cached', model_id=model_id, sha256=image['sha256'])
                except (httpx.HTTPError, OSError, ValueError) as error:
                    audit('tomica_clear_photo_failed', model_id=model_id, error=type(error).__name__)
