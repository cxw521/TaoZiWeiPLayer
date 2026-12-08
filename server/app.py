'''
Function:
    FastAPI service implementing the MKOnlinePlayer `api.php` contract,
    backed by musicdl (Netease native + QQ/Kugou/Migu/Qianqian adapters).
Author:
    Integration for cxw521/TaoZiWeiPLayer
'''
import os
import json
import logging

from fastapi import FastAPI, Request
from fastapi.responses import Response, PlainTextResponse, RedirectResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from .sources import get_source


logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger('taoziwei')

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

app = FastAPI(title='TaoZiWeiPLayer API', docs_url=None, redoc_url=None)
app.add_middleware(CORSMiddleware, allow_origins=['*'], allow_methods=['*'], allow_headers=['*'])


def _json(data, callback=None):
    """Return JSON or JSONP (matching api.php echojson behaviour)."""
    body = json.dumps(data, ensure_ascii=False)
    if callback:
        return PlainTextResponse(f'{callback}({body})', media_type='application/javascript; charset=utf-8')
    return Response(content=body, media_type='application/json; charset=utf-8')


async def _collect_params(request: Request):
    """Merge query + form params (supports both GET and POST)."""
    params = dict(request.query_params)
    if request.method == 'POST':
        try:
            raw = await request.body()
            if raw:
                # 浏览器（jQuery 字符串 data）会发送原始 UTF-8 字节，需按 UTF-8 解码
                text = raw.decode('utf-8', errors='replace')
                for pair in text.split('&'):
                    if not pair:
                        continue
                    k, _, v = pair.partition('=')
                    from urllib.parse import unquote_plus
                    params.setdefault(unquote_plus(k), unquote_plus(v))
        except Exception:
            pass
    return params


def _param(params, key, default=''):
    value = params.get(key, default)
    return value.strip() if isinstance(value, str) else value


@app.api_route('/api.php', methods=['GET', 'POST'])
async def api_php(request: Request):
    params = await _collect_params(request)
    types = _param(params, 'types')
    source = _param(params, 'source', 'netease') or 'netease'
    callback = _param(params, 'callback') or None
    logger.info('types=%s source=%s', types, source)

    try:
        src = get_source(source)
    except Exception as err:
        logger.exception('init source failed: %s', err)
        return _json({'code': 400}, callback)

    try:
        if types == 'url':
            song_id = _param(params, 'id')
            url = src.url(song_id)
            return _json({'url': url or ''}, callback)

        if types == 'pic':
            song_id = _param(params, 'id')
            return _json({'url': src.pic(song_id) or ''}, callback)

        if types == 'lyric':
            song_id = _param(params, 'id')
            return _json({'lyric': src.lyric(song_id) or ''}, callback)

        if types == 'search':
            name = _param(params, 'name')
            count = int(_param(params, 'count', 20) or 20)
            pages = int(_param(params, 'pages', 1) or 1)
            return _json(src.search(name, page=pages, count=count), callback)

        if types == 'playlist':
            playlist_id = _param(params, 'id')
            if source.lower() == 'netease':
                data = src.playlist(playlist_id)
                return _json(data, callback)
            return _json({'code': 400}, callback)

        if types == 'toplist':
            if source.lower() == 'netease':
                return _json({'list': src.toplist()}, callback)
            return _json({'list': []}, callback)

        if types == 'personalized':
            if source.lower() == 'netease':
                return _json({'result': src.personalized()}, callback)
            return _json({'result': []}, callback)

        if types == 'searchhot':
            if source.lower() == 'netease':
                return _json(src.searchhot(), callback)
            return _json([], callback)

        if types == 'userlist':
            uid = _param(params, 'uid')
            if not uid.isdigit():
                return _json({'code': 400}, callback)
            if source.lower() == 'netease':
                return _json(src.userlist(uid), callback)
            return _json({'code': 400}, callback)

        if types == 'download':
            fileurl = _param(params, 'url')
            return RedirectResponse(fileurl) if fileurl else _json({'code': 400}, callback)

        # default: info page
        return PlainTextResponse('TaoZiWeiPLayer API (musicdl backend) is running.')

    except Exception as err:
        logger.exception('api error: %s', err)
        return _json({'code': 400, 'msg': str(err)}, callback)


@app.get('/health')
def health():
    return {'status': 'ok'}


# ---- static frontend ----
app.mount('/js', StaticFiles(directory=os.path.join(BASE_DIR, 'js')), name='js')
app.mount('/css', StaticFiles(directory=os.path.join(BASE_DIR, 'css')), name='css')
app.mount('/images', StaticFiles(directory=os.path.join(BASE_DIR, 'images')), name='images')
app.mount('/plugns', StaticFiles(directory=os.path.join(BASE_DIR, 'plugns')), name='plugns')


@app.get('/')
def index():
    return FileResponse(os.path.join(BASE_DIR, 'index.html'))


@app.get('/favicon.ico')
def favicon():
    return FileResponse(os.path.join(BASE_DIR, 'favicon.ico'))
