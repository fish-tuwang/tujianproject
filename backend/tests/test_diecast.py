from copy import deepcopy
from concurrent.futures import ThreadPoolExecutor
import threading

from fastapi.testclient import TestClient
import pytest

from backend.app import diecast
from backend.app.config import Settings
from backend.app.main import create_app


@pytest.fixture
def client(tmp_path, monkeypatch):
    rows = []
    for i, year in enumerate([None, 2024, 2026, 2025]):
        rows.append(dict(id=f'minigt-{i}', catalog='minigt', source_key=str(i), name=f'Nissan Model {i}',
                         sku=f'MGT{i}', brand='Nissan', scale='1:64', series='MINI GT', edition='普通款',
                         release_year=year, release_date=None, price=None, currency=None, status='已发布',
                         source_url=f'https://minigt.tsm-models.com/index.php?action=product-detail&id={i}',
                         gallery_urls=[f'https://minigt.tsm-models.com/upload/{i}.jpg'], detail_collected=True))
    monkeypatch.setattr(diecast, 'snapshot', lambda: {'items': deepcopy(rows), 'coverage': {'minigt': {'scope': 'fixture'}}, 'collected_at': '2026-12-02'})
    app = create_app(Settings(_env_file=None, database_url='sqlite://', artifact_dir=str(tmp_path), auth_enabled=False))
    with TestClient(app) as value:
        yield value


def test_search_filters_pagination_and_detail_identity(client):
    first = client.get('/api/diecast/minigt?page_size=2').json()
    assert [r['release_year'] for r in first['items']] == [2026, 2025]
    second = client.get('/api/diecast/minigt?page_size=2&page=2').json()
    assert [r['release_year'] for r in second['items']] == [2024, None]
    assert first['total'] == 4 and second['total_pages'] == 2
    found = client.get('/api/diecast/minigt?q=MGT2&scale=1:64&brand=Nissan').json()['items']
    assert len(found) == 1 and found[0]['id'] == 'minigt-2'
    assert client.get('/api/diecast/minigt?year=unknown').json()['items'][0]['id'] == 'minigt-0'
    detail = client.get('/api/diecast/minigt/minigt-2').json()
    assert detail['gallery'] and 'source_url' not in detail
    assert client.get('/api/diecast/bburago/minigt-2').status_code == 404
    assert client.get('/api/diecast/no-such-brand').status_code == 404
    assert client.get('/api/diecast/minigt?page_size=101').status_code == 422
    assert client.get('/api/diecast/minigt/filters').json()['years'] == [2026, 2025, 2024]


def test_image_allowlist_original_bytes_and_repeated_cache(client, monkeypatch):
    store = client.app.state.diecast
    calls = []
    body = b'\xff\xd8\xff\xe0original'
    monkeypatch.setattr(store, 'fetch', lambda url: calls.append(url) or body)
    digest = diecast.image_key('https://minigt.tsm-models.com/upload/2.jpg')
    url = '/api/diecast/images/' + digest
    first = client.get(url)
    assert first.status_code == 200 and first.content == body
    assert client.get(url).content == body and len(calls) == 1
    assert client.get(url, headers={'If-None-Match': first.headers['etag']}).status_code == 304
    assert client.get('/api/diecast/images/' + 'a' * 64).status_code == 404
    assert not diecast.valid_url('https://127.0.0.1/file.jpg')
    assert not diecast.valid_url('https://cdn.shopify.com.evil.test/s/files/x.jpg')
    assert not diecast.valid_url('https://cdn.shopify.com:444/s/files/x.jpg')


def test_mini_listing_cover_is_independent_from_full_detail_gallery():
    row = dict(id='minigt-42', cover_url='https://minigt.tsm-models.com/upload/list.jpg',
               gallery_urls=['https://minigt.tsm-models.com/upload/full.jpg'])
    assert diecast.public(row)['image_url'].endswith(diecast.image_key(row['cover_url']))
    assert diecast.public(row, detail=True)['gallery'][0].endswith(diecast.image_key(row['gallery_urls'][0]))
    assert 'cover_url' not in diecast.public(row)


def test_autoart_without_official_photo_is_searchable_without_bogus_image(client):
    store = client.app.state.diecast
    row = deepcopy(next(iter(store.rows.values())))
    row.update(id='autoart-79216', catalog='autoart', sku='79216', name='Lamborghini SC18',
               brand='Lamborghini', material=None, gallery_urls=[], cover_url=None)
    store.rows[row['id']] = row
    data = client.get('/api/diecast/autoart?q=79216').json()
    assert data['total'] == 1 and data['items'][0]['image_url'] is None
    detail = client.get('/api/diecast/autoart/autoart-79216').json()
    assert detail['gallery'] == [] and detail['material'] is None
    assert client.get('/api/diecast/minigt/autoart-79216').status_code == 404


def test_large_gallery_waits_without_exhausting_page_and_list_threads(client, monkeypatch):
    entered, release = threading.Event(), threading.Event()
    def slow_image(digest):
        entered.set()
        release.wait(5)
        return b'\xff\xd8\xff\xe0original'
    monkeypatch.setattr(client.app.state.diecast, 'image', slow_image)
    with ThreadPoolExecutor(max_workers=44) as pool:
        pending = [pool.submit(client.get, '/api/diecast/images/' + 'a' * 64) for _ in range(41)]
        try:
            assert entered.wait(2)
            listing = pool.submit(client.get, '/api/diecast/minigt')
            assert listing.result(timeout=2).status_code == 200
            page = pool.submit(client.get, '/preview/diecast.html')
            assert page.result(timeout=2).status_code == 200
        finally:
            release.set()
        assert all(f.result(timeout=5).status_code == 200 for f in pending)


@pytest.mark.parametrize('kind', ['hotwheels', 'bburago', 'autoart'])
def test_listing_year_index_filters_and_sorting_use_official_listing_dates(client, kind):
    store = client.app.state.diecast
    original = deepcopy(next(iter(store.rows.values())))
    for key, date, year in [('older', '2026-02-01T11:00:00-06:00', 2026),
                            ('newest', '2026-11-25T11:00:00-06:00', 2026),
                            ('prior', '2025-12-01T11:00:00-06:00', 2025), ('unknown', None, None)]:
        row = dict(original, id=kind + '-' + key, catalog=kind, name='2024 Vehicle ' + key,
                   release_year=2022, published_at=date, published_year=year,
                   published_date=date[:10] if date else None)
        store.rows[row['id']] = row
    filters = client.get(f'/api/diecast/{kind}/filters').json()
    assert filters['years'] == [2026, 2025] and filters['unknown_year'] is True
    listing = client.get(f'/api/diecast/{kind}').json()
    assert [r['id'] for r in listing['items']] == [kind + '-' + key for key in ['newest', 'older', 'prior', 'unknown']]
    selected = client.get(f'/api/diecast/{kind}?year=2026&page_size=1&page=2').json()
    assert selected['total'] == 2 and selected['items'][0]['id'] == kind + '-older'
    assert selected['items'][0]['release_year'] == 2022
    assert client.get(f'/api/diecast/{kind}?year=2024').json()['total'] == 0
    assert client.get(f'/api/diecast/{kind}?year=unknown').json()['items'][0]['id'] == kind + '-unknown'


def test_private_new_pages_and_images_require_login(tmp_path):
    settings = Settings(_env_file=None, database_url='sqlite://', artifact_dir=str(tmp_path),
                        auth_enabled=True, auth_store_path=str(tmp_path / 'auth.sqlite3'))
    app = create_app(settings)
    with TestClient(app) as value:
        assert value.get('/api/diecast/minigt').status_code == 401
        assert value.get('/api/diecast/images/' + 'a' * 64).status_code == 401
        assert value.get('/preview/diecast.html', headers={'Sec-Fetch-Dest': 'document'}, follow_redirects=False).status_code == 303


def test_clear_photos_match_only_reviewed_model_and_variant(tmp_path):
    from backend.app.tomica_clear_photos import records, enrich
    from backend.app.tomica_mall_media import media_directories
    identity, record = next(iter(records().items()))
    settings = Settings(_env_file=None, artifact_dir=str(tmp_path))
    row = dict(id=identity, **{k: record[k] for k in ['series', 'number', 'generation']},
               source_image_url='http://tomica.minibird.jp/t-tomica/number/tomica%20collection2%20537.jpg',
               variants=[{'variant_code': '10-2-21'}, {'variant_code': '10-2-28', 'image_url': 'unchanged'}])
    assert enrich(deepcopy(row), settings)['clear_gallery'] == []
    target = media_directories(settings)[0]
    target.mkdir(parents=True)
    (target / (record['images'][0]['sha256'] + '.image')).write_bytes(b'fixture')
    result = enrich(deepcopy(row), settings)
    assert len(result['clear_gallery']) == 1 and result['image_url'].startswith('/api/tomica-mall-images/')
    assert result['variants'][0]['image_url'] == result['image_url']
    assert result['variants'][1]['image_url'] == 'unchanged'
    assert 'clear_gallery' not in enrich(dict(row, generation='1'), settings)


def test_chinese_and_compound_search_finds_exact_regional_exclusive(client):
    store = client.app.state.diecast
    row = deepcopy(next(iter(store.rows.values())))
    row.update(id='minigt-1819', source_key='1819', sku='MGT00951', brand='Toyota',
               name='Toyota GR Supra KUHL 2021 D1GP EVANGELION RACING', edition='地区限定')
    store.rows[row['id']] = row
    unrelated = dict(row, id='minigt-evans', sku='MGT99999', name='Toyota Rally Elfyn Evans')
    store.rows[unrelated['id']] = unrelated
    for query in ['951', 'EVA', '新世纪福音战士', '新世紀福音戰士', '丰田 Supra', '951 EVA', '丰田 951 新世纪福音战士']:
        result = client.get('/api/diecast/minigt', params={'q': query}).json()
        assert [r['id'] for r in result['items']] == ['minigt-1819']
        assert result['items'][0]['name'] == row['name']
    assert client.get('/api/diecast/minigt', params={'q': '951 EVA', 'edition': '地区限定', 'brand': 'Toyota'}).json()['total'] == 1
    assert client.get('/api/diecast/minigt', params={'q': '951 EVA', 'brand': 'Nissan'}).json()['total'] == 0
    assert client.get('/api/diecast/minigt', params={'q': '951 Nissan'}).json()['total'] == 0


def test_cached_mini_gallery_never_overwrites_manufacturer_with_category(client):
    import json
    store = client.app.state.diecast
    for label in ['Full Collection', 'Regional Exclusive Items', 'Limited Edition']:
        value = {'brand': label, 'gallery_urls': ['https://minigt.tsm-models.com/upload/cached-detail.jpg'],
                 'detail_collected': True}
        (store.directory / 'minigt-0.json').write_text(json.dumps(value), encoding='utf-8')
        restored = diecast.DiecastCache(client.app.state.settings).rows['minigt-0']
        assert restored['brand'] == 'Nissan'
        assert restored['gallery_urls'] == value['gallery_urls']
