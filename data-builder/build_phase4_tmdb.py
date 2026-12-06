#!/usr/bin/env python3
"""
Phase 4 (TMDB): where-to-watch for the site's films, from TMDB's official watch/providers endpoint.
The data is supplied to TMDB by JustWatch, so the site must credit JustWatch wherever it is shown.

Replaces build_phase4.py, which used JustWatch's unofficial GraphQL API (JustWatch now answers 403).

Reads  : movi/public/data/content/*.json   (the compiled site films, for TMDB ids)
Writes : movie-data-builder/cache/tmdb_providers/{tmdb_id}.json  (our 6 markets only; cache-first, resumable)
         {"IN": {"link": "...", "subscription": [[name, logo]], "free": [...], "ad_supported": [...], "rent": [...], "buy": [...]}}

compile_frontend_data.py embeds these into each film's `availability`.

Usage:
  python build_phase4_tmdb.py               # all site films
  python build_phase4_tmdb.py --limit 200   # test run
  python build_phase4_tmdb.py --max-age 25  # monthly refresh: refetch answers older than 25 days
                                            # (stale files are overwritten in place, so a stopped run
                                            # keeps the old data and resumes where it left off)
"""
import argparse
import json
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

logging.basicConfig(level=logging.INFO, format='%(asctime)s  %(levelname)-8s  %(message)s', datefmt='%H:%M:%S')
log = logging.getLogger(__name__)

HERE = Path(__file__).parent
CONTENT_DIR = HERE.parent / 'public' / 'data' / 'content'
CACHE_DIR = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder/cache/tmdb_providers')
MARKETS = ['IN', 'US', 'GB', 'JP', 'KR', 'AU']
TYPES = {'flatrate': 'subscription', 'free': 'free', 'ads': 'ad_supported', 'rent': 'rent', 'buy': 'buy'}
_BACKOFF = [5, 10, 20, 40, 80]


def trim(results: dict) -> dict:
    out = {}
    for mk in MARKETS:
        r = results.get(mk)
        if not r:
            continue
        entry = {'link': r.get('link')}
        for src, dst in TYPES.items():
            offers = sorted(r.get(src) or [], key=lambda p: p.get('display_priority', 99))
            if offers:
                entry[dst] = [[p['provider_name'], p.get('logo_path')] for p in offers]
        if len(entry) > 1:
            out[mk] = entry
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=None)
    ap.add_argument('--workers', type=int, default=8)
    ap.add_argument('--max-age', type=float, default=None, help='refetch cached answers older than this many days')
    args = ap.parse_args()

    token = json.loads((HERE / 'config' / 'settings.json').read_text(encoding='utf-8'))['tmdb_token']
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    films = []
    for shard in CONTENT_DIR.glob('*.json'):
        for c in json.loads(shard.read_text(encoding='utf-8')):
            tmdb = next((e['id'] for e in (c.get('externalIds') or []) if e.get('source') == 'tmdb'), None)
            if tmdb:
                films.append((c.get('popularity') or 0, str(tmdb)))
    films.sort(reverse=True)
    ids = [t for _, t in films][: args.limit or None]
    cutoff = time.time() - args.max_age * 86400 if args.max_age is not None else None

    def needed(t: str) -> bool:
        f = CACHE_DIR / f'{t}.json'
        return not f.exists() or (cutoff is not None and f.stat().st_mtime < cutoff)

    todo = [t for t in ids if needed(t)]
    log.info(f'{len(ids):,} films with TMDB id; {len(ids) - len(todo):,} cached and current; {len(todo):,} to fetch')

    local = threading.local()
    lock = threading.Lock()
    stats = {'with_offers': 0, 'none': 0, 'failed': 0}

    def session():
        if not hasattr(local, 's'):
            local.s = requests.Session()
            local.s.headers.update({'Authorization': f'Bearer {token}', 'Accept': 'application/json'})
        return local.s

    def fetch(tmdb_id: str):
        url = f'https://api.themoviedb.org/3/movie/{tmdb_id}/watch/providers'
        key = 'failed'
        for attempt in range(6):
            try:
                r = session().get(url, timeout=30)
                if r.status_code in (200, 404):
                    data = trim(r.json().get('results') or {}) if r.status_code == 200 else {}
                    (CACHE_DIR / f'{tmdb_id}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
                    key = 'with_offers' if data else 'none'
                    break
                if r.status_code == 429:
                    time.sleep(int(r.headers.get('Retry-After', 10)))
                    continue
                time.sleep(_BACKOFF[min(attempt, 4)])
            except Exception:
                time.sleep(_BACKOFF[min(attempt, 4)])
        time.sleep(0.1)
        with lock:
            stats[key] += 1
            n = sum(stats.values())
            if n % 2000 == 0 or n == len(todo):
                log.info(f'  {n:,}/{len(todo):,}  {stats}')

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        list(pool.map(fetch, todo))

    log.info(f'PHASE 4 (TMDB watch providers) COMPLETE  {stats}  (rerun to retry failures)')


if __name__ == '__main__':
    main()
