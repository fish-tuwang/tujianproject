"""Display derivatives and conditional delivery for catalogue image responses."""
import hashlib
from functools import partial
from pathlib import Path

import anyio
from fastapi.responses import JSONResponse, Response
from PIL import Image

from .config import ROOT

IMAGE_PATHS = ('/api/reference-images/', '/api/gunpla/dalong-images/',
               '/api/tomica/official-images/', '/api/tomica-mall-images/',
               '/api/tomica-news/images/', '/api/diecast/images/')
WIDTHS = {'160', '480', '960'}
MAX_DISPLAY_BYTES = 20 * 1024 * 1024


def matches_etag(value, etag):
    return bool(etag and any(tag.strip().removeprefix('W/') in {etag, '*'}
                             for tag in value.split(',')))


def derivative(body, width, settings):
    from .gunpla_images import display_preview
    directory = Path(settings.artifact_dir)
    if not directory.is_absolute():
        directory = ROOT / directory
    try:
        data = display_preview(body, width, directory.parent / 'image-previews')
    except (OSError, ValueError, Image.DecompressionBombError):
        return body, None
    return data, 'image/webp'


async def optimize_response(request, response, conditional):
    if response.status_code not in {200, 304}:
        return response
    mime = response.headers.get('content-type', '').split(';')[0]
    known_image = request.url.path.startswith(IMAGE_PATHS)
    if not mime.startswith('image/') and not (response.status_code == 304 and known_image):
        return response
    width = request.query_params.get('width')
    if width is not None and width not in WIDTHS:
        return JSONResponse({'code': 'INVALID_PARAMETERS', 'message': '展示图片尺寸不支持'}, status_code=422)
    if (response.status_code == 200 and width is not None
            and not request.url.path.endswith('/display') and not response.headers.get('content-encoding')):
        length = response.headers.get('content-length')
        if length is None or int(length) <= MAX_DISPLAY_BYTES:
            limiter = request.app.state.preview_limiter
            async with limiter:
                body = b''.join([chunk async for chunk in response.body_iterator])
                if len(body) <= MAX_DISPLAY_BYTES:
                    body, display_mime = await anyio.to_thread.run_sync(
                        partial(derivative, body, int(width), request.app.state.settings))
                    mime = display_mime or mime
                headers = dict(response.headers)
                headers.pop('content-length', None)
                headers.pop('content-type', None)
                headers['etag'] = '"' + hashlib.sha256(body).hexdigest() + '"'
                response = Response(body, media_type=mime, headers=headers)
    if known_image:
        response.headers['X-Catalog-Image'] = '1'
    response.headers['Cache-Control'] = 'private, no-cache, must-revalidate'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    vary = response.headers.get('vary', '')
    response.headers['Vary'] = ', '.join(filter(None, [vary, 'Cookie', 'Authorization']))
    if matches_etag(conditional, response.headers.get('etag')):
        headers = dict(response.headers)
        headers.pop('content-length', None)
        return Response(status_code=304, headers=headers)
    return response


def install_image_delivery(app):
    @app.middleware('http')
    async def images(request, call_next):
        if request.method != 'GET' or not request.url.path.startswith('/api/'):
            return await call_next(request)
        conditional = request.headers.get('if-none-match', '')
        if 'width' in request.query_params:
            # An original's ETag cannot validate a different display representation.
            request.scope['headers'] = [(key, value) for key, value in request.scope['headers']
                                        if key not in {b'if-none-match', b'if-modified-since'}]
        response = await call_next(request)
        return await optimize_response(request, response, conditional)
