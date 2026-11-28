#!/usr/bin/env python3
"""
Phase 3: YouTube trailer enrichment
Searches YouTube for official trailers for each movie and stores the video ID.

Reads  : output/movies/00.json (Phase 1+2 output)
Writes : cache/youtube/{tmdb_id}.json (one per movie, cache-first)
         output/movies/00.json (adds trailer field in-place)

Usage:
  python build_phase3.py                  # full run
  python build_phase3.py --limit 500      # test run
  python build_phase3.py --with-tmdb-only # only movies that have TMDB ID
"""
import json
import time
import logging
import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen, Request
from urllib.error import HTTPError, URLError

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s  %(levelname)-8s  %(message)s',
    datefmt='%H:%M:%S',
)
logger = logging.getLogger(__name__)

SEP = '=' * 60

YOUTUBE_API = 'https://www.googleapis.com/youtube/v3/search'
_BACKOFF = [5, 10, 20, 40, 80]


BUILDER_DATA_ROOT = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder')


def load_settings():
    cfg_path = Path(__file__).parent / 'config' / 'settings.json'
    with open(cfg_path, 'r', encoding='utf-8') as f:
        cfg = json.load(f)
    for key in ('output_dir', 'cache_dir'):
        p = Path(cfg.get(key, key))
        if not p.is_absolute():
            cfg[key] = str(BUILDER_DATA_ROOT / p)
    return cfg


def search_trailer(title: str, year: int, api_key: str) -> dict | None:
    """Search YouTube for the official trailer. Returns {id, title, published_at} or None."""
    query = f'{title} {year} official trailer'
    params = {
        'part': 'snippet',
        'q': query,
        'type': 'video',
        'videoCategoryId': '1',   # Film & Animation
        'maxResults': '5',
        'relevanceLanguage': 'en',
        'key': api_key,
    }
    url = f'{YOUTUBE_API}?{urlencode(params)}'
    req = Request(url, headers={'Accept': 'application/json'})

    for attempt in range(5):
        try:
            with urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read())
            items = data.get('items', [])
            if not items:
                return None
            # Pick the first result whose title looks like a trailer
            for item in items:
                snippet = item.get('snippet', {})
                vid_title = snippet.get('title', '').lower()
                if any(w in vid_title for w in ('trailer', 'teaser', 'official')):
                    return {
                        'id': item['id']['videoId'],
                        'title': snippet.get('title', ''),
                        'published_at': snippet.get('publishedAt'),
                        'channel': snippet.get('channelTitle'),
                    }
            # If none match keywords, return the top result
            first = items[0]
            return {
                'id': first['id']['videoId'],
                'title': first['snippet'].get('title', ''),
                'published_at': first['snippet'].get('publishedAt'),
                'channel': first['snippet'].get('channelTitle'),
            }
        except HTTPError as e:
            if e.code == 403:
                logger.error('YouTube API quota exceeded (403). Stopping.')
                return None
            if e.code == 429:
                wait = _BACKOFF[min(attempt, len(_BACKOFF) - 1)]
                logger.warning(f'Rate-limited (429), waiting {wait}s')
                time.sleep(wait)
                continue
            logger.warning(f'HTTP {e.code} for "{title}", skipping')
            return None
        except (URLError, TimeoutError) as e:
            wait = _BACKOFF[min(attempt, len(_BACKOFF) - 1)]
            logger.warning(f'Network error ({e}), retry in {wait}s')
            time.sleep(wait)
            continue

    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=None)
    parser.add_argument('--with-tmdb-only', action='store_true',
                        help='Only process movies that have a TMDB ID (have posters/descriptions)')
    args = parser.parse_args()

    logger.info(SEP)
    logger.info('MOVI Data Builder  —  Phase 3: YouTube Trailers')
    logger.info(SEP)

    cfg = load_settings()
    api_key = cfg.get('youtube_api_key', '')
    if not api_key:
        logger.error('No youtube_api_key in config/settings.json')
        logger.error('Get a free key at https://console.cloud.google.com/apis/library/youtube.googleapis.com')
        sys.exit(1)

    delay = cfg.get('youtube_delay_seconds', 0.5)

    output_dir = Path(cfg.get('output_dir', 'output'))
    cache_dir = Path(cfg.get('cache_dir', 'cache')) / 'youtube'
    cache_dir.mkdir(parents=True, exist_ok=True)

    shard_path = output_dir / 'movies' / '00.json'
    logger.info(f'Loading {shard_path} …')
    with open(shard_path, 'r', encoding='utf-8') as f:
        movies = json.load(f)
    logger.info(f'  {len(movies):,} movies')

    # Build candidate list
    candidates = []
    for m in movies:
        if m.get('trailer'):
            continue   # already enriched
        if args.with_tmdb_only and not m.get('external_ids', {}).get('tmdb'):
            continue
        title = m['title']['primary']
        year = (m.get('release') or {}).get('year') or 0
        if not title or not year:
            continue
        candidates.append(m)

    logger.info(f'  {len(candidates):,} candidates to process')
    if args.limit:
        candidates = candidates[:args.limit]
        logger.info(f'  Limited to {len(candidates):,}')

    total_found = 0
    total_cached = 0
    total_fetched = 0
    total_not_found = 0
    quota_hit = False

    movie_index = {m['id']: i for i, m in enumerate(movies)}

    for i, movie in enumerate(candidates):
        movie_id = movie['id']
        tmdb_id = movie.get('external_ids', {}).get('tmdb', movie_id)
        title = movie['title']['primary']
        year = (movie.get('release') or {}).get('year') or 0

        cache_file = cache_dir / f'{tmdb_id}.json'

        if cache_file.exists():
            with open(cache_file, 'r', encoding='utf-8') as f:
                result = json.load(f)
            total_cached += 1
        else:
            result = search_trailer(title, year, api_key)
            with open(cache_file, 'w', encoding='utf-8') as f:
                json.dump(result, f, separators=(',', ':'))
            total_fetched += 1
            if result is None:
                # Check if quota hit
                # (search_trailer returns None on 403 too — it logs the error)
                total_not_found += 1
            time.sleep(delay)

        if result:
            trailer = {
                'site': 'youtube',
                'key': result['id'],
                'name': result.get('title', f'{title} Trailer'),
                'type': 'trailer',
                'official': True,
            }
            idx = movie_index[movie_id]
            movies[idx].setdefault('trailers', [])
            if not any(t.get('key') == result['id'] for t in movies[idx]['trailers']):
                movies[idx]['trailers'].append(trailer)
            total_found += 1

        if (i + 1) % 500 == 0:
            pct = total_found / max(i + 1, 1) * 100
            logger.info(
                f'  {i+1:,}/{len(candidates):,} — cached:{total_cached:,} '
                f'fetched:{total_fetched:,} found:{total_found:,} ({pct:.1f}%)'
            )

    # Write updated shard
    logger.info('Writing updated shard…')
    with open(shard_path, 'w', encoding='utf-8') as f:
        json.dump(movies, f, ensure_ascii=False, separators=(',', ':'))

    logger.info(SEP)
    logger.info('PHASE 3 COMPLETE')
    logger.info(f'  Candidates   : {len(candidates):,}')
    logger.info(f'  From cache   : {total_cached:,}')
    logger.info(f'  Freshly fetched: {total_fetched:,}')
    logger.info(f'  Trailers found : {total_found:,}')
    logger.info(f'  Not found    : {total_not_found:,}')
    logger.info(SEP)
    logger.info('')
    logger.info('Next: re-run compile_frontend_data.py to include trailers in frontend shards.')


if __name__ == '__main__':
    main()
