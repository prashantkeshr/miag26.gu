import json
import time
import logging
import requests
from pathlib import Path

logger = logging.getLogger(__name__)

BASE_URL = 'https://api.themoviedb.org/3'
IMAGE_BASE = 'https://image.tmdb.org/t/p'
_BACKOFF = [5, 10, 20, 40, 80, 160, 300]


class TMDBClient:
    def __init__(self, token, cache_dir='cache/tmdb', delay=0.1):
        self.token = token
        self.delay = delay
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.session = requests.Session()
        self.session.headers.update({
            'Authorization': f'Bearer {token}',
            'Accept': 'application/json',
            'User-Agent': 'MOVI-DataBuilder/2.0',
        })

    def get_movie(self, tmdb_id):
        """Fetch movie details + keywords. Cache-first. Returns None on 404."""
        cache_file = self.cache_dir / f'{tmdb_id}.json'
        if cache_file.exists():
            with open(cache_file, 'r', encoding='utf-8') as f:
                return json.load(f)

        data = self._fetch(tmdb_id)
        with open(cache_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, separators=(',', ':'))
        return data

    def _fetch(self, tmdb_id):
        url = f'{BASE_URL}/movie/{tmdb_id}'
        params = {'append_to_response': 'keywords'}
        attempt = 0
        while True:
            try:
                resp = self.session.get(url, params=params, timeout=30)

                if resp.status_code == 200:
                    time.sleep(self.delay)
                    return resp.json()

                if resp.status_code == 404:
                    logger.debug(f'TMDB 404: {tmdb_id}')
                    time.sleep(self.delay)
                    return None

                if resp.status_code == 429:
                    wait = int(resp.headers.get('Retry-After', 10))
                    logger.warning(f'TMDB rate limited — waiting {wait}s')
                    time.sleep(wait)
                    continue

                if resp.status_code in (500, 502, 503, 504):
                    wait = _BACKOFF[min(attempt, len(_BACKOFF) - 1)]
                    logger.warning(f'TMDB HTTP {resp.status_code} for {tmdb_id}, retry in {wait}s')
                    time.sleep(wait)
                    attempt = min(attempt + 1, len(_BACKOFF) - 1)
                    if attempt >= 6:
                        logger.error(f'Giving up on TMDB {tmdb_id} after {attempt} retries')
                        return None
                    continue

                logger.warning(f'TMDB unexpected HTTP {resp.status_code} for {tmdb_id}')
                return None

            except (requests.exceptions.ConnectionError,
                    requests.exceptions.ChunkedEncodingError):
                wait = _BACKOFF[min(attempt, len(_BACKOFF) - 1)]
                logger.warning(f'Network error for TMDB {tmdb_id}, retry in {wait}s')
                time.sleep(wait)
                attempt = min(attempt + 1, len(_BACKOFF) - 1)

            except requests.exceptions.Timeout:
                wait = _BACKOFF[min(attempt, 4)]
                logger.warning(f'TMDB timeout for {tmdb_id}, retry in {wait}s')
                time.sleep(wait)
                attempt = min(attempt + 1, 4)

    @staticmethod
    def poster_url(path, size='w500'):
        return f'{IMAGE_BASE}/{size}{path}' if path else None

    @staticmethod
    def backdrop_url(path, size='original'):
        return f'{IMAGE_BASE}/{size}{path}' if path else None
