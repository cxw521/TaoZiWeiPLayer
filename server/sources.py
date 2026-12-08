'''
Function:
    Music source adapters for TaoZiWeiPLayer.
    - Netease: native weapi/eapi implementation (fast, reliable)
    - QQ / Kugou / Migu / Qianqian: backed by musicdl
Author:
    Integration for cxw521/TaoZiWeiPLayer
'''
import copy
import json
import time
import threading
from collections import OrderedDict

import requests

from musicdl.modules.utils.neteaseutils import WeapiCryptoUtils, EapiCryptoUtils, DEFAULT_COOKIES


'''constants'''
NETEASE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    'Referer': 'https://music.163.com/',
}


'''LRU cache for raw search results (source, id) -> raw dict'''
class RawCache:
    def __init__(self, maxsize=2000):
        self.maxsize = maxsize
        self._data = OrderedDict()
        self._lock = threading.Lock()

    def put(self, key, value):
        with self._lock:
            self._data[key] = value
            self._data.move_to_end(key)
            while len(self._data) > self.maxsize:
                self._data.popitem(last=False)

    def get(self, key):
        with self._lock:
            if key not in self._data:
                return None
            self._data.move_to_end(key)
            return self._data[key]


RAW_CACHE = RawCache()


'''Netease native client'''
class NeteaseSource:
    source = 'netease'

    def __init__(self):
        self.session = requests.Session()

    def _weapi(self, path, payload):
        data = WeapiCryptoUtils.encryptparams(payload)
        resp = self.session.post(
            'https://music.163.com' + path, data=data,
            headers=NETEASE_HEADERS, cookies=DEFAULT_COOKIES, timeout=15,
        )
        resp.raise_for_status()
        return resp.json()

    def _eapi_url(self, song_id, level='exhigh'):
        payload = {
            'ids': f'[{song_id}]', 'level': level, 'encodeType': 'flac',
            'header': json.dumps({'os': 'pc', 'appver': '8.9.70', 'deviceId': 'x', 'requestId': '1234567890'}),
        }
        enc = EapiCryptoUtils.encryptparams(
            url='https://interface3.music.163.com/eapi/song/enhance/player/url/v1', payload=payload,
        )
        resp = self.session.post(
            'https://interface3.music.163.com/eapi/song/enhance/player/url/v1',
            data={'params': enc}, headers=NETEASE_HEADERS, cookies=DEFAULT_COOKIES, timeout=15,
        )
        resp.raise_for_status()
        return resp.json()

    @staticmethod
    def _fmt_artist(song):
        ar = song.get('ar') or song.get('artists') or []
        return ', '.join([a.get('name', '') for a in ar if isinstance(a, dict) and a.get('name')])

    def search(self, keyword, page=1, count=20):
        offset = (page - 1) * count
        resp = self.session.post(
            'https://music.163.com/api/cloudsearch/pc',
            data={'s': keyword, 'type': 1, 'limit': count, 'offset': offset},
            headers=NETEASE_HEADERS, cookies=DEFAULT_COOKIES, timeout=15,
        )
        resp.raise_for_status()
        songs = resp.json().get('result', {}).get('songs', []) or []
        out = []
        for s in songs:
            sid = s.get('id')
            al = s.get('al') or {}
            item = {
                'id': sid, 'name': s.get('name'), 'artist': self._fmt_artist(s),
                'album': al.get('name'), 'source': self.source,
                'url_id': sid, 'pic_id': sid, 'lyric_id': sid,
                'duration': int((s.get('dt') or 0) / 1000),
            }
            RAW_CACHE.put((self.source, str(sid)), s)
            out.append(item)
        return out

    def url(self, song_id):
        try:
            data = self._eapi_url(song_id).get('data', [])
            if data and data[0].get('url'):
                return data[0]['url']
        except Exception:
            pass
        # fallback to outer url
        try:
            resp = self.session.get(
                f'https://music.163.com/song/media/outer/url?id={song_id}.mp3',
                headers=NETEASE_HEADERS, allow_redirects=True, timeout=15,
            )
            if resp.url and 'music.126.net' in resp.url:
                return resp.url
        except Exception:
            pass
        return ''

    def pic(self, song_id):
        raw = RAW_CACHE.get((self.source, str(song_id)))
        if raw:
            al = raw.get('al') or {}
            if al.get('picUrl'):
                return al['picUrl']
        try:
            d = self._weapi('/weapi/v3/song/detail', {'c': json.dumps([{'id': int(song_id)}])})
            songs = d.get('songs', [])
            if songs:
                return (songs[0].get('al') or {}).get('picUrl', '')
        except Exception:
            pass
        return ''

    def lyric(self, song_id):
        try:
            d = self._weapi('/weapi/song/lyric', {'id': int(song_id), 'lv': -1, 'kv': -1, 'tv': -1})
            return (d.get('lrc') or {}).get('lyric', '') or ''
        except Exception:
            return ''

    def playlist(self, playlist_id):
        d = self._weapi('/weapi/v6/playlist/detail', {'id': str(playlist_id), 'n': 1000, 'offset': 0, 'total': True})
        return d

    def toplist(self):
        d = self._weapi('/weapi/toplist/detail', {})
        items = []
        for it in d.get('list', []) or []:
            if it.get('ToplistType'):
                items.append({'id': it.get('id'), 'name': it.get('name'), 'cover': it.get('coverImgUrl')})
        return items

    def personalized(self):
        d = self._weapi('/weapi/personalized/playlist', {'limit': 12, 'total': True, 'n': 1000})
        return d.get('result', []) or []

    def searchhot(self):
        d = self._weapi('/weapi/search/hot', {'type': 1111})
        hots = (d.get('result') or {}).get('hots', []) or []
        return [h.get('first') for h in hots[:8] if h.get('first')]

    def userlist(self, uid):
        d = self._weapi('/weapi/user/playlist', {'uid': str(uid), 'limit': 1000, 'offset': 0})
        return d


'''musicdl-backed source (QQ / Kugou / Migu / Qianqian)'''
class MusicdlSource:
    def __init__(self, source, client_cls, extractor):
        self.source = source
        self.client_cls = client_cls
        self.extractor = extractor
        self._client = None
        self._lock = threading.Lock()

    def client(self):
        if self._client is None:
            with self._lock:
                if self._client is None:
                    self._client = self.client_cls(
                        search_size_per_source=20, search_size_per_page=20,
                        disable_print=True, max_retries=2,
                    )
        return self._client

    def _fetch_page(self, keyword, page, count):
        client = self.client()
        client.search_size_per_page = count
        client.search_size_per_source = page * count
        urls = client._constructsearchurls(keyword=keyword)
        if page < 1 or page > len(urls):
            return []
        u = urls[page - 1]
        if isinstance(u, dict):
            meta = copy.deepcopy(u)
            meta.pop('page_no', None)
            url = meta.pop('url')
            if 'data' in meta:
                resp = client.post(url, data=meta['data'], params=meta.get('params'))
            else:
                resp = client.get(url)
        else:
            resp = client.get(u)
        resp.raise_for_status()
        return self.extractor(resp.json())

    def search(self, keyword, page=1, count=20):
        results = self._fetch_page(keyword, page, count)
        out = []
        for raw in results:
            item = self._normalize(raw)
            if not item.get('id'):
                continue
            RAW_CACHE.put((self.source, str(item['id'])), raw)
            out.append(item)
        return out

    def _normalize(self, raw):
        raise NotImplementedError

    def resolve(self, song_id):
        raw = RAW_CACHE.get((self.source, str(song_id)))
        if raw is None:
            return None
        client = self.client()
        try:
            return client._parsewithofficialapiv1(
                search_result=raw, lossless_quality_is_sufficient=False, request_overrides={},
            )
        except Exception:
            return None

    def url(self, song_id):
        si = self.resolve(song_id)
        if si is not None and si.with_valid_download_url:
            return si.download_url
        return ''

    def pic(self, song_id):
        raw = RAW_CACHE.get((self.source, str(song_id)))
        if raw is not None:
            pic = self._pic_from_raw(raw)
            if pic:
                return pic
        si = self.resolve(song_id)
        return (si.cover_url if si is not None and si.cover_url else '') or ''

    def lyric(self, song_id):
        si = self.resolve(song_id)
        if si is not None and si.lyric and si.lyric != 'NULL':
            return si.lyric
        return ''

    def _pic_from_raw(self, raw):
        return ''


class QQSource(MusicdlSource):
    def __init__(self):
        from musicdl.modules.sources import QQMusicClient
        super().__init__(
            'tencent', QQMusicClient,
            lambda j: j['music.search.SearchCgiService.DoSearchForQQMusicMobile']['data']['body']['item_song'],
        )

    def _normalize(self, raw):
        album = raw.get('album') or {}
        singers = raw.get('singer') or []
        return {
            'id': raw.get('mid') or raw.get('songmid'),
            'name': raw.get('title') or raw.get('songname'),
            'artist': ', '.join([s.get('name', '') for s in singers if isinstance(s, dict) and s.get('name')]),
            'album': album.get('name'),
            'source': self.source,
            'url_id': raw.get('mid') or raw.get('songmid'),
            'pic_id': raw.get('mid') or raw.get('songmid'),
            'lyric_id': raw.get('mid') or raw.get('songmid'),
            'duration': int(float(raw.get('interval', 0) or 0)),
        }

    def _pic_from_raw(self, raw):
        album = raw.get('album') or {}
        mid = album.get('mid') or raw.get('albummid')
        return f'https://y.gtimg.cn/music/photo_new/T002R800x800M000{mid}.jpg' if mid else ''


class KugouSource(MusicdlSource):
    def __init__(self):
        from musicdl.modules.sources import KugouMusicClient
        super().__init__('kugou', KugouMusicClient, lambda j: j['data']['lists'])

    def _normalize(self, raw):
        sid = raw.get('FileHash') or raw.get('hash')
        return {
            'id': sid,
            'name': raw.get('SongName') or raw.get('FileName'),
            'artist': raw.get('SingerName'),
            'album': raw.get('AlbumName'),
            'source': self.source,
            'url_id': sid, 'pic_id': sid, 'lyric_id': sid,
            'duration': int(float(raw.get('Duration', 0) or 0)),
        }

    def _pic_from_raw(self, raw):
        return raw.get('Image') or ''


class MiguSource(MusicdlSource):
    def __init__(self):
        from musicdl.modules.sources import MiguMusicClient
        super().__init__('migu', MiguMusicClient, lambda j: j['songResultData']['result'])

    def _normalize(self, raw):
        sid = raw.get('id')
        singers = raw.get('singers') or []
        albums = raw.get('albums') or []
        return {
            'id': sid,
            'name': raw.get('name'),
            'artist': ', '.join([s.get('name', '') for s in singers if isinstance(s, dict) and s.get('name')]),
            'album': albums[0].get('name') if albums else None,
            'source': self.source,
            'url_id': sid, 'pic_id': sid, 'lyric_id': sid,
            'duration': int(float(raw.get('duration', 0) or 0)),
        }

    def _pic_from_raw(self, raw):
        items = raw.get('imgItems') or []
        for it in items:
            if it.get('imgSizeType') == '03' and it.get('img'):
                return it['img']
        return items[0].get('img', '') if items else ''


class QianqianSource(MusicdlSource):
    def __init__(self):
        from musicdl.modules.sources import QianqianMusicClient
        super().__init__('qianqian', QianqianMusicClient, lambda j: j['data']['typeTrack'])

    def _normalize(self, raw):
        sid = raw.get('TSID')
        artists = raw.get('artist') or []
        return {
            'id': sid,
            'name': raw.get('title'),
            'artist': ', '.join([a.get('name', '') for a in artists if isinstance(a, dict) and a.get('name')]),
            'album': raw.get('albumTitle'),
            'source': self.source,
            'url_id': sid, 'pic_id': sid, 'lyric_id': sid,
            'duration': int(float(raw.get('duration', 0) or 0)),
        }

    def _pic_from_raw(self, raw):
        return raw.get('pic') or ''


'''registry'''
_SOURCES = {}


def get_source(name):
    name = (name or 'netease').lower()
    # normalize aliases
    alias = {
        'netease': 'netease', 'tencent': 'tencent', 'qq': 'tencent',
        'kugou': 'kugou', 'migu': 'migu', 'baidu': 'migu',
        'qianqian': 'qianqian',
    }
    name = alias.get(name, name)
    if name not in _SOURCES:
        if name == 'netease':
            _SOURCES[name] = NeteaseSource()
        elif name == 'tencent':
            _SOURCES[name] = QQSource()
        elif name == 'kugou':
            _SOURCES[name] = KugouSource()
        elif name == 'migu':
            _SOURCES[name] = MiguSource()
        elif name == 'qianqian':
            _SOURCES[name] = QianqianSource()
        else:
            _SOURCES[name] = NeteaseSource()
    return _SOURCES[name]
