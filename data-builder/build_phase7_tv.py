#!/usr/bin/env python3
"""
Phase 7: TV series. Picks the most-voted IMDb series and fetches everything the site shows from TMDB.

Steps (each cached and resumable; rerun to continue or to retry failures):
  1. list     IMDb title.basics + title.ratings → tvSeries / tvMiniSeries, top N by votes
              → cache/tv_imdb.json
  2. find     TMDB /find/{imdb id} → TMDB tv id               → cache/tmdb_tv_find.json
  3. details  TMDB /tv/{id} + aggregate_credits, videos, watch/providers, keywords, content_ratings
              → cache/tmdb_tv/{id}.json (trimmed)
  4. seasons  TMDB /tv/{id}/season/{n} → episodes             → cache/tmdb_tv_seasons/{id}/{n}.json (trimmed)

compile_tv_data.py turns the cache into public/data/tv/, search/tv.json and people-tv/.

Usage:
  python build_phase7_tv.py                 # everything, top 10,000 series
  python build_phase7_tv.py --top 200       # test run
  python build_phase7_tv.py --steps details --max-age 25   # refresh details (new seasons, providers)
"""
import argparse
import gzip
import csv
import json
import logging
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

logging.basicConfig(level=logging.INFO, format='%(asctime)s  %(levelname)-8s  %(message)s', datefmt='%H:%M:%S')
log = logging.getLogger(__name__)
csv.field_size_limit(min(sys.maxsize, 2147483647))

HERE = Path(__file__).parent
CACHE = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder/cache')
LIST_FILE = CACHE / 'tv_imdb.json'
FIND_FILE = CACHE / 'tmdb_tv_find.json'
DETAILS_DIR = CACHE / 'tmdb_tv'
SEASONS_DIR = CACHE / 'tmdb_tv_seasons'
API = 'https://api.themoviedb.org/3'
MARKETS = ['IN', 'US', 'GB', 'JP', 'KR', 'AU']
OFFER_TYPES = {'flatrate': 'subscription', 'free': 'free', 'ads': 'ad_supported', 'rent': 'rent', 'buy': 'buy'}
KEY_CREW_JOBS = {'Creator', 'Executive Producer', 'Director', 'Writer', 'Screenplay', 'Original Music Composer',
                 'Director of Photography', 'Showrunner', 'Novel', 'Comic Book', 'Story'}
MAX_SEASONS = 60
_BACKOFF = [5, 10, 20, 40, 80]


# ─── Step 1: IMDb list ────────────────────────────────────────────────────────

def tsv(path: Path):
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        for row in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
            yield row


def step_list(top: int, min_votes: int) -> list:
    imdb_dir = Path(json.loads((HERE / 'config' / 'settings.json').read_text(encoding='utf-8'))['imdb_dir'])
    log.info('Reading title.ratings …')
    votes = {r['tconst']: (float(r['averageRating']), int(r['numVotes']))
             for r in tsv(imdb_dir / 'title.ratings.tsv.gz') if int(r['numVotes']) >= min_votes}
    log.info(f'  {len(votes):,} titles with {min_votes}+ votes; reading title.basics …')
    series = []
    for r in tsv(imdb_dir / 'title.basics.tsv.gz'):
        if r['titleType'] not in ('tvSeries', 'tvMiniSeries') or r['tconst'] not in votes or r['isAdult'] == '1':
            continue
        n = lambda v: None if v == '\\N' else v
        rating, nv = votes[r['tconst']]
        series.append({
            'imdb': r['tconst'], 'type': r['titleType'], 'title': r['primaryTitle'],
            'originalTitle': r['originalTitle'],
            'startYear': int(r['startYear']) if n(r['startYear']) else None,
            'endYear': int(r['endYear']) if n(r['endYear']) else None,
            'runtime': int(r['runtimeMinutes']) if n(r['runtimeMinutes']) and r['runtimeMinutes'].isdigit() else None,
            'genres': r['genres'].split(',') if n(r['genres']) else [],
            'rating': rating, 'votes': nv,
        })
    series.sort(key=lambda s: -s['votes'])
    series = series[:top]
    LIST_FILE.write_text(json.dumps(series, ensure_ascii=False), encoding='utf-8')
    log.info(f'  {len(series):,} series → {LIST_FILE.name} (last has {series[-1]["votes"]:,} votes)')
    return series


# ─── HTTP ─────────────────────────────────────────────────────────────────────

class Tmdb:
    def __init__(self, token: str):
        self.token = token
        self.local = threading.local()

    def get(self, path: str, **params):
        """JSON for 200, None for 404; raises after repeated failures."""
        if not hasattr(self.local, 's'):
            self.local.s = requests.Session()
            self.local.s.headers.update({'Authorization': f'Bearer {self.token}', 'Accept': 'application/json'})
        for attempt in range(6):
            try:
                r = self.local.s.get(f'{API}{path}', params=params, timeout=30)
                if r.status_code == 200:
                    time.sleep(0.05)
                    return r.json()
                if r.status_code == 404:
                    return None
                if r.status_code == 429:
                    time.sleep(int(r.headers.get('Retry-After', 10)))
                    continue
            except requests.RequestException:
                pass
            time.sleep(_BACKOFF[min(attempt, 4)])
        raise RuntimeError(f'TMDB {path} failed')


def run_pool(items, fn, workers: int, label: str):
    stats = {'ok': 0, 'missing': 0, 'failed': 0}
    lock = threading.Lock()

    def wrap(item):
        try:
            key = 'ok' if fn(item) else 'missing'
        except Exception as e:  # noqa: BLE001 — logged and counted; a rerun retries it
            key = 'failed'
            if stats['failed'] < 5:
                log.warning(f'  {label} {item}: {e}')
        with lock:
            stats[key] += 1
            n = sum(stats.values())
            if n % 500 == 0 or n == len(items):
                log.info(f'  {label} {n:,}/{len(items):,}  {stats}')

    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(wrap, items))
    return stats


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    tmp.replace(path)


# ─── Step 2: find TMDB ids ────────────────────────────────────────────────────

def step_find(api: Tmdb, series: list, workers: int) -> dict:
    found = json.loads(FIND_FILE.read_text(encoding='utf-8')) if FIND_FILE.exists() else {}
    todo = [s['imdb'] for s in series if s['imdb'] not in found]
    log.info(f'find: {len(series) - len(todo):,} known, {len(todo):,} to look up')
    lock = threading.Lock()

    def one(imdb):
        data = api.get(f'/find/{imdb}', external_source='imdb_id') or {}
        hits = data.get('tv_results') or []
        with lock:
            found[imdb] = hits[0]['id'] if hits else None
            if len(found) % 500 == 0:
                write_json(FIND_FILE, found)
        return bool(hits)

    run_pool(todo, one, workers, 'find')
    write_json(FIND_FILE, found)
    return found


# ─── Step 3: details ──────────────────────────────────────────────────────────

def trim_providers(results: dict) -> dict:
    out = {}
    for mk in MARKETS:
        r = results.get(mk)
        if not r:
            continue
        entry = {'link': r.get('link')}
        for src, dst in OFFER_TYPES.items():
            offers = sorted(r.get(src) or [], key=lambda p: p.get('display_priority', 99))
            if offers:
                entry[dst] = [[p['provider_name'], p.get('logo_path')] for p in offers]
        if len(entry) > 1:
            out[mk] = entry
    return out


def trim_details(d: dict) -> dict:
    credits = d.get('aggregate_credits') or {}
    cast = []
    for c in (credits.get('cast') or [])[:40]:
        roles = sorted(c.get('roles') or [], key=lambda r: -(r.get('episode_count') or 0))
        cast.append({
            'id': c['id'], 'name': c['name'], 'profile': c.get('profile_path'),
            'character': ' / '.join(r['character'] for r in roles[:2] if r.get('character')),
            'episodes': c.get('total_episode_count') or 0,
        })
    crew = []
    for c in sorted(credits.get('crew') or [], key=lambda c: -(c.get('total_episode_count') or 0)):
        jobs = [j['job'] for j in c.get('jobs') or [] if j.get('job') in KEY_CREW_JOBS]
        if jobs:
            crew.append({'id': c['id'], 'name': c['name'], 'profile': c.get('profile_path'),
                         'job': jobs[0], 'episodes': c.get('total_episode_count') or 0})
        if len(crew) >= 25:
            break
    videos = [v for v in (d.get('videos') or {}).get('results') or []
              if v.get('site') == 'YouTube' and v.get('type') in ('Trailer', 'Teaser')]
    videos.sort(key=lambda v: (v.get('type') != 'Trailer', not v.get('official'), v.get('published_at') or ''))
    ratings = {r['iso_3166_1']: r['rating'] for r in (d.get('content_ratings') or {}).get('results') or []
               if r.get('rating')}
    ep = lambda e: e and {'season': e.get('season_number'), 'episode': e.get('episode_number'),
                          'name': e.get('name'), 'airDate': e.get('air_date')}
    return {
        'id': d['id'], 'name': d.get('name'), 'originalName': d.get('original_name'),
        'overview': d.get('overview'), 'tagline': d.get('tagline') or None,
        'firstAirDate': d.get('first_air_date') or None, 'lastAirDate': d.get('last_air_date') or None,
        'status': d.get('status'), 'kind': d.get('type'), 'inProduction': d.get('in_production'),
        'seasonCount': d.get('number_of_seasons'), 'episodeCount': d.get('number_of_episodes'),
        'runtime': (d.get('episode_run_time') or [None])[0],
        'genres': [g['name'] for g in d.get('genres') or []],
        'networks': [[n['name'], n.get('logo_path')] for n in d.get('networks') or []],
        'createdBy': [{'id': c['id'], 'name': c['name'], 'profile': c.get('profile_path')} for c in d.get('created_by') or []],
        'countries': d.get('origin_country') or [], 'language': d.get('original_language'),
        'poster': d.get('poster_path'), 'backdrop': d.get('backdrop_path'),
        'tmdbRating': d.get('vote_average'), 'tmdbVotes': d.get('vote_count'),
        'seasons': [{'number': s['season_number'], 'name': s.get('name'), 'episodes': s.get('episode_count') or 0,
                     'airDate': s.get('air_date') or None, 'poster': s.get('poster_path')}
                    for s in d.get('seasons') or []],
        'lastEpisode': ep(d.get('last_episode_to_air')), 'nextEpisode': ep(d.get('next_episode_to_air')),
        'cast': cast, 'crew': crew,
        'trailers': [v['key'] for v in videos[:3]],
        'keywords': [k['name'] for k in ((d.get('keywords') or {}).get('results') or [])[:15]],
        'certification': {k: v for k, v in ratings.items() if k in MARKETS},
        'availability': trim_providers((d.get('watch/providers') or {}).get('results') or {}),
        'fetchedAt': time.strftime('%Y-%m-%d'),
    }


def step_details(api: Tmdb, ids: list, workers: int, max_age: float | None):
    cutoff = time.time() - max_age * 86400 if max_age is not None else None
    stale = lambda f: not f.exists() or (cutoff is not None and f.stat().st_mtime < cutoff)
    todo = [i for i in ids if stale(DETAILS_DIR / f'{i}.json')]
    log.info(f'details: {len(ids) - len(todo):,} cached, {len(todo):,} to fetch')

    def one(tv_id):
        d = api.get(f'/tv/{tv_id}', append_to_response='aggregate_credits,videos,watch/providers,keywords,content_ratings')
        if not d:
            return False
        write_json(DETAILS_DIR / f'{tv_id}.json', trim_details(d))
        return True

    run_pool(todo, one, workers, 'details')


# ─── Step 4: seasons and episodes ─────────────────────────────────────────────

def trim_season(s: dict) -> dict:
    return {
        'number': s.get('season_number'), 'name': s.get('name'), 'airDate': s.get('air_date') or None,
        'overview': s.get('overview') or None, 'poster': s.get('poster_path'),
        # [number, name, air date, runtime, rating, votes, still, overview]
        'episodes': [[e.get('episode_number'), e.get('name'), e.get('air_date'), e.get('runtime'),
                      round(e.get('vote_average') or 0, 1), e.get('vote_count') or 0, e.get('still_path'),
                      (e.get('overview') or '')[:420]]
                     for e in s.get('episodes') or []],
    }


def step_seasons(api: Tmdb, ids: list, workers: int, refresh_current: bool):
    todo = []
    for tv_id in ids:
        f = DETAILS_DIR / f'{tv_id}.json'
        if not f.exists():
            continue
        d = json.loads(f.read_text(encoding='utf-8'))
        seasons = [s['number'] for s in d['seasons'] if s['episodes'] > 0][-MAX_SEASONS:]
        latest = max(seasons, default=None)
        for n in seasons:
            path = SEASONS_DIR / str(tv_id) / f'{n}.json'
            # A running show's latest season gains episodes; refetch it when its details were refreshed
            current = refresh_current and n == latest and d.get('inProduction') and \
                path.exists() and path.stat().st_mtime < f.stat().st_mtime
            if not path.exists() or current:
                todo.append((tv_id, n))
    log.info(f'seasons: {len(todo):,} to fetch')

    def one(item):
        tv_id, n = item
        s = api.get(f'/tv/{tv_id}/season/{n}')
        if not s:
            return False
        write_json(SEASONS_DIR / str(tv_id) / f'{n}.json', trim_season(s))
        return True

    run_pool(todo, one, workers, 'seasons')


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--top', type=int, default=10000)
    ap.add_argument('--min-votes', type=int, default=500)
    ap.add_argument('--steps', default='list,find,details,seasons')
    ap.add_argument('--workers', type=int, default=8)
    ap.add_argument('--max-age', type=float, default=None, help='refetch details older than this many days')
    args = ap.parse_args()
    steps = set(args.steps.split(','))

    token = json.loads((HERE / 'config' / 'settings.json').read_text(encoding='utf-8'))['tmdb_token']
    api = Tmdb(token)

    if 'list' in steps or not LIST_FILE.exists():
        series = step_list(args.top, args.min_votes)
    else:
        series = json.loads(LIST_FILE.read_text(encoding='utf-8'))[:args.top]
    if 'find' in steps:
        found = step_find(api, series, args.workers)
    else:
        found = json.loads(FIND_FILE.read_text(encoding='utf-8'))
    ids = list(dict.fromkeys(found[s['imdb']] for s in series if found.get(s['imdb'])))
    log.info(f'{len(ids):,} series matched on TMDB')
    if 'details' in steps:
        step_details(api, ids, args.workers, args.max_age)
    if 'seasons' in steps:
        step_seasons(api, ids, args.workers, refresh_current=args.max_age is not None)
    log.info('PHASE 7 (TV series) COMPLETE — rerun to retry any failures')


if __name__ == '__main__':
    main()
