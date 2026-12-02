"""Apply newest-first browsing while preserving the installed Mac catalogue filters."""
import base64
import json

from .repository import CatalogError


def newest_tomica(repo, query):
    if query.cursor:
        try:
            key = json.loads(base64.urlsafe_b64decode(query.cursor))['sort_key']
            if not isinstance(key, list) or len(key) != 3 or not isinstance(key[0], bool):
                raise ValueError('old ordering cursor')
        except (ValueError, TypeError, KeyError):
            raise CatalogError('INVALID_CURSOR', '分页顺序已更新，请重新加载') from None
    original_page = repo._page

    def ordered_page(rows, current_query, source, sort):
        if source == 'tomica':
            sort = lambda row: (row['release_year'] is None, -(row['release_year'] or 0), row['id'])
        return original_page(rows, current_query, source, sort)

    repo._page = ordered_page
    try:
        return repo.list_tomica(query)
    finally:
        repo._page = original_page
