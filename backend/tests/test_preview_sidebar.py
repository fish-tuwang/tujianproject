from bs4 import BeautifulSoup
from fastapi.testclient import TestClient
import pytest

from backend.app.config import Settings
from backend.app.main import create_app
from backend.app.preview import NAMES, render_sidebar


@pytest.mark.parametrize('page,kind', [('index.html', 'tomica'), ('index.html', 'pokemon'),
                                      ('gunpla.html', 'gunpla'), *[('diecast.html', k) for k in
                                      ['minigt', 'bburago', 'hotwheels', 'autoart']]])
def test_first_document_contains_complete_branded_sidebar_without_javascript(tmp_path, page, kind):
    app = create_app(Settings(_env_file=None, database_url='sqlite://', auth_enabled=False,
                              artifact_dir=str(tmp_path)))
    with TestClient(app) as client:
        response = client.get('/preview/' + page + '?catalog=' + kind)
    assert response.status_code == 200
    soup = BeautifulSoup(response.text, 'html.parser')
    links = soup.select('.sidebar nav .nav-item')
    assert len(links) == 7
    assert len(soup.select('.sidebar nav .nav-item.active')) == 1
    assert soup.select_one('.sidebar nav .active img')['data-catalog-icon'] == kind
    assert {link.select_one('img')['data-catalog-icon'] for link in links} == set(NAMES)
    assert soup.select_one('.brand-icon img')['data-catalog-icon'] == kind
    assert soup.select_one('link[href*="catalog-branding.css"]')
    assert soup.body['data-catalog'] == kind
    assert response.headers['cache-control'] == 'private, no-store'


def test_sidebar_preserves_private_template_fields_and_invalidates_when_file_changes(tmp_path):
    path = tmp_path / 'index.html'
    template = '<html><head><title>Private</title><link href="theme.css?v=mac" rel="stylesheet"></head><body><aside class="sidebar"><span class="brand-icon">x</span><nav><a class="nav-item" data-kind="tomica"><span class="nav-icon">x</span>Car</a></nav><a id="private-panel">Tools</a></aside><nav id="series-index">custom</nav><script src="app.js?v=mac"></script></body></html>'
    path.write_text(template, encoding='utf-8')
    def render():
        stat = path.stat()
        return render_sidebar(str(path), stat.st_mtime_ns, stat.st_size, 'tomica')
    result = BeautifulSoup(render(), 'html.parser')
    assert result.select_one('#private-panel').text == 'Tools'
    assert result.select_one('#series-index').text == 'custom'
    assert result.select_one('script[src]')['src'] == 'app.js?v=mac&images=20261203-images1'
    assert result.select_one('link')['href'] == 'theme.css?v=mac'
    path.write_text(template.replace('custom', 'updated-custom'), encoding='utf-8')
    assert 'updated-custom' in render()
