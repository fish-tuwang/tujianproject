import pytest

from backend.app.sources.autoart import parse_products
from backend.app.diecast import valid_url


def product():
    return {'id': 1, 'sku': '79216', 'name': 'Lamborghini SC18 (Grey)',
            'permalink': 'https://autoartmodels.de/model/79216/',
            'categories': [{'slug': 'scale-1-18', 'link': 'https://autoartmodels.de/catalog/modelcars/scale-1-18/'}],
            'attributes': [{'name': 'AUTOart ID', 'terms': [{'name': '79216'}]},
                           {'name': 'Brand', 'terms': [{'name': 'Lamborghini'}]},
                           {'name': 'Scale', 'terms': [{'name': '1/18'}]},
                           {'name': 'Availability', 'terms': [{'name': 'Sold Out'}]}],
            'images': [{'src': 'https://autoartmodels.de/wp-content/uploads/2020/12/79216a-scaled.jpg',
                        'thumbnail': 'https://autoartmodels.de/wp-content/uploads/2020/12/79216a-392x221.jpg'},
                       {'src': 'https://autoartmodels.de/wp-content/uploads/2020/12/79216b-scaled.jpg'}],
            'description': '', 'prices': {'price': '0', 'currency_minor_unit': 2, 'currency_code': 'EUR'},
            'price_html': ''}


def test_exact_identity_thumbnail_and_complete_original_gallery():
    row = parse_products([product()])[0]
    assert row['id'] == 'autoart-79216' and row['sku'] == '79216'
    assert row['brand'] == 'Lamborghini' and row['scale'] == '1:18'
    assert row['cover_url'].endswith('-392x221.jpg')
    assert len(row['gallery_urls']) == 2 and row['gallery_urls'][0].endswith('a-scaled.jpg')
    assert row['status'] == '售罄'
    assert row['release_year'] is row['release_date'] is row['material'] is row['price'] is None


def test_keep_announced_cars_without_photos_and_never_use_official_placeholder():
    value = product()
    value['images'] = [{'src': 'https://autoartmodels.de/wp-content/uploads/2020/04/No-image-available-1.jpg'}]
    row = parse_products([value])[0]
    assert row['gallery_urls'] == [] and row['cover_url'] is None


def test_accessory_and_design_are_excluded_but_sold_out_cars_are_kept():
    for category in ['accessory', 'design']:
        value = product()
        value['categories'] = [{'slug': category, 'link': 'https://autoartmodels.de/catalog/' + category + '/'}]
        assert parse_products([value]) == []
    value = product()
    value['categories'] = [{'slug': 'sold-out-modelcars', 'link': 'https://autoartmodels.de/catalog/modelcars/sold-out-modelcars/'}]
    assert parse_products([value])


@pytest.mark.parametrize('description,expected', [('Composite body with die-cast interior', 'Composite 复合材质'),
                                                ('Die-cast metal body', '合金车身'), ('Diecast body', '合金车身'),
                                                ('Die-cast interior', None)])
def test_material_only_from_explicit_body_description(description, expected):
    value = product()
    value['description'] = description
    assert parse_products([value])[0]['material'] == expected


def test_public_slug_and_multiple_identifier_terms_still_bind_to_sku():
    value = product()
    value['permalink'] = 'https://autoartmodels.de/model/lamborghini-sc18-grey/'
    value['attributes'][0]['terms'].append({'name': '79217'})
    assert parse_products([value])[0]['id'] == 'autoart-79216'
    value['attributes'][0]['terms'] = [{'name': 'wrong'}]
    with pytest.raises(ValueError):
        parse_products([value])
    assert valid_url('https://autoartmodels.de/wp-content/uploads/2020/12/79216a.jpg')
    assert not valid_url('https://autoartmodels.de.evil.test/wp-content/uploads/a.jpg')
    assert not valid_url('https://autoartmodels.de/wp-json/secret')


def test_publication_metadata_matches_exact_product_and_keeps_release_date_unknown():
    publication = {'id': 1, 'link': product()['permalink'],
                   'date': '2026-01-01T00:30:00', 'date_gmt': '2025-12-31T23:30:00'}
    row = parse_products([product()], [publication])[0]
    assert row['published_at'] == '2026-01-01T00:30:00+01:00'
    assert row['published_date'] == '2026-01-01' and row['published_year'] == 2026
    assert row['release_year'] is row['release_date'] is None
    publication['link'] += 'wrong'
    assert 'published_year' not in parse_products([product()], [publication])[0]
    publication['link'] = product()['permalink']
    publication['date_gmt'] = 'invalid'
    assert parse_products([product()], [publication])[0]['published_year'] is None
