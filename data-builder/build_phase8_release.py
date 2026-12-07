#!/usr/bin/env python3
"""
Phase 8: age ratings and release dates per country for the site's films, from TMDB /movie/{id}/release_dates.

Reads  : movi/public/data/content/*.json   (the compiled site films, for TMDB ids)
Writes : movie-data-builder/cache/tmdb_release/{tmdb_id}.json   (our 6 markets only; cache-first, resumable)
         {"IN": {"cert": "UA", "date": "2010-07-16", "type": 3}, ...}
         type: 1 premiere, 2 limited, 3 theatrical, 4 digital, 5 physical, 6 TV

compile_frontend_data.py turns these into each film's `certifications` and `releaseDates`.

Usage:
  python build_phase8_release.py               # all site films
  python build_phase8_release.py --limit 200   # test run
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
CACHE_DIR = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder/cache/tmdb_release')
MARKETS = ['IN', 'US', 'GB', 'JP', 'KR', 'AU']
_BACKOFF = [5, 10, 20, 40, 80]


def trim(results: list) -> dict:
    """Per market: the certificate (from any release that has one, theatrical first) and the earliest
    theatrical date (else the earliest of any kind)."""
    out = {}
    for r in results:
        mk = r.get('iso_3166_1')
        if mk not in MARKETS:
            continue
        rel = sorted(r.get('release_dates') or [], key=lambda d: (d.get('type') != 3, d.get('release_date') or ''))
        if not rel:
            continue
        entry = {}
        cert = next((d['certification'].strip() for d in rel if (d.get('certification') or '').strip()), None)
        if cert:
            entry['cert'] = cert
        first = rel[0]
        if first.get('release_date'):
            entry['date'] = first['release_date'][:10]
            entry['type'] = first.get('type')
        if entry:
            out[mk] = entry
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=None)
    ap.add_argument('--workers', type=int, default=16)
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
    done = {p.stem for p in CACHE_DIR.glob('*.json')}
    todo = [t for t in ids if t not in done]
    log.info(f'{len(ids):,} films with TMDB id; {len(ids) - len(todo):,} cached; {len(todo):,} to fetch')

    local = threading.local()
    lock = threading.Lock()
    stats = {'with_data': 0, 'none': 0, 'failed': 0}

    def session():
        if not hasattr(local, 's'):
            local.s = requests.Session()
            local.s.headers.update({'Authorization': f'Bearer {token}', 'Accept': 'application/json'})
        return local.s

    def fetch(tmdb_id: str):
        url = f'https://api.themoviedb.org/3/movie/{tmdb_id}/release_dates'
        key = 'failed'
        for attempt in range(6):
            try:
                r = session().get(url, timeout=30)
                if r.status_code in (200, 404):
                    data = trim(r.json().get('results') or []) if r.status_code == 200 else {}
                    (CACHE_DIR / f'{tmdb_id}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
                    key = 'with_data' if data else 'none'
                    break
                if r.status_code == 429:
                    time.sleep(int(r.headers.get('Retry-After', 10)))
                    continue
                time.sleep(_BACKOFF[min(attempt, 4)])
            except Exception:
                time.sleep(_BACKOFF[min(attempt, 4)])
        time.sleep(0.05)
        with lock:
            stats[key] += 1
            n = sum(stats.values())
            if n % 2000 == 0 or n == len(todo):
                log.info(f'  {n:,}/{len(todo):,}  {stats}')

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        list(pool.map(fetch, todo))

    log.info(f'PHASE 8 (release dates and age ratings) COMPLETE  {stats}  (rerun to retry failures)')


if __name__ == '__main__':
    main()
