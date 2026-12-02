from io import BytesIO

from fastapi import Request
from fastapi.responses import FileResponse, Response
from PIL import Image
import pytest

from backend.app import gunpla_images
from backend.tests.test_auth import auth_client, signin, CLIENT


def picture():
    output = BytesIO()
    Image.new('RGB', (2400, 1200), 'orange').save(output, 'PNG')
    return output.getvalue()


def add_image_route(client, url, endpoint):
    client.app.add_api_route(url, endpoint)
    client.app.router.routes.insert(0, client.app.router.routes.pop())


@pytest.mark.parametrize('prefix', [
    '/api/reference-images/', '/api/gunpla/dalong-images/',
    '/api/tomica/official-images/', '/api/tomica-mall-images/',
    '/api/tomica-news/images/', '/api/diecast/images/',
])
def test_all_image_routes_resize_revalidate_and_require_login(auth_client, tmp_path, prefix):
    source = tmp_path / 'original.png'
    body = picture()
    source.write_bytes(body)
    url = prefix + 'fixture'
    add_image_route(auth_client, url, lambda: FileResponse(source, media_type='image/png'))
    assert auth_client.get(url + '?width=480').status_code == 401
    assert signin(auth_client).status_code == 200
    original = auth_client.get(url)
    assert original.content == body
    display = auth_client.get(url + '?width=480', headers={'If-None-Match': original.headers['etag']})
    assert display.status_code == 200 and display.headers['content-type'] == 'image/webp'
    with Image.open(BytesIO(display.content)) as image:
        assert image.size == (480, 240)
    assert len(display.content) < len(body) and source.read_bytes() == body
    assert display.headers['cache-control'] == 'private, no-cache, must-revalidate'
    assert 'Cookie' in display.headers['vary']
    etag = display.headers['etag']
    unchanged = auth_client.get(url + '?width=480', headers={'If-None-Match': '"other", W/' + etag})
    assert unchanged.status_code == 304 and unchanged.content == b''
    assert unchanged.headers['etag'] == etag
    assert auth_client.get(url, headers={'If-None-Match': original.headers['etag']}).status_code == 304
    other = auth_client.get(url + '?width=160', headers={'If-None-Match': etag})
    assert other.status_code == 200 and other.headers['etag'] != etag
    assert auth_client.post('/api/auth/logout', headers=CLIENT, json={}).status_code == 200
    assert auth_client.get(url + '?width=480', headers={'If-None-Match': etag}).status_code == 401


def test_original_conditional_handler_cannot_validate_a_different_size(auth_client):
    body = picture()
    def source(request: Request):
        headers = {'ETag': '"original-image"'}
        if request.headers.get('if-none-match') == headers['ETag']:
            return Response(status_code=304, headers=headers)
        return Response(body, media_type='image/png', headers=headers)
    url = '/api/diecast/images/conditional'
    add_image_route(auth_client, url, source)
    signin(auth_client)
    display = auth_client.get(url + '?width=960', headers={'If-None-Match': '"original-image"'})
    assert display.status_code == 200 and display.headers['content-type'] == 'image/webp'
    for width in ['0', '320', '4000', 'bad', '']:
        assert auth_client.get(url + '?width=' + width).status_code == 422
    assert auth_client.get('/api/auth/me?width=bad').status_code == 200


def test_animated_images_keep_all_frames(auth_client, tmp_path):
    output = BytesIO()
    first = Image.new('RGB', (20, 20), 'red')
    first.save(output, 'GIF', save_all=True, append_images=[Image.new('RGB', (20, 20), 'blue')], duration=100, loop=0)
    body = output.getvalue()
    source = tmp_path / 'animated.gif'
    source.write_bytes(body)
    url = '/api/reference-images/animated'
    add_image_route(auth_client, url, lambda: FileResponse(source, media_type='image/gif'))
    signin(auth_client)
    response = auth_client.get(url + '?width=480')
    assert response.status_code == 200 and response.content == body
    assert response.headers['content-type'] == 'image/gif'
    with Image.open(BytesIO(response.content)) as image:
        assert image.n_frames == 2


def test_display_cache_failure_and_range_requests_keep_original(auth_client, tmp_path, monkeypatch):
    source = tmp_path / 'original.png'
    body = picture()
    source.write_bytes(body)
    url = '/api/tomica-mall-images/fallback'
    add_image_route(auth_client, url, lambda: FileResponse(source, media_type='image/png'))
    signin(auth_client)
    def unavailable(*args):
        raise OSError('fixture cache unavailable')
    monkeypatch.setattr(gunpla_images, 'display_preview', unavailable)
    response = auth_client.get(url + '?width=480')
    assert response.status_code == 200 and response.content == body
    assert response.headers['content-type'] == 'image/png'
    partial = auth_client.get(url + '?width=480', headers={'Range': 'bytes=0-9'})
    assert partial.status_code == 206 and partial.content == body[:10]
    assert source.read_bytes() == body
