from backend.app.sources.diecast import mini_listing, mini_detail, shopify_products, published_fields


def product(title, **overrides):
    return dict(id=1, title=title, handle='model', tags=['Category: Vehicles'], vendor='Bburago',
                body_html='<p>Die-cast model in 1:64 scale</p>',
                variants=[dict(sku='SKU-01', price='15.00', available=True)],
                images=[dict(src='https://cdn.shopify.com/s/files/1/car.jpg')], **overrides)


def test_shopify_preserves_original_and_does_not_invent_release_year():
    rows = shopify_products({'products': [product('2020 Chevrolet Corvette 1:43')]}, 'bburago')
    assert rows[0]['release_year'] is None
    assert rows[0]['brand'] == 'Chevrolet'
    assert rows[0]['scale'] == '1:43'
    assert rows[0]['gallery_urls'] == ['https://cdn.shopify.com/s/files/1/car.jpg']
    assert rows[0]['currency'] == 'EUR'
    rows = shopify_products({'products': [product('2022 Hot Wheels Car Culture Mix')]}, 'hotwheels')
    assert rows[0]['release_year'] == 2022
    assert rows[0]['series'] == 'Car Culture'


def test_hotwheels_official_listing_date_does_not_become_vehicle_or_release_year():
    value = product('Hot Wheels Premium 2025 BMW M5', published_at='2026-11-20T11:00:02-06:00')
    row = shopify_products({'products': [value]}, 'hotwheels')[0]
    assert row['published_year'] == 2026 and row['published_date'] == '2026-11-20'
    assert row['release_year'] is None and row['release_date'] is None
    for stamp in [None, '', 'wrong', '2026-11-20T11:00:02']:
        assert published_fields({'published_at': stamp})['published_year'] is None
    assert published_fields({'published_at': '2026-01-01T00:00:00Z'})['published_year'] == 2026


def test_excludes_accessories_rc_and_merch_but_keeps_car_sets():
    names = ['Hot Wheels R/C Cybertruck', 'Hot Wheels RLC Exclusive Real Riders Wheels Pack – Set 4',
             'Hot Wheels Die Cast T-Shirt', 'Hot Wheels Star Wars Starships A', 'Kaido House BBS Tent V2']
    assert shopify_products({'products': [product(n) for n in names]}, 'hotwheels') == []
    for name in ['Hot Wheels Premium 5-Pack', 'Model Kit Ferrari 1:24 with Helmet and Display Base']:
        assert shopify_products({'products': [product(name)]}, 'hotwheels')


def test_mini_uses_exact_id_sku_and_detail_gallery_not_related_products():
    html = '''<div class="pd-list-in"><img src="upload/car.jpg"><a class="h6" href="index.php?action=product-detail&id=42">Nissan Skyline R32</a><p>MGT0042</p><a>Released</a></div>
    <a class="cdp_i" href="index.php?action=product-list&p=12">12</a>'''
    rows, pages = mini_listing(html)
    assert pages == 12 and rows[0]['id'] == 'minigt-42'
    assert rows[0]['sku'] == 'MGT0042' and rows[0]['brand'] == 'Nissan'
    assert rows[0]['cover_url'] == 'https://minigt.tsm-models.com/upload/car.jpg'
    detail = mini_detail('''<div class="info-list"><li>Scale<span>1:64</span></li><li>Marque<span>Nissan</span></li></div>
    <div class="pro_wrap-d"><img src="upload/real.jpg"></div><div class="related"><img src="wrong.jpg"></div>''')
    assert detail['gallery_urls'] == ['https://minigt.tsm-models.com/upload/real.jpg']
    assert detail['brand'] == 'Nissan'


def test_bburago_listing_date_is_preserved_separately():
    row = shopify_products({'products': [product('1967 Ferrari', published_at='2025-01-02T00:30:00+01:00')]}, 'bburago')[0]
    assert row['published_year'] == 2025 and row['published_date'] == '2025-01-02'
    assert row['release_year'] is None


def test_mini_pagination_ignores_unconditional_next_link():
    _, pages = mini_listing('<a class="cdp_i" href="?p=0">prev</a><a class="cdp_i" href="?p=1">1</a><a class="cdp_i" href="?p=2">next</a>')
    assert pages == 1


def test_mini_collection_label_is_not_a_car_manufacturer():
    for label in ['Full Collection', 'Regional Exclusive Items', 'Limited Edition']:
        data = mini_detail('<ul class="info-list"><li>Marque<span>' + label + '</span></li></ul>')
        assert data['brand'] is None


def test_mini_category_discovery_includes_new_collaborations_and_excludes_non_cars():
    from scripts.collect_minigt import categories
    import pytest
    links = ''.join(f'<a href="index.php?action=product-list&b_id={key}">{name}</a>' for key, name in
                    [(13, 'Full Collection'), (5, 'Regional Exclusive Items'), (23, 'Limited Edition'),
                     (21, 'KAIDOHOUSE x MINI GT'), (34, 'MINI GT Set'), (999, 'New Collaboration'),
                     (11, 'Accessories'), (70, 'QubeCarz')])
    assert set(categories(links)) == {13, 5, 23, 21, 34, 999}
    with pytest.raises(ValueError):
        categories(links.replace('b_id=5', 'b_id=555'))


def test_mini_car_categories_do_not_import_accessory_skus():
    html = '<div class="pd-list-in"><img src="upload/stand.jpg"><a class="h6" href="?action=product-detail&amp;id=177">5-inch Display Turntable</a><p>MGTAC14</p></div>'
    assert mini_listing(html)[0] == []
    assert len(mini_listing(html.replace('MGTAC14', 'MGTS0014').replace('Display Turntable', 'Car Set'))[0]) == 1
