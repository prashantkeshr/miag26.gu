#!/usr/bin/env python3
"""
Phase 6: TMDB person details (biography, birthday, birthplace) for people with 3+ films on the site.

Reads  : movi/public/data/content/*.json         (cast/crew person ids per film)
         movie-data-builder/cache/tmdb_credits/   (TMDB person ids, matched by name within each film)
Writes : movie-data-builder/cache/tmdb_people/{tmdb_person_id}.json   (trimmed; cache-first, resumable)
         movie-data-builder/cache/person_tmdb_ids.json                 ({personId: tmdbPersonId}, used by compile)

Usage:
  python build_phase6_people.py                 # people with 3+ site films
  python build_phase6_people.py --min-films 2   # wider net
  python build_phase6_people.py --limit 100     # test run
"""
import argparse
import json
import logging
import re
import threading
import time
import unicodedata
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

logging.basicConfig(level=logging.INFO, format='%(asctime)s  %(levelname)-8s  %(message)s', datefmt='%H:%M:%S')
log = logging.getLogger(__name__)

HERE = Path(__file__).parent
CONTENT_DIR = HERE.parent / 'public' / 'data' / 'content'
CACHE_ROOT = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder/cache')
OUT_DIR = CACHE_ROOT / 'tmdb_people'
_BACKOFF = [5, 10, 20, 40, 80]


def name_key(name: str) -> str:
    nfkd = unicodedata.normalize('NFKD', (name or '').lower())
    return re.sub(r'[^a-z0-9]', '', ''.join(c for c in nfkd if not unicodedata.combining(c)))


def map_people() -> tuple[dict, dict]:
    """personId → TMDB person id, and personId → number of site films."""
    ids: dict[str, int] = {}
    films: dict[str, set] = defaultdict(set)
    for shard in CONTENT_DIR.glob('*.json'):
        for c in json.loads(shard.read_text(encoding='utf-8')):
            people = [(p['personId'], p['name']) for p in (c.get('cast') or []) + (c.get('crew') or [])]
            for pid, _ in people:
                films[pid].add(c['id'])
            tmdb = next((e['id'] for e in (c.get('externalIds') or []) if e.get('source') == 'tmdb'), None)
            credits_path = CACHE_ROOT / 'tmdb_credits' / f'{tmdb}.json'
            if not tmdb or not credits_path.exists():
                continue
            credits = json.loads(credits_path.read_text(encoding='utf-8'))
            by_name = {name_key(x['name']): x['id'] for x in credits.get('cast', []) + credits.get('crew', [])}
            for pid, name in people:
                if pid.startswith('t'):
                    ids[pid] = int(pid[1:])
                elif pid not in ids and name_key(name) in by_name:
                    ids[pid] = by_name[name_key(name)]
    return ids, {k: len(v) for k, v in films.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--min-films', type=int, default=3)
    ap.add_argument('--limit', type=int, default=None)
    ap.add_argument('--workers', type=int, default=8)
    args = ap.parse_args()

    token = json.loads((HERE / 'config' / 'settings.json').read_text(encoding='utf-8'))['tmdb_token']
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    log.info('Matching site people to TMDB person ids…')
    ids, counts = map_people()
    (CACHE_ROOT / 'person_tmdb_ids.json').write_text(json.dumps(ids, separators=(',', ':')), encoding='utf-8')
    # Most prolific first, so a partial run covers the people visitors are likeliest to open
    best: dict[int, int] = {}
    for p, n in counts.items():
        if n >= args.min_films and p in ids:
            best[ids[p]] = max(best.get(ids[p], 0), n)
    wanted = sorted(best, key=lambda t: -best[t])[: args.limit or None]
    todo = [t for t in wanted if not (OUT_DIR / f'{t}.json').exists()]
    log.info(f'{len(ids):,} people matched to TMDB; {len(wanted):,} with {args.min_films}+ films; {len(todo):,} to fetch')

    local = threading.local()
    lock = threading.Lock()
    stats = {'done': 0, 'missing': 0, 'failed': 0}

    def session():
        if not hasattr(local, 's'):
            local.s = requests.Session()
            local.s.headers.update({'Authorization': f'Bearer {token}', 'Accept': 'application/json'})
        return local.s

    def fetch(tmdb_id: int):
        key = 'failed'
        for attempt in range(6):
            try:
                r = session().get(f'https://api.themoviedb.org/3/person/{tmdb_id}', timeout=30)
                if r.status_code == 200:
                    d = r.json()
                    rec = {k: v for k, v in {
                        'bio': (d.get('biography') or '').strip() or None,
                        'birthday': d.get('birthday'),
                        'deathday': d.get('deathday'),
                        'birthplace': d.get('place_of_birth'),
                        'imdb': d.get('imdb_id'),
                        'photo': d.get('profile_path'),
                    }.items() if v}
                    (OUT_DIR / f'{tmdb_id}.json').write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
                    key = 'done'
                    break
                if r.status_code == 404:
                    (OUT_DIR / f'{tmdb_id}.json').write_text('{}', encoding='utf-8')
                    key = 'missing'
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

    log.info(f'PHASE 6 (people) COMPLETE  {stats}  (rerun to retry failures)')


if __name__ == '__main__':
    main()
