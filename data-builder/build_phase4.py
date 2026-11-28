#!/usr/bin/env python3
"""
Phase 4: JustWatch streaming availability enrichment
Fetches streaming availability for movies across 6 markets using the
JustWatch unofficial GraphQL API (no API key required).

Markets   : IN, US, GB, JP, KR, AU
Reads     : output/movies/00.json (requires TMDB IDs from Phase 2)
Writes    : cache/justwatch/{tmdb_id}_{locale}.json  (cache-first)
            output/availability/{market}.json         (per-market file)
            movi/public/data/availability/{market}.json (frontend copy)

Usage:
  python build_phase4.py                   # all markets, all TMDB movies
  python build_phase4.py --market US       # single market
  python build_phase4.py --limit 500       # test run
  python build_phase4.py --market IN --limit 200
"""
import json
import time
import logging
import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.error import HTTPError, URLError

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s  %(levelname)-8s  %(message)s',
    datefmt='%H:%M:%S',
)
logger = logging.getLogger(__name__)

SEP = '=' * 60

JUSTWATCH_GQL = 'https://apis.justwatch.com/graphql'

MARKET_CONFIG = {
    'US': {'locale': 'en_US', 'country': 'US'},
    'GB': {'locale': 'en_GB', 'country': 'GB'},
    'IN': {'locale': 'en_IN', 'country': 'IN'},
    'JP': {'locale': 'ja_JP', 'country': 'JP'},
    'KR': {'locale': 'ko_KR', 'country': 'KR'},
    'AU': {'locale': 'en_AU', 'country': 'AU'},
}

PROVIDER_NAMES = {
    'nfx': 'Netflix', 'prv': 'Prime Video', 'dnp': 'Disney+',
    'hbm': 'HBO Max', 'hlu': 'Hulu', 'atp': 'Apple TV+',
    'pmp': 'Paramount+', 'peu': 'Peacock', 'cru': 'Crunchyroll',
    'itu': 'Apple iTunes', 'ams': 'Amazon Video', 'mbi': 'Mubi',
    'ply': 'Google Play', 'yot': 'YouTube', 'mbi': 'Mubi',
    'bst': 'BritBox', 'zee': 'ZEE5', 'hot': 'Hotstar',
    'sun': 'Sun NXT', 'alt': 'ALTBalaji', 'son': 'Sony LIV',
    'jio': 'JioCinema', 'viu': 'Viu', 'nly': 'Nelly',
    'uni': 'Universal+', 'fam': 'Discovery+',
}

AVAILABILITY_TYPE_MAP = {
    'flatrate': 'subscription',
    'free': 'free',
    'ads': 'ad_supported',
    'rent': 'rent',
    'buy': 'buy',
}


SEARCH_QUERY = """
query SearchMovieByTitle($country: Country!, $language: Language!, $title: String!) {
  popularTitles(
    country: $country
    filter: { searchQuery: $title, objectTypes: [MOVIE] }
    first: 5
  ) {
    edges {
      node {
        id
        ... on Movie {
          objectType
          content(country: $country, language: $language) {
            title
            originalReleaseYear
            externalIds { tmdbId }
          }
          offers(country: $country, platform: WEB) {
            monetizationType
            presentationType
            package { shortName clearName technicalName }
            standardWebURL
          }
        }
      }
    }
  }
}
"""

_BACKOFF = [3, 7, 15, 30, 60]


def _gql(query: str, variables: dict, retries: int = 5) -> dict | None:
    payload = json.dumps({'query': query, 'variables': variables}).encode()
    req = Request(
        JUSTWATCH_GQL,
        data=payload,
        headers={
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (compatible; MOVI-DataBuilder/4.0)',
            'Origin': 'https://www.justwatch.com',
            'Referer': 'https://www.justwatch.com/',
        },
        method='POST',
    )
    for attempt in range(retries):
        try:
            with urlopen(req, timeout=30) as resp:
                return json.loads(resp.read())
        except HTTPError as e:
            if e.code in (429, 503):
                wait = _BACKOFF[min(attempt, len(_BACKOFF) - 1)]
                logger.warning(f'Rate-limited ({e.code}), waiting {wait}s')
                time.sleep(wait)
                continue
            if e.code == 400:
                return None
            logger.debug(f'HTTP {e.code}')
            return None
        except (URLError, TimeoutError) as e:
            wait = _BACKOFF[min(attempt, len(_BACKOFF) - 1)]
            logger.debug(f'Network error: {e}, retry in {wait}s')
            time.sleep(wait)
            continue
    return None


def fetch_offers_by_tmdb(tmdb_id: str, title: str, year: int, market_cfg: dict) -> list[dict]:
    """
    Search JustWatch by title, find the node whose TMDB ID matches, return its offers.
    Uses title search + TMDB ID verification to avoid wrong-movie matches.
    """
    country = market_cfg['country']
    locale = market_cfg['locale']
    lang = locale.split('_')[0].lower()

    variables = {
        'country': country,
        'language': lang,
        'title': f'{title} {year}',
    }
    resp = _gql(SEARCH_QUERY, variables)
    if not resp:
        return []

    edges = (resp.get('data') or {}).get('popularTitles', {}).get('edges', [])
    for edge in edges:
        node = edge.get('node') or {}
        content = node.get('content') or {}
        ext_ids = content.get('externalIds') or {}
        node_tmdb = str(ext_ids.get('tmdbId') or '')
        # Verify TMDB ID matches — also accept year match as fallback
        if node_tmdb == str(tmdb_id):
            return node.get('offers') or []
        rel_year = content.get('originalReleaseYear')
        if rel_year and abs(rel_year - year) <= 1 and content.get('title', '').lower() == title.lower():
            return node.get('offers') or []

    return []


def offers_to_entries(offers: list, movie_id: str, market: str) -> list[dict]:
    """Convert JustWatch offer objects → AvailabilityEntry-compatible dicts."""
    seen = set()
    entries = []
    for offer in offers:
        pkg = offer.get('package') or {}
        provider_id = pkg.get('technicalName') or pkg.get('shortName', 'unknown')
        m_type = offer.get('monetizationType', '').lower()
        avail_type = AVAILABILITY_TYPE_MAP.get(m_type, 'other')
        presentation = (offer.get('presentationType') or '').lower()

        key = (provider_id, avail_type)
        if key in seen:
            continue
        seen.add(key)

        resolution = None
        if '4k' in presentation:
            resolution = '4k'
        elif 'hd' in presentation:
            resolution = 'hd'
        elif 'sd' in presentation:
            resolution = 'sd'

        entries.append({
            'id': f'{movie_id}-{market}-{provider_id}-{avail_type}',
            'contentId': movie_id,
            'market': market,
            'providerId': provider_id,
            'providerName': pkg.get('clearName') or PROVIDER_NAMES.get(provider_id, provider_id),
            'type': avail_type,
            'resolution': resolution,
            'price': offer.get('retailPrice'),
            'currency': offer.get('currency'),
            'officialUrl': offer.get('standardWebURL'),
            'status': 'confirmed',
            'lastVerified': datetime.now(timezone.utc).date().isoformat(),
            'confidence': 'high',
        })
    return entries


BUILDER_DATA_ROOT = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder')


def load_settings():
    cfg_path = Path(__file__).parent / 'config' / 'settings.json'
    with open(cfg_path, 'r', encoding='utf-8') as f:
        cfg = json.load(f)
    # Resolve relative paths against the original movie-data-builder directory
    for key in ('output_dir', 'cache_dir'):
        p = Path(cfg.get(key, key))
        if not p.is_absolute():
            cfg[key] = str(BUILDER_DATA_ROOT / p)
    return cfg


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=None)
    parser.add_argument('--market', type=str, default=None,
                        help='Single market code (US, GB, IN, JP, KR, AU)')
    args = parser.parse_args()

    logger.info(SEP)
    logger.info('MOVI Data Builder  —  Phase 4: JustWatch Availability')
    logger.info(SEP)

    cfg = load_settings()
    delay = cfg.get('justwatch_delay_seconds', 0.3)
    output_dir = Path(cfg.get('output_dir', 'output'))
    cache_dir = Path(cfg.get('cache_dir', 'cache')) / 'justwatch'
    cache_dir.mkdir(parents=True, exist_ok=True)

    # Frontend data output dir (sibling public/data/availability/)
    frontend_avail_dir = Path(__file__).parent.parent / 'public' / 'data' / 'availability'
    frontend_avail_dir.mkdir(parents=True, exist_ok=True)

    shard_path = output_dir / 'movies' / '00.json'
    logger.info(f'Loading {shard_path} …')
    with open(shard_path, 'r', encoding='utf-8') as f:
        movies = json.load(f)
    logger.info(f'  {len(movies):,} movies loaded')

    # Only movies with TMDB IDs (we use TMDB ID to look up on JustWatch)
    # Sort by IMDb vote count descending — popular films have more coverage on JustWatch
    candidates = [
        m for m in movies
        if m.get('external_ids', {}).get('tmdb')
    ]
    candidates.sort(
        key=lambda m: (m.get('rating') or {}).get('imdb', {}).get('votes') or 0,
        reverse=True,
    )
    logger.info(f'  {len(candidates):,} have TMDB ID → eligible for JustWatch lookup (sorted by popularity)')

    if args.limit:
        candidates = candidates[:args.limit]
        logger.info(f'  Limited to {len(candidates):,}')

    markets = [args.market] if args.market else list(MARKET_CONFIG.keys())
    logger.info(f'  Markets: {markets}')

    for market in markets:
        market_cfg = MARKET_CONFIG[market]
        logger.info(f'\n── Market: {market} ({market_cfg["locale"]}) ──')

        all_entries: list[dict] = []
        total_cached = 0
        total_fetched = 0
        total_with_offers = 0

        for i, movie in enumerate(candidates):
            tmdb_id = movie['external_ids']['tmdb']
            movie_id = movie['id']
            title = movie['title']['primary']
            year = (movie.get('release') or {}).get('year') or 0
            cache_file = cache_dir / f'{tmdb_id}_{market}.json'

            if cache_file.exists():
                with open(cache_file, 'r', encoding='utf-8') as f:
                    offers = json.load(f)
                total_cached += 1
            else:
                offers = fetch_offers_by_tmdb(tmdb_id, title, year, market_cfg)
                with open(cache_file, 'w', encoding='utf-8') as f:
                    json.dump(offers, f, separators=(',', ':'))
                total_fetched += 1
                time.sleep(delay)

            if offers:
                entries = offers_to_entries(offers, movie_id, market)
                all_entries.extend(entries)
                total_with_offers += 1

            if (i + 1) % 1000 == 0:
                logger.info(
                    f'  {i+1:,}/{len(candidates):,} — '
                    f'cached:{total_cached:,} fetched:{total_fetched:,} '
                    f'with_offers:{total_with_offers:,}'
                )

        logger.info(
            f'  Done: {total_with_offers:,} movies with offers, '
            f'{len(all_entries):,} total entries'
        )

        # Write availability output
        avail_output = output_dir / 'availability'
        avail_output.mkdir(parents=True, exist_ok=True)

        out_path = avail_output / f'{market}.json'
        with open(out_path, 'w', encoding='utf-8') as f:
            json.dump(all_entries, f, ensure_ascii=False, separators=(',', ':'))
        logger.info(f'  Written: {out_path}')

        # Copy to frontend public/data/availability/
        frontend_path = frontend_avail_dir / f'{market}.json'
        with open(frontend_path, 'w', encoding='utf-8') as f:
            json.dump(all_entries, f, ensure_ascii=False, separators=(',', ':'))
        logger.info(f'  Frontend: {frontend_path}')

    logger.info(f'\n{SEP}')
    logger.info('PHASE 4 COMPLETE')
    logger.info(f'  Markets processed: {markets}')
    logger.info(SEP)
    logger.info('')
    logger.info('Next: re-run compile_frontend_data.py to update manifest availabilityCount.')


if __name__ == '__main__':
    main()
