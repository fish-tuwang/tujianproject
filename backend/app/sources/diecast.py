"""Public manufacturer catalog parsers; a web publication date is not a release date."""
import re
from datetime import datetime
from urllib.parse import parse_qs, urljoin, urlsplit

from bs4 import BeautifulSoup

MINI = 'https://minigt.tsm-models.com/'
BRANDS = ['Mercedes-Benz', 'Mercedes-AMG', 'Aston Martin', 'Alfa Romeo', 'Land Rover',
          'Range Rover', 'Red Bull', 'Volkswagen', 'Lamborghini', 'Chevrolet', 'Porsche',
          'McLaren', 'Ferrari', 'Nissan', 'Toyota', 'Honda', 'Acura', 'Isuzu', 'Mazda',
          'Subaru', 'BMW', 'Audi', 'Ford', 'Dodge', 'Ducati', 'Bugatti', 'Pagani',
          'Bentley', 'Cadillac', 'Lancia', 'Jaguar', 'Hyundai', 'Lincoln', 'Lotus',
          'Shelby', 'Fiat', 'Abarth', 'RUF', 'Western Star', 'Scania']
EXCLUDE = re.compile(r'\b(?:r/c|r\/c|remote.control|rc\s|track\s*set|track\s*builder|'
                     r'kar keepers|wheels pack|wheel pack|display case only|display stand only|'
                     r'tent|figurines?|figure set|t.shirt|shirt|hoodie|jacket|cap|hat|'
                     r'poster|print|pin|keychain|key chain|membership|skate|starships?|'
                     r'brick shop|lego|qubecarz|accessories|diorama only)\b', re.I)


def brand_name(name):
    return next((b for b in BRANDS if re.search(r'(?<!\w)' + re.escape(b) + r'(?!\w)', name, re.I)), None)


def scale_value(value):
    match = re.search(r'\b1\s*[:/]\s*(\d{1,3})\b', value)
    return '1:' + match[1] if match else None


def published_fields(product):
    """Keep the official listing timestamp separate from toy and vehicle model years."""
    stamp = product.get('published_at')
    try:
        date = datetime.fromisoformat(stamp.replace('Z', '+00:00'))
        if date.tzinfo is None:
            raise ValueError('Listing timestamp requires an explicit timezone')
    except (AttributeError, TypeError, ValueError):
        return {'published_at': None, 'published_date': None, 'published_year': None}
    return {'published_at': stamp, 'published_date': date.date().isoformat(), 'published_year': date.year}


def mini_listing(html):
    soup = BeautifulSoup(html, 'html.parser')
    rows = []
    for box in soup.select('.pd-list-in'):
        link = box.select_one('a.h6[href*="product-detail"]')
        image = box.select_one('img[src]')
        code = box.select_one('p')
        if not link or not image or not code:
            continue
        name = link.get_text(' ', strip=True)
        if code.get_text(strip=True).upper().startswith('MGTAC') or EXCLUDE.search(name):
            continue
        key = parse_qs(urlsplit(link['href']).query)['id'][0]
        rows.append({'id': 'minigt-' + key, 'source_key': key, 'catalog': 'minigt',
                     'name': name, 'sku': code.get_text(strip=True), 'brand': brand_name(name),
                     'scale': '1:64', 'series': 'KAIDO HOUSE' if code.get_text().startswith('KH') else 'MINI GT',
                     'edition': '限定款' if re.search(r'exclusive|limited', name, re.I) else '未标注',
                     'release_year': None, 'release_date': None, 'price': None, 'currency': None,
                     'status': '预订' if 'Pre-Order' in box.get_text() else '已发布',
                     'source_url': urljoin(MINI, 'index.php?action=product-detail&id=' + key),
                     'cover_url': urljoin(MINI, image['src']),
                     'gallery_urls': [urljoin(MINI, image['src'])], 'detail_collected': False})
    pages = [int(parse_qs(urlsplit(a['href']).query).get('p', ['0'])[0])
             for a in soup.select('a.cdp_i[href]') if a.get_text(strip=True).isdigit()]
    return rows, max(pages, default=1)


def mini_detail(html):
    soup = BeautifulSoup(html, 'html.parser')
    fields = {}
    for li in soup.select('.info-list li'):
        span = li.select_one('span')
        if span:
            key = li.get_text(' ', strip=True).removesuffix(span.get_text(' ', strip=True)).strip()
            fields[key] = span.get_text(' ', strip=True)
    gallery = list(dict.fromkeys(urljoin(MINI, img['src']) for img in soup.select('.pro_wrap-d img[src]')))
    return {'gallery_urls': gallery, 'brand': brand_name(fields.get('Marque') or ''),
            'scale': scale_value(fields.get('Scale', '')), 'detail_collected': True}


def shopify_products(document, catalog):
    rows = []
    for product in document['products']:
        name = product['title'].strip()
        tags = ' '.join(product.get('tags', []))
        if EXCLUDE.search(name):
            continue
        if catalog == 'hotwheels' and not ('Category: Vehicles' in tags or 'rel-lnk-cars' in tags):
            continue
        if catalog == 'bburago' and 'maisto' in product.get('vendor', '').casefold():
            continue
        gallery = list(dict.fromkeys(i['src'] for i in product.get('images', []) if i.get('src')))
        if not gallery:
            continue
        variants = product.get('variants', [])
        body = BeautifulSoup(product.get('body_html') or '', 'html.parser').get_text(' ', strip=True)
        # Only explicitly labelled catalogue years, never a vehicle model year.
        year = re.match(r'^(20\d{2}) (?:Hot Wheels|Premium Collector)', name)
        price = variants[0].get('price') if variants else None
        limited = re.search(r'exclusive|limited|esclusiv|rlc|special edition', name, re.I)
        series = next((s for s in ['RLC', 'Elite 64', 'Car Culture', 'Boulevard', 'Pop Culture',
                                  'Team Transport', 'Premium', 'Formula 1', 'Model Kit', 'Race & Play']
                       if s.casefold() in (name + ' ' + tags).casefold()), '常规系列')
        key = str(product['id'])
        rows.append({'id': catalog + '-' + key, 'source_key': key, 'catalog': catalog,
                     'name': name, 'sku': ', '.join(dict.fromkeys(v['sku'] for v in variants if v.get('sku'))),
                     'brand': brand_name(name), 'scale': scale_value(name + ' ' + body),
                     'series': series, 'edition': '限定款' if limited else '普通款',
                     'release_year': int(year[1]) if year else None, 'release_date': None,
                     'price': price, 'currency': 'EUR' if catalog == 'bburago' else 'USD',
                     'status': '可购买' if any(v.get('available') for v in variants) else '暂不可购买',
                     'source_url': ('https://www.bburago.com/en-nl/products/' if catalog == 'bburago'
                                    else 'https://creations.mattel.com/products/') + product['handle'],
                     'description': body[:12000], 'gallery_urls': gallery, 'detail_collected': True})
        if catalog in {'hotwheels', 'bburago'}:
            rows[-1].update(published_fields(product))
    return rows
