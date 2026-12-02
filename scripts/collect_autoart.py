"""Collect the public AUTOart modelcars tree without replacing other brand snapshots."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import time

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.sources.autoart import API, PUBLICATIONS_API, parse_products


def collect(cache, output):
    cache.mkdir(parents=True, exist_ok=True)
    products, pages, source_total, page = [], None, None, 1
    seen = set()
    with httpx.Client(timeout=30, follow_redirects=False, headers={'User-Agent': 'LittleAtlasCatalog/1.0'}) as client:
        while pages is None or page <= pages:
            raw = cache / f'products-{page}.json'
            meta = cache / 'pagination.json'
            if raw.exists() and meta.exists():
                pagination = json.loads(meta.read_text(encoding='utf-8'))
                source_total, pages = pagination['total'], pagination['pages']
                rows = json.loads(raw.read_text(encoding='utf-8'))
            else:
                for attempt in range(3):
                    try:
                        response = client.get(API, params={'per_page': 100, 'page': page})
                        response.raise_for_status()
                        rows = response.json()
                        source_total, pages = int(response.headers['X-WP-Total']), int(response.headers['X-WP-TotalPages'])
                        raw.write_text(response.text, encoding='utf-8')
                        meta.write_text(json.dumps({'total': source_total, 'pages': pages}), encoding='utf-8')
                        break
                    except (httpx.HTTPError, ValueError):
                        if attempt == 2:
                            raise
                        time.sleep(3 * (attempt + 1))
                time.sleep(2)
            identities = {p['id'] for p in rows}
            if not rows or len(identities) != len(rows) or identities & seen:
                raise ValueError('Unexpected or repeated AUTOart pagination')
            seen.update(identities)
            products.extend(rows)
            print('AUTOART_PAGE', page, '/', pages, 'products', len(products), flush=True)
            page += 1
    if len(products) != source_total:
        raise ValueError('AUTOart source changed during collection; rerun in a fresh cache')
    publications = []
    with httpx.Client(timeout=30, follow_redirects=False, headers={'User-Agent': 'LittleAtlasCatalog/1.0'}) as client:
        page, pages = 1, 1
        while page <= pages:
            raw = cache / f'publications-{page}.json'
            if raw.exists():
                document = json.loads(raw.read_text(encoding='utf-8'))
            else:
                response = client.get(PUBLICATIONS_API, params={'per_page': 100, 'page': page,
                                                               '_fields': 'id,link,date,date_gmt'})
                response.raise_for_status()
                document = {'pages': int(response.headers['X-WP-TotalPages']), 'items': response.json()}
                raw.write_text(json.dumps(document), encoding='utf-8')
                time.sleep(2)
            pages = document['pages']
            publications.extend(document['items'])
            page += 1
    if len({p['id'] for p in publications}) != len(publications):
        raise ValueError('Repeated AUTOart publication pagination')
    items = parse_products(products, publications)
    if any(not r.get('published_year') for r in items):
        raise ValueError('Missing AUTOart publication metadata; retain the previous snapshot')
    if len({r['id'] for r in items}) != len(items):
        raise ValueError('Conflicting AUTOart SKUs')
    collected = datetime.now(timezone.utc).isoformat()
    document = {'schema_version': 1, 'collected_at': collected, 'items': items,
                'coverage': {'autoart': {'scope': 'AUTOart 欧洲官网车型目录（包含在售、售罄和预告；不代表历年完整档案）',
                                         'year_basis': 'official_published_at', 'source_products': source_total, 'excluded_non_cars': source_total - len(items),
                                         'pages': pages, 'models': len(items), 'detail_galleries': sum(bool(i['gallery_urls']) for i in items),
                                         'without_official_images': sum(not i['gallery_urls'] for i in items), 'collected_at': collected}}}
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.tmp')
    temporary.write_text(json.dumps(document, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    temporary.replace(output)
    print('AUTOART_COLLECTED', json.dumps(document['coverage'], ensure_ascii=True), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True, help='Fresh directory per crawl; existing files resume this crawl')
    parser.add_argument('--output', type=Path, default=Path('backend/data/autoart-catalog.json'))
    args = parser.parse_args()
    collect(args.cache, args.output)
