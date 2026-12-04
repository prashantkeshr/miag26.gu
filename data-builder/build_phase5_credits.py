#!/usr/bin/env python3
"""
Phase 5: TMDB credits (cast photos, character names, crew photos)

Reads  : movi/public/data/content/*.json   (the compiled site films, for TMDB ids)
Writes : movie-data-builder/cache/tmdb_credits/{tmdb_id}.json  (trimmed, cache-first, resumable)

compile_frontend_data.py matches these credits to IMDb people by name within each film
and adds profilePath + character to cast, and profilePath to person pages.

Usage:
  python build_phase5_credits.py               # all site films
  python build_phase5_credits.py --limit 200   # test run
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
CACHE_DIR = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder/cache/tmdb_credits')
CREW_JOBS = {'Director', 'Screenplay', 'Writer', 'Story', 'Novel', 'Author', 'Original Music Composer', 'Director of Photography'}
_BACKOFF = [5, 10, 20, 40, 80]


def trim(data: dict) -> dict:
    cast = [{'id': c['id'], 'name': c.get('name'), 'character': c.get('character') or None,
             'profile': c.get('profile_path'), 'order': c.get('order')}
            for c in (data.get('cast') or [])[:20]]
    crew = [{'id': c['id'], 'name': c.get('name'), 'job': c.get('job'), 'profile': c.get('profile_path')}
            for c in (data.get('crew') or []) if c.get('job') in CREW_JOBS]
    return {'cast': cast, 'crew': crew}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=None)
    ap.add_argument('--workers', type=int, default=4)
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
    todo = [t for t in ids if not (CACHE_DIR / f'{t}.json').exists()]
    log.info(f'{len(ids):,} films with TMDB id; {len(ids) - len(todo):,} cached; {len(todo):,} to fetch')

    local = threading.local()
    lock = threading.Lock()
    stats = {'done': 0, 'failed': 0, 'missing': 0}

    def session():
        if not hasattr(local, 's'):
            local.s = requests.Session()
            local.s.headers.update({'Authorization': f'Bearer {token}', 'Accept': 'application/json'})
        return local.s

    def fetch(tmdb_id: str):
        url = f'https://api.themoviedb.org/3/movie/{tmdb_id}/credits'
        for attempt in range(6):
            try:
                r = session().get(url, timeout=30)
                if r.status_code == 200:
                    (CACHE_DIR / f'{tmdb_id}.json').write_text(json.dumps(trim(r.json()), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
                    key = 'done'
                    break
                if r.status_code == 404:
                    (CACHE_DIR / f'{tmdb_id}.json').write_text('{"cast":[],"crew":[]}', encoding='utf-8')
                    key = 'missing'
                    break
                if r.status_code == 429:
                    time.sleep(int(r.headers.get('Retry-After', 10)))
                    continue
                time.sleep(_BACKOFF[min(attempt, 4)])
            except Exception:
                time.sleep(_BACKOFF[min(attempt, 4)])
        else:
            key = 'failed'
        time.sleep(0.1)
        with lock:
            stats[key] += 1
            n = sum(stats.values())
            if n % 2000 == 0 or n == len(todo):
                log.info(f'  {n:,}/{len(todo):,}  {stats}')

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        list(pool.map(fetch, todo))

    log.info(f'PHASE 5 (credits) COMPLETE  {stats}  (rerun to retry failures)')


if __name__ == '__main__':
    main()
