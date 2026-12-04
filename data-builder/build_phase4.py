#!/usr/bin/env python3
"""
DEPRECATED (2026-12-04): JustWatch now answers 403 to this unofficial API. Use build_phase4_tmdb.py,
which gets the same JustWatch data through TMDB's official watch/providers endpoint.

Phase 4: JustWatch streaming availability enrichment
Fetches streaming availability for movies across 6 markets using the
JustWatch unofficial GraphQL API (no API key required).

Markets   : IN, US, GB, JP, KR, AU
Reads     : output/movies/00.json (requires TMDB IDs from Phase 2)
Writes    : cache/justwatch/{tmdb_id}_{locale}.json  (cache-first)
            output/availability/{market}.json         (per-market file)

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


def fetch_offers_by_tmdb(tmdb_id: str, title: str, year: int, market_cfg: dict) -> list[dict] | None:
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
    if not resp or 'data' not in resp:
        return None  # request failed: don't cache, retry on next run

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


def run_market(market: str, candidates: list[tuple], cache_dir: Path, output_dir: Path, delay: float) -> None:
    market_cfg = MARKET_CONFIG[market]
    all_entries: list[dict] = []
    cached = fetched = failed = with_offers = 0
    for i, (tmdb_id, movie_id, title, year) in enumerate(candidates):
        cache_file = cache_dir / f'{tmdb_id}_{market}.json'
        if cache_file.exists():
            offers = json.loads(cache_file.read_text(encoding='utf-8'))
            cached += 1
        else:
            offers = fetch_offers_by_tmdb(tmdb_id, title, year, market_cfg)
            time.sleep(delay)
            if offers is None:
                failed += 1
                offers = []
            else:
                cache_file.write_text(json.dumps(offers, separators=(',', ':')), encoding='utf-8')
                fetched += 1
        if offers:
            all_entries.extend(offers_to_entries(offers, movie_id, market))
            with_offers += 1
        if (i + 1) % 1000 == 0:
            logger.info(f'  [{market}] {i+1:,}/{len(candidates):,}  cached:{cached:,} fetched:{fetched:,} '
                        f'failed:{failed:,} with_offers:{with_offers:,}')

    out = output_dir / 'availability'
    out.mkdir(parents=True, exist_ok=True)
    (out / f'{market}.json').write_text(json.dumps(all_entries, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    logger.info(f'  [{market}] DONE: {with_offers:,} films with offers, {len(all_entries):,} entries, '
                f'{failed:,} failed (rerun to retry)')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=50000, help='Top-N films by IMDb votes (default 50000)')
    parser.add_argument('--market', type=str, default=None,
                        help='Comma-separated market codes (default: all of US, GB, IN, JP, KR, AU)')
    args = parser.parse_args()

    logger.info(SEP)
    logger.info('MOVI Data Builder  —  Phase 4: JustWatch Availability')
    logger.info(SEP)

    cfg = load_settings()
    delay = cfg.get('justwatch_delay_seconds', 0.3)
    output_dir = Path(cfg.get('output_dir', 'output'))
    cache_dir = Path(cfg.get('cache_dir', 'cache')) / 'justwatch'
    cache_dir.mkdir(parents=True, exist_ok=True)

    # Candidates come from the compiled site shards (top 50K, ~small) rather than the 770MB builder shard
    content_dir = Path(__file__).parent.parent / 'public' / 'data' / 'content'
    logger.info(f'Reading film list from {content_dir} …')
    films = []
    for shard in content_dir.glob('*.json'):
        for c in json.loads(shard.read_text(encoding='utf-8')):
            tmdb = next((e['id'] for e in (c.get('externalIds') or []) if e.get('source') == 'tmdb'), None)
            if tmdb:
                films.append((c.get('popularity') or 0, str(tmdb), c['id'], c['title'], c.get('year') or 0))
    films.sort(reverse=True)
    candidates = [f[1:] for f in films[:args.limit]]
    logger.info(f'  {len(candidates):,} films (top by IMDb votes)')

    markets = [x.strip().upper() for x in args.market.split(',')] if args.market else list(MARKET_CONFIG)
    logger.info(f'  Markets (in parallel): {markets}')

    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=len(markets)) as pool:
        for fut in [pool.submit(run_market, mk, candidates, cache_dir, output_dir, delay) for mk in markets]:
            fut.result()

    logger.info(SEP)
    logger.info('PHASE 4 COMPLETE')
    logger.info(SEP)
    logger.info('Next: re-run compile_frontend_data.py --top 50000 (it embeds availability into content shards).')


if __name__ == '__main__':
    main()
