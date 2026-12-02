from copy import deepcopy
from io import BytesIO
import hashlib
import threading

import httpx
from PIL import Image
import pytest

from backend.app import tomica_extra_packaging as boxes
from backend.app.config import Settings
from backend.app.tomica_mall_media import media_directories


def sample(tmp_path, monkeypatch):
    stream = BytesIO()
    Image.new('RGB', (120, 90), 'red').save(stream, 'PNG')
    body = stream.getvalue()
    identity = dict(id='model-1', series='Tomica', number='001', generation='1', name_original='Exact car')
    url = 'https://tomica1970.jp/tomica/photo01/0101b.jpg'
    record = dict(identity, source_url='https://tomica1970.jp/tomica/kaisetu/01-1.html',
                  source_name='Collector', gallery_urls=[url], review='visual_review_20261202',
                  caption='Original packaging', image={'url': url, 'sha256': hashlib.sha256(body).hexdigest()})
    monkeypatch.setattr(boxes, 'records', lambda: {identity['id']: record})
    settings = Settings(_env_file=None, artifact_dir=str(tmp_path / 'artifacts'))
    return identity, record, body, settings


def test_exact_identity_ready_cover_and_detail_preserve_variants(tmp_path, monkeypatch):
    identity, record, body, settings = sample(tmp_path, monkeypatch)
    row = dict(identity, preview_image_url='/api/reference-images/car', variants=[{'id': 'variant-1'}])
    assert boxes.enrich({'items': [deepcopy(row)]}, settings)['items'][0]['preview_image_url'].endswith('car')
    directory = media_directories(settings)[0]
    directory.mkdir(parents=True)
    (directory / (record['image']['sha256'] + '.image')).write_bytes(body)
    listing = boxes.enrich({'items': [deepcopy(row)]}, settings)['items'][0]
    assert listing['preview_image_url'].startswith('/api/tomica-mall-images/')
    detail = boxes.enrich(deepcopy(row), settings)
    assert detail['variants'] == row['variants']
    assert detail['preview_image_url'] == row['preview_image_url']
    assert detail['packaging_gallery'][0]['url'] == listing['preview_image_url']
    wrong = dict(row, generation='2')
    assert 'packaging_gallery' not in boxes.enrich(wrong, settings)
    official = dict(row, packaging_verified=True, preview_image_url='/api/tomica/official-images/verified')
    assert boxes.enrich({'items': [official]}, settings)['items'][0]['preview_image_url'].endswith('verified')


@pytest.mark.parametrize('field,value', [('review', 'unreviewed'), ('source_url', 'https://evil.example/car'),
    ('image_url', 'https://tomica1970.jp.evil.example/tomica/photo01/0101b.jpg'), ('gallery_urls', [])])
def test_unreviewed_or_cross_source_image_rejected(tmp_path, monkeypatch, field, value):
    _, record, _, _ = sample(tmp_path, monkeypatch)
    if field == 'image_url': record['image']['url'] = value
    else: record[field] = value
    with pytest.raises(ValueError): boxes.validate(record)


@pytest.mark.parametrize('corrupt', [False, True])
def test_prewarm_verifies_content_and_never_publishes_wrong_bytes(tmp_path, monkeypatch, corrupt):
    _, record, body, settings = sample(tmp_path, monkeypatch)
    original = httpx.Client
    monkeypatch.setattr(boxes.httpx, 'Client', lambda **kwargs: original(transport=httpx.MockTransport(
        lambda _: httpx.Response(200, content=body + b'wrong' if corrupt else body)), **kwargs))
    boxes.warm(settings, threading.Event())
    assert (boxes.cached(record, settings) is None) == corrupt
    assert boxes.coverage(settings)['cached_models'] == (0 if corrupt else 1)


def test_manifest_entries_keep_exact_reviewed_identity_and_scoped_photo_links():
    import json
    rows = json.loads(boxes.MANIFEST.read_text(encoding='utf-8'))
    assert rows
    for model_id, record in rows.items():
        assert record['id'] == model_id
        assert boxes.validate(record) == record['image']['sha256']


@pytest.mark.parametrize('photo_code,accepted', [('2010679011', True), ('2010001679011', True), ('2010577454', False)])
def test_observed_legacy_kenbox_image_sku_still_binds_to_one_product(tmp_path, monkeypatch, photo_code, accepted):
    _, record, _, _ = sample(tmp_path, monkeypatch)
    record['source_url'] = 'https://ken-box.com/SHOP/2010001679011.html'
    record['image']['url'] = 'https://image1.shopserve.jp/ken-box.com/pic-labo/llimg/' + photo_code + '_2.jpg?t=20210910165030'
    record['gallery_urls'] = [record['image']['url']]
    if accepted:
        assert boxes.validate(record) == record['image']['sha256']
    else:
        with pytest.raises(ValueError): boxes.validate(record)
