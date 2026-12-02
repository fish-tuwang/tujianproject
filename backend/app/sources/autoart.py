"""AUTOart Europe's public WooCommerce catalogue, including sold-out and announced cars."""
from decimal import Decimal
from datetime import datetime, timezone
import html
import re
from urllib.parse import urlsplit

from bs4 import BeautifulSoup

from .diecast import brand_name, scale_value, published_fields

ORIGIN = 'https://autoartmodels.de'
API = ORIGIN + '/wp-json/wc/store/v1/products'


PUBLICATIONS_API = ORIGIN + '/wp-json/wp/v2/product'


def publication_fields(publication):
    """Use WordPress publication metadata, never image upload directory dates."""
    try:
        local = datetime.fromisoformat(publication['date'])
        utc = datetime.fromisoformat(publication['date_gmt'])
        if local.tzinfo is not None or utc.tzinfo is not None:
            raise ValueError('Expected WordPress local and UTC wall times')
        stamp = local.replace(tzinfo=timezone(local - utc)).isoformat()
    except (KeyError, TypeError, ValueError):
        stamp = None
    return published_fields({'published_at': stamp})


def parse_products(products, publications=()):
    dates = {p['id']: p for p in publications}
    rows = []
    for product in products:
        categories = product.get('categories', [])
        # Positive membership in the official modelcars tree, never accessory/design.
        if not any(urlsplit(c.get('link', '')).path.startswith('/catalog/modelcars/') for c in categories):
            continue
        if any(c.get('slug') in {'accessory', 'design'} for c in categories):
            continue
        sku = str(product.get('sku', '')).strip()
        source = urlsplit(product['permalink'])
        if (not re.fullmatch(r'\d{5}(?:-\d{5})?', sku) or source.scheme != 'https'
                or source.netloc != 'autoartmodels.de' or not re.fullmatch(r'/model/[a-z0-9-]+/', source.path)):
            raise ValueError('AUTOart identity mismatch')
        fields = {a['name']: ', '.join(html.unescape(t['name']) for t in a.get('terms', []))
                  for a in product.get('attributes', [])}
        identifiers = {html.unescape(t['name']) for a in product.get('attributes', [])
                       if a['name'] == 'AUTOart ID' for t in a.get('terms', [])}
        if sku not in identifiers:
            raise ValueError('AUTOart SKU differs from official identifier')
        name = html.unescape(product['name']).strip()
        description = BeautifulSoup((product.get('short_description') or '') + '\n' + (product.get('description') or ''), 'html.parser').get_text(' ', strip=True)
        images = [i for i in product.get('images', []) if 'no-image' not in i.get('src', '').lower()
                  and 'placeholder' not in i.get('src', '').lower()]
        gallery = list(dict.fromkeys(i['src'] for i in images))
        cover = images[0].get('thumbnail') or images[0]['src'] if images else None
        text = ' '.join([name, description, fields.get('Material', ''), fields.get('材質', '')])
        material = None
        if re.search(r'composite|コンポジット', text, re.I):
            material = 'Composite 复合材质'
        elif re.search(r'(?:die[- ]?cast|zinc.alloy) (?:metal )?body|ダイキャストボディ', text, re.I):
            material = '合金车身'
        prices = product.get('prices') or {}
        amount = Decimal(prices.get('price') or '0') / (10 ** int(prices.get('currency_minor_unit', 2)))
        # Zero is the catalogue's hidden-price placeholder, not a free model.
        price = format(amount, 'f') if amount > 0 and product.get('price_html') else None
        availability = fields.get('Availability') or ''
        status = {'Available': '在售', 'Sold Out': '售罄', 'To be advised': '待公布',
                  'Temporarily Out of Stock': '暂时缺货', 'Last stock before sold out': '少量库存'}.get(availability, availability or '未提供')
        rows.append({'id': 'autoart-' + sku, 'catalog': 'autoart', 'source_key': sku,
                     'name': name, 'sku': sku, 'brand': fields.get('Brand') or brand_name(name),
                     'scale': scale_value(fields.get('Scale', '')), 'material': material,
                     'series': fields.get('Series') or 'AUTOart',
                     'edition': '限定款' if re.search(r'limited|exclusive', name + ' ' + description, re.I) else '未标注',
                     'release_year': None, 'release_date': None, 'price': price,
                     'currency': prices.get('currency_code') if price else None,
                     'status': status, 'source_url': product['permalink'],
                     'cover_url': cover, 'gallery_urls': gallery, 'detail_collected': True,
                     'description': description[:12000]})
        publication = dates.get(product['id'])
        if publication and publication.get('link') == product['permalink']:
            rows[-1].update(publication_fields(publication))
    return rows
