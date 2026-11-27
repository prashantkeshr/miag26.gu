#!/usr/bin/env python3
"""
Phase 2: TMDB enrichment
Reads Phase 1 output, fetches TMDB data for each movie that has a TMDB ID,
merges description/poster/keywords/budget/revenue/ratings, re-writes shards.

Usage:
  python build_phase2.py            # full run (cache-first, resumes on restart)
  python build_phase2.py --limit N  # process only first N movies with TMDB IDs
"""
import json
import logging
import sys
import argparse
from datetime import date, datetime, timezone
from pathlib import Path
from collections import defaultdict

sys.path.insert(0, str(Path(__file__).parent / 'src'))
from tmdb_client import TMDBClient

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s  %(levelname)-8s  %(message)s',
    datefmt='%H:%M:%S',
)
logger = logging.getLogger(__name__)

TODAY = date.today().isoformat()

SEP = '=' * 60


def load_settings():
    with open('config/settings.json', 'r', encoding='utf-8') as f:
        return json.load(f)


def load_shard(path):
    with open(path, 'r', encoding='utf-8') as f:
        return json.load(f)


def write_shard(path, movies):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(movies, f, ensure_ascii=False, separators=(',', ':'))


def enrich_movie(movie, tmdb_data, client):
    """Merge TMDB fields into an existing movie record in-place."""
    if not tmdb_data:
        return movie

    # Description / tagline
    overview = (tmdb_data.get('overview') or '').strip()
    if overview:
        movie['description'] = overview
    tagline = (tmdb_data.get('tagline') or '').strip()
    if tagline:
        movie['tagline'] = tagline

    # Images
    poster = client.poster_url(tmdb_data.get('poster_path'))
    if poster:
        movie['poster_url'] = poster
    backdrop = client.backdrop_url(tmdb_data.get('backdrop_path'))
    if backdrop:
        movie['backdrop_url'] = backdrop

    # TMDB rating
    avg = tmdb_data.get('vote_average')
    cnt = tmdb_data.get('vote_count')
    if avg and cnt:
        rating = movie.setdefault('rating', {})
        rating['tmdb'] = {'score': round(avg, 1), 'votes': cnt}

    # Financials (0 = unknown on TMDB, treat as absent)
    budget = tmdb_data.get('budget') or 0
    revenue = tmdb_data.get('revenue') or 0
    if budget > 0:
        movie['budget'] = budget
    if revenue > 0:
        movie['revenue'] = revenue

    # Keywords
    kw_list = tmdb_data.get('keywords', {}).get('keywords', [])
    keywords = [k['name'] for k in kw_list if k.get('name')]
    if keywords:
        movie['keywords'] = keywords

    # Release status
    status = (tmdb_data.get('status') or '').strip()
    if status:
        movie['tmdb_status'] = status

    # Mark TMDB as a source
    if 'tmdb' not in movie.get('sources', []):
        movie.setdefault('sources', []).append('tmdb')

    # Update quality score (+10 if we now have description, +5 if poster)
    qs = movie.get('data_quality', {}).get('score', 0)
    if overview:
        qs = min(qs + 10, 100)
    if poster:
        qs = min(qs + 5, 100)
    movie.setdefault('data_quality', {})['score'] = qs
    movie['data_quality']['last_updated'] = TODAY

    return movie


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=None, help='Max movies to enrich (for testing)')
    args = parser.parse_args()

    logger.info(SEP)
    logger.info('MOVI Data Builder  —  Phase 2: TMDB Enrichment')
    logger.info(SEP)

    cfg = load_settings()
    token = cfg.get('tmdb_token', '')
    if not token:
        logger.error('No tmdb_token in config/settings.json')
        sys.exit(1)

    output_dir = Path(cfg.get('output_dir', 'output'))
    cache_dir = Path(cfg.get('cache_dir', 'cache'))
    delay = cfg.get('tmdb_delay_seconds', 0.1)

    client = TMDBClient(token, cache_dir=str(cache_dir / 'tmdb'), delay=delay)

    shard_dir = output_dir / 'movies'
    shard_files = sorted(shard_dir.glob('*.json'))
    if not shard_files:
        logger.error(f'No movie shard files found in {shard_dir}')
        sys.exit(1)

    logger.info(f'Found {len(shard_files)} shard file(s) in {shard_dir}')

    total_movies = 0
    total_with_tmdb = 0
    total_fetched = 0
    total_cached = 0
    total_enriched = 0
    total_not_found = 0
    limit_remaining = args.limit

    for shard_path in shard_files:
        logger.info(f'\n[Shard] {shard_path.name}')
        movies = load_shard(shard_path)
        total_movies += len(movies)
        changed = False

        for i, movie in enumerate(movies):
            tmdb_id = movie.get('external_ids', {}).get('tmdb')
            if not tmdb_id:
                continue

            total_with_tmdb += 1

            # Check cache
            cache_file = cache_dir / 'tmdb' / f'{tmdb_id}.json'
            if cache_file.exists():
                total_cached += 1
            else:
                total_fetched += 1

            tmdb_data = client.get_movie(tmdb_id)

            if tmdb_data is None:
                total_not_found += 1
            else:
                movie = enrich_movie(movie, tmdb_data, client)
                movies[i] = movie
                total_enriched += 1
                changed = True

            if limit_remaining is not None:
                limit_remaining -= 1
                if limit_remaining <= 0:
                    break

            if total_with_tmdb % 5000 == 0:
                pct = total_enriched / max(total_with_tmdb, 1) * 100
                logger.info(
                    f'  Progress: {total_with_tmdb:,} TMDB movies processed '
                    f'({total_cached:,} from cache, {total_fetched:,} fetched) — '
                    f'{total_enriched:,} enriched ({pct:.1f}%)'
                )

        if changed:
            write_shard(shard_path, movies)
            logger.info(f'  Shard {shard_path.name} re-written')

        if limit_remaining is not None and limit_remaining <= 0:
            logger.info('Limit reached, stopping.')
            break

    # Update manifest
    manifest_path = output_dir / 'manifest.json'
    if manifest_path.exists():
        with open(manifest_path, 'r', encoding='utf-8') as f:
            manifest = json.load(f)
        manifest['sources'] = sorted(set(manifest.get('sources', []) + ['tmdb']))
        manifest['counts']['tmdb_enriched'] = total_enriched
        manifest['phase2_built_at'] = datetime.now(timezone.utc).isoformat()
        with open(manifest_path, 'w', encoding='utf-8') as f:
            json.dump(manifest, f, ensure_ascii=False, separators=(',', ':'))
        logger.info('manifest.json updated')

    logger.info(f'\n{SEP}')
    logger.info('PHASE 2 COMPLETE')
    logger.info(f'  Total movies      : {total_movies:,}')
    logger.info(f'  Had TMDB ID       : {total_with_tmdb:,}')
    logger.info(f'  From cache        : {total_cached:,}')
    logger.info(f'  Freshly fetched   : {total_fetched:,}')
    logger.info(f'  Enriched          : {total_enriched:,}')
    logger.info(f'  Not found (404)   : {total_not_found:,}')
    logger.info(SEP)


if __name__ == '__main__':
    main()
