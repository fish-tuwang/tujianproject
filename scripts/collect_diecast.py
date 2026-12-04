"""Collect public manufacturer catalogues, with resumable raw pages and an atomic snapshot."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys
import time
import threading

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.sources.diecast import MINI, mini_listing, mini_detail, shopify_products
from scripts.collect_minigt import categories


def collect(output, cache, details=False):
    cache.mkdir(parents=True, exist_ok=True)
    last = {}
    pacing = threading.Lock()
    with httpx.Client(timeout=20, follow_redirects=True, limits=httpx.Limits(max_keepalive_connections=0),
                      headers={'User-Agent': 'LittleAtlasCatalog/1.0'}) as client:
        def fetch(url):
            path = cache / (hashlib.sha256(url.encode()).hexdigest() + '.txt')
            if path.exists():
                return path.read_text(encoding='utf-8')
            host = httpx.URL(url).host
            for attempt in range(3):
                with pacing:
                    time.sleep(max(0, 2 - (time.monotonic() - last.get(host, 0))))
                    last[host] = time.monotonic()
                try:
                    response = client.get(url)
                    response.raise_for_status()
                    path.write_text(response.text, encoding='utf-8')
                    return response.text
                except httpx.HTTPError:
                    if attempt == 2:
                        raise
                    time.sleep(3 * (attempt + 1))
        rows, reports = [], {}
        first, _ = mini_listing(fetch(MINI + 'index.php?action=product-list'))
        mini = {r['id']: r for r in first}
        def merge(items):
            for row in items:
                previous = mini.get(row['id'])
                if previous and row['edition'] == '未标注':
                    row['edition'] = previous['edition']
                mini[row['id']] = row
        indexes, failures = [], []
        # Follow the manufacturer's actual full-collection and special-series links.
        # Its blank b_id pagination is broken; the explicit category indexes are independent.
        for category, label in categories(fetch(MINI + 'index.php?action=product-list&b_id=13')).items():
            base = MINI + f'index.php?action=product-list&b_id={category}'
            first, pages = mini_listing(fetch(base))
            merge(first)
            category_ids = {r['id'] for r in first}
            indexes.append({'category_id': category, 'name': label, 'pages': pages})
            def listing(page):
                try:
                    html = fetch(base + f'&p={page}')
                    items, _ = mini_listing(html)
                    if not items and 'pd-list-in' not in html:
                        raise ValueError(f'Unexpected empty MINI GT page {page}')
                    return page, items, None
                except (httpx.HTTPError, ValueError) as error:
                    return page, [], type(error).__name__
            with ThreadPoolExecutor(max_workers=3) as pool:
                for page, items, error in pool.map(listing, range(2, pages + 1)):
                    if error:
                        failures.append({'category_id': category, 'page': page, 'error': error})
                    merge(items)
                    category_ids.update(r['id'] for r in items)
                    print('MINIGT_CATEGORY', category, 'PAGE', page, '/', pages, 'models', len(mini), 'error', error, flush=True)
            if category in [5, 23]:
                for identity in category_ids:
                    if category == 5 or mini[identity]['edition'] != '地区限定':
                        mini[identity]['edition'] = '地区限定' if category == 5 else '限定款'
        if failures:
            raise RuntimeError('Incomplete MINI GT crawl; retain the previous snapshot: ' + json.dumps(failures))
        if details:
            for index, row in enumerate(mini.values()):
                value = mini_detail(fetch(row['source_url']))
                if value['gallery_urls']:
                    row.update({k: v for k, v in value.items() if v is not None})
                print('MINIGT_DETAIL', index + 1, '/', len(mini), flush=True)
        rows.extend(mini.values())
        reports['minigt'] = {'scope': '官网所有汽车品牌、联名、地区限定、限定款及套装栏目', 'indexes': indexes,
                             'failed_pages': failures, 'models': len(mini), 'detail_galleries': sum(r['detail_collected'] for r in mini.values())}
        for kind, base in [('bburago', 'https://www.bburago.com/en-nl/'),
                           ('hotwheels', 'https://creations.mattel.com/collections/hot-wheels-collectors/')]:
            found, page, seen = [], 1, set()
            while True:
                document = json.loads(fetch(base + f'products.json?limit=250&page={page}'))
                products = document['products']
                if not products:
                    break
                identities = {p['id'] for p in products}
                if identities & seen:
                    raise ValueError('Source repeated pagination: ' + kind)
                seen.update(identities)
                found.extend(shopify_products(document, kind))
                print(kind.upper(), 'page', page, 'models', len(found), flush=True)
                page += 1
            rows.extend(found)
            reports[kind] = {'scope': '官网当前及归档在售目录' if kind == 'bburago' else 'Mattel 官网收藏系列目录（不代表历年基础款全量）',
                             'pages': page - 1, 'models': len(found), 'detail_galleries': len(found)}
    document = {'schema_version': 1, 'collected_at': datetime.now(timezone.utc).isoformat(),
                'coverage': reports, 'items': rows}
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.tmp')
    temporary.write_text(json.dumps(document, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    temporary.replace(output)
    print('COLLECTED', json.dumps(reports, ensure_ascii=True), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=Path('backend/data/diecast-catalog.json'))
    parser.add_argument('--cache', type=Path, required=True, help='Raw-page cache; use a fresh directory for a new crawl')
    parser.add_argument('--details', action='store_true', help='Also prefetch every MINI GT detail gallery')
    args = parser.parse_args()
    collect(args.output, args.cache, args.details)
