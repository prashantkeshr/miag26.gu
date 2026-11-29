#!/usr/bin/env python3
"""
Phase 3 (TMDB variant): fetch YouTube trailer keys via TMDB videos endpoint.
No YouTube API key required — uses the existing TMDB token from settings.json.

Strategy:
  1. Read every cache/tmdb/{id}.json file
  2. If it's missing the 'videos' field, re-fetch that movie with
     append_to_response=keywords,videos and update the cache file
  3. Walk output/movies/00.json, merge trailer keys from cache into
     each movie record, re-write the shard

Usage:
  python build_phase3_tmdb.py           # full run (cache-first, resumable)
  python build_phase3_tmdb.py --limit 1000  # test run
"""
import json
import time
import logging
import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s  %(levelname)-8s  %(message)s',
    datefmt='%H:%M:%S',
)
logger = logging.getLogger(__name__)
SEP = '=' * 60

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


def best_trailer(videos_result: list) -> dict | None:
    """Pick the best YouTube trailer from TMDB videos result list."""
    if not videos_result:
        return None
    youtube = [v for v in videos_result if v.get('site') == 'YouTube']
    if not youtube:
        return None
    # Priority: official trailer > trailer > teaser > any
    for type_pref in ('Trailer', 'Teaser', 'Clip', 'Featurette'):
        official = [v for v in youtube if v.get('official') and v.get('type') == type_pref]
        if official:
            return official[0]
        any_match = [v for v in youtube if v.get('type') == type_pref]
        if any_match:
            return any_match[0]
    return youtube[0]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=None,
                        help='Max movies to process (for testing)')
    args = parser.parse_args()

    logger.info(SEP)
    logger.info('MOVI Phase 3 (TMDB) — Fetch YouTube trailer keys via TMDB')
    logger.info(SEP)

    cfg = load_settings()
    token = cfg.get('tmdb_token', '')
    if not token:
        logger.error('No tmdb_token in config/settings.json')
        sys.exit(1)

    delay = cfg.get('tmdb_delay_seconds', 0.1)
    cache_dir = Path(cfg['cache_dir']) / 'tmdb'
    output_dir = Path(cfg['output_dir'])

    # ── Step 1: Update cache files missing 'videos' ───────────────────────────
    import requests
    session = requests.Session()
    session.headers.update({
        'Authorization': f'Bearer {token}',
        'Accept': 'application/json',
        'User-Agent': 'MOVI-DataBuilder/3.0',
    })

    # Load movies shard to drive the fetch (movie-driven, not cache-driven)
    shard_path_step1 = Path(cfg['output_dir']) / 'movies' / '00.json'
    logger.info(f'Loading movie shard for TMDB ID list…')
    with open(shard_path_step1, 'r', encoding='utf-8') as f:
        all_movies = json.load(f)

    # Only movies with TMDB IDs; sort by vote count so popular films go first
    candidates = [m for m in all_movies if m.get('external_ids', {}).get('tmdb')]
    candidates.sort(key=lambda m: (m.get('rating') or {}).get('imdb', {}).get('votes') or 0, reverse=True)
    logger.info(f'  {len(candidates):,} movies have TMDB ID')

    if args.limit:
        candidates = candidates[:args.limit]
        logger.info(f'  Limited to {len(candidates):,}')

    total_skipped = 0
    total_refetched = 0
    total_with_trailer = 0
    _BACKOFF = [5, 10, 20, 40, 80]

    for i, movie in enumerate(candidates):
        tmdb_id = str(movie['external_ids']['tmdb'])
        cache_file = cache_dir / f'{tmdb_id}.json'

        # Skip if cache already has videos (byte check, no JSON parse)
        if cache_file.exists() and b'"videos"' in cache_file.read_bytes():
            total_skipped += 1
            continue

        url = f'https://api.themoviedb.org/3/movie/{tmdb_id}'
        params = {'append_to_response': 'keywords,videos'}

        attempt = 0
        data = None
        while attempt < 6:
            try:
                resp = session.get(url, params=params, timeout=30)
                if resp.status_code == 200:
                    data = resp.json()
                    time.sleep(delay)
                    break
                if resp.status_code == 404:
                    data = None
                    time.sleep(delay)
                    break
                if resp.status_code == 429:
                    wait = int(resp.headers.get('Retry-After', 10))
                    time.sleep(wait)
                    continue
                if resp.status_code in (500, 502, 503, 504):
                    time.sleep(_BACKOFF[min(attempt, len(_BACKOFF) - 1)])
                    attempt += 1
                    continue
                break
            except Exception as e:
                logger.debug(f'Network error for {tmdb_id}: {e}')
                time.sleep(_BACKOFF[min(attempt, 4)])
                attempt += 1

        if data:
            with open(cache_file, 'w', encoding='utf-8') as f:
                json.dump(data, f, separators=(',', ':'))
            total_refetched += 1
            if data.get('videos', {}).get('results'):
                total_with_trailer += 1
        else:
            total_refetched += 1  # count as processed even if 404

        if (i + 1) % 2000 == 0:
            pct = total_with_trailer / max(total_refetched, 1) * 100
            logger.info(
                f'  {i+1:,}/{len(candidates):,} — '
                f'skipped:{total_skipped:,} refetched:{total_refetched:,} '
                f'with_trailer:{total_with_trailer:,} ({pct:.1f}%)'
            )

    logger.info(f'Re-fetch done: {total_refetched:,} processed, {total_with_trailer:,} with trailers, {total_skipped:,} already had videos')

    # ── Step 2: Merge trailer keys into movie shard ───────────────────────────
    # Build lookup only from the candidate TMDB IDs (avoids scanning all 218K for test runs)
    logger.info('Building tmdb_id → trailer lookup from updated cache files…')
    trailer_map: dict[str, dict] = {}
    candidate_ids = {str(m['external_ids']['tmdb']) for m in candidates}
    for tmdb_id in candidate_ids:
        cache_file = cache_dir / f'{tmdb_id}.json'
        if not cache_file.exists():
            continue
        try:
            data = json.loads(cache_file.read_text(encoding='utf-8'))
        except Exception:
            continue
        if not data:
            continue
        videos = (data.get('videos') or {}).get('results') or []
        trailer = best_trailer(videos)
        if trailer:
            trailer_map[tmdb_id] = {
                'site': 'youtube',
                'key': trailer['key'],
                'name': trailer.get('name', 'Trailer'),
                'type': trailer.get('type', 'Trailer').lower(),
                'official': trailer.get('official', False),
            }

    logger.info(f'  {len(trailer_map):,} movies have YouTube trailers in cache')

    logger.info('Loading movie shard…')
    shard_path = output_dir / 'movies' / '00.json'
    with open(shard_path, 'r', encoding='utf-8') as f:
        movies = json.load(f)

    added = 0
    for movie in movies:
        tmdb_id = movie.get('external_ids', {}).get('tmdb')
        if not tmdb_id:
            continue
        trailer = trailer_map.get(str(tmdb_id))
        if not trailer:
            continue
        existing = movie.get('trailers') or []
        if not any(t.get('key') == trailer['key'] for t in existing):
            movie.setdefault('trailers', []).insert(0, trailer)
            added += 1

    logger.info(f'  {added:,} movies updated with trailer')

    logger.info('Writing updated shard…')
    with open(shard_path, 'w', encoding='utf-8') as f:
        json.dump(movies, f, ensure_ascii=False, separators=(',', ':'))

    logger.info(SEP)
    logger.info('PHASE 3 (TMDB) COMPLETE')
    logger.info(f'  Cache files re-fetched : {total_refetched:,}')
    logger.info(f'  With YouTube trailer   : {total_with_trailer:,}')
    logger.info(f'  Total in trailer_map   : {len(trailer_map):,}')
    logger.info(f'  Shard rows updated     : {added:,}')
    logger.info(SEP)
    logger.info('')
    logger.info('Next: re-run compile_frontend_data.py to include trailers in frontend shards.')


if __name__ == '__main__':
    main()
