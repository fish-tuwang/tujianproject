"""Cross-check every official MINI GT car category without replacing other brands."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys
import threading
import time
from urllib.parse import parse_qs, urljoin, urlsplit

import httpx
from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.sources.diecast import MINI, mini_listing, mini_detail, brand_name


def categories(html):
    found = {}
    for link in BeautifulSoup(html, 'html.parser').select('a[href*="product-list"][href*="b_id="]'):
        url = urljoin(MINI, link['href'])
        if urlsplit(url).netloc != urlsplit(MINI).netloc:
            continue
        query = parse_qs(urlsplit(url).query)
        key = query.get('b_id', [''])[0]
        label = link.get_text(' ', strip=True)
        if key.isdecimal() and 'p' not in query and label and label not in {'Accessories', 'QubeCarz'}:
            found[int(key)] = label
    if not {13, 5, 23, 21, 34}.issubset(found):
        raise ValueError('Official category navigation changed; cannot certify coverage')
    return found


def collect(output, cache):
    cache.mkdir(parents=True, exist_ok=True)
    raw = cache / 'raw'
    raw.mkdir(exist_ok=True)
    lock, last = threading.Lock(), 0.0
    with httpx.Client(timeout=30, follow_redirects=True,
                      headers={'User-Agent': 'LittleAtlasCatalog/1.0'}) as client:
        def fetch(url):
            nonlocal last
            path = raw / (hashlib.sha256(url.encode()).hexdigest() + '.html')
            if path.exists():
                return path.read_text(encoding='utf-8')
            for attempt in range(3):
                with lock:
                    time.sleep(max(0, 2 - (time.monotonic() - last)))
                    last = time.monotonic()
                try:
                    response = client.get(url)
                    response.raise_for_status()
                    path.write_text(response.text, encoding='utf-8')
                    return response.text
                except httpx.HTTPError:
                    if attempt == 2:
                        raise
                    time.sleep(3 * (attempt + 1))

        found, memberships, indexes = {}, {}, []
        navigation = categories(fetch(MINI + 'index.php?action=product-list&b_id=13'))
        with ThreadPoolExecutor(max_workers=3) as pool:
            for category, label in navigation.items():
                base = MINI + f'index.php?action=product-list&b_id={category}'
                first, pages = mini_listing(fetch(base))
                seen = set()
                def page(number):
                    return number, first if number == 1 else mini_listing(fetch(base + f'&p={number}'))[0]
                for number, items in pool.map(page, range(1, pages + 1)):
                    ids = {r['id'] for r in items}
                    if number > 1 and (not ids or ids.issubset(seen)):
                        raise ValueError(f'Repeated or empty category {category} page {number}')
                    seen.update(ids)
                    for row in items:
                        found[row['id']] = row
                        memberships.setdefault(row['id'], set()).add(category)
                    print('MINIGT_AUDIT_PAGE', category, number, '/', pages, 'models', len(found), flush=True)
                indexes.append({'category_id': category, 'name': label, 'pages': pages, 'models': len(seen)})
        document = json.loads(output.read_text(encoding='utf-8'))
        old = {r['id']: r for r in document['items'] if r['catalog'] == 'minigt'}
        if len(found) < len(old) * .9:
            raise ValueError('Unexpected source contraction; keep previous snapshot')
        merged = dict(old)
        for identity, row in found.items():
            if identity in old:
                previous = dict(old[identity])
                previous.update({k: row[k] for k in ['name', 'sku', 'status', 'source_url']})
                if row['edition'] != '未标注':
                    previous['edition'] = row['edition']
                previous['brand'] = brand_name(row['name']) or old[identity].get('brand')
                row = previous
            member = memberships[identity]
            if 5 in member:
                row['edition'] = '地区限定'
            elif 23 in member:
                row['edition'] = '限定款'
            if identity not in old:
                detail = mini_detail(fetch(row['source_url']))
                if not detail['gallery_urls']:
                    raise ValueError('Missing official detail gallery: ' + identity)
                row.update({k: v for k, v in detail.items() if v is not None})
                row['cover_url'] = detail['gallery_urls'][0]
            merged[identity] = row
        stamp = datetime.now(timezone.utc).isoformat()
        report = {'scope': '官网当前所有汽车品牌、联名、地区限定、限定版、KAIDO HOUSE 和套装栏目逐页交叉核对（保留旧档案；不代表已下架历史款）',
                  'indexes': indexes, 'failed_pages': [], 'models': len(merged), 'source_models': len(found),
                  'new_models': len(set(found) - set(old)), 'retained_archived_models': len(set(old) - set(found)),
                  'cross_index_only_models': sum(not (member & {13, 5, 23, 21, 34}) for member in memberships.values()),
                  'detail_galleries': sum(bool(r.get('detail_collected')) for r in merged.values()), 'collected_at': stamp}
        document['items'] = [r for r in document['items'] if r['catalog'] != 'minigt'] + list(merged.values())
        document['coverage']['minigt'] = report
        document['collected_at'] = stamp
        audit = {'report': report, 'memberships': {k: sorted(v) for k, v in memberships.items()},
                 'added_ids': sorted(set(found) - set(old)), 'retained_ids': sorted(set(old) - set(found))}
        (cache / 'audit.json').write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding='utf-8')
        temporary = output.with_suffix('.tmp')
        temporary.write_text(json.dumps(document, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        temporary.replace(output)
        print('MINIGT_AUDIT_DONE', json.dumps(report, ensure_ascii=True), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True, help='Fresh directory per audit; existing pages resume it')
    parser.add_argument('--output', type=Path, default=Path('backend/data/diecast-catalog.json'))
    args = parser.parse_args()
    collect(args.output, args.cache)
