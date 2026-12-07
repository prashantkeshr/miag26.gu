#!/usr/bin/env python3
"""
Compile TV series (Phase 7 cache) into the site's static data. Runs in seconds to minutes and touches
only TV files, so it can run after the film compile or on its own.

Reads  : cache/tv_imdb.json, cache/tmdb_tv_find.json, cache/tmdb_tv/{id}.json, cache/tmdb_tv_seasons/{id}/{n}.json
Writes : public/data/tv/{last 3 digits}.json      {"TV-1399": series record}
         public/data/tv-seasons/{tmdb id}.json    {"seasons": [{number, name, airDate, overview, poster, episodes}]}
         public/data/search/tv.json               compact rows for search, Discover and rails
         public/data/search/tv-streaming-{market}.json   {provider: [tmdb ids]} (subscription, free, ads)
         public/data/people-tv/{shard}.json       {personId: {name, photo, credits: [[tv id, job, character, episodes]]}}

Usage: python compile_tv_data.py
"""
import json
import logging
import shutil
from collections import defaultdict

import compile_frontend_data as films
from compile_frontend_data import (CACHE_ROOT, MOVI_DATA, POSTER_PREFIX, MARKETS, OFFER_TYPES, STREAM_TYPES, _write,
                                   load_nm_by_tmdb, person_shard, load_release_languages, release_languages)

logging.basicConfig(level=logging.INFO, format='%(asctime)s  %(message)s', datefmt='%H:%M:%S')
log = logging.getLogger(__name__)

IMG = 'https://image.tmdb.org/t/p'
JOB_ROLE = {'Creator': 'creator', 'Showrunner': 'creator', 'Executive Producer': 'producer', 'Director': 'director',
            'Writer': 'writer', 'Screenplay': 'writer', 'Story': 'writer', 'Novel': 'writer', 'Comic Book': 'writer',
            'Original Music Composer': 'composer', 'Director of Photography': 'cinematographer'}


def tv_shard(tmdb_id: int) -> str:
    return str(tmdb_id)[-3:].rjust(3, '0')


def offers(avail: dict) -> dict:
    """Same shape as films: {market: [{p, t, l, u}]}"""
    out = {}
    for mk in MARKETS:
        m = avail.get(mk)
        if not m:
            continue
        lst = []
        for t in OFFER_TYPES:
            for name, logo in m.get(t) or []:
                o = {'p': name, 't': t}
                if logo: o['l'] = logo
                if m.get('link'): o['u'] = m['link']
                lst.append(o)
        if lst:
            out[mk] = lst
    return out


def main():
    nm_by_tmdb = load_nm_by_tmdb()
    films.RELEASE_LANGS.update(load_release_languages())
    pid = lambda tmdb_person: nm_by_tmdb.get(tmdb_person) or f't{tmdb_person}'
    imdb_list = json.loads((CACHE_ROOT / 'tv_imdb.json').read_text(encoding='utf-8'))
    found = json.loads((CACHE_ROOT / 'tmdb_tv_find.json').read_text(encoding='utf-8'))

    series, seen = [], set()
    for s in imdb_list:
        tmdb_id = found.get(s['imdb'])
        path = CACHE_ROOT / 'tmdb_tv' / f'{tmdb_id}.json'
        if not tmdb_id or tmdb_id in seen or not path.exists():
            continue
        seen.add(tmdb_id)
        series.append((s, json.loads(path.read_text(encoding='utf-8'))))
    log.info(f'{len(series):,} series with TMDB details (of {len(imdb_list):,} listed)')

    for d in ('tv', 'tv-seasons', 'people-tv'):
        shutil.rmtree(MOVI_DATA / d, ignore_errors=True)

    shards = defaultdict(dict)
    people = {}
    genres = sorted({g for s, _ in series for g in s['genres']})
    rows = []
    season_files = season_bytes = 0

    for s, d in series:
        tid = d['id']
        sid = f'TV-{tid}'
        cast = [{'personId': pid(c['id']), 'name': c['name'], 'character': c['character'] or None,
                 'profilePath': c['profile'], 'episodes': c['episodes']} for c in d['cast']]
        crew = [{'personId': pid(c['id']), 'name': c['name'], 'job': c['job'], 'profilePath': c['profile'],
                 'episodes': c['episodes']} for c in d['crew']]
        # Creators first, even when TMDB lists them only in created_by
        creators = [{'personId': pid(c['id']), 'name': c['name'], 'job': 'Creator', 'profilePath': c['profile'],
                     'episodes': 0} for c in d['createdBy']]
        crew = creators + [c for c in crew if c['personId'] not in {x['personId'] for x in creators}]

        seasons_dir = CACHE_ROOT / 'tmdb_tv_seasons' / str(tid)
        season_data = []
        for meta in d['seasons']:
            f = seasons_dir / f'{meta["number"]}.json'
            if f.exists():
                season_data.append(json.loads(f.read_text(encoding='utf-8')))
        # Specials (season 0) go last
        season_data.sort(key=lambda x: (x['number'] == 0, x['number']))
        if season_data:
            p = MOVI_DATA / 'tv-seasons' / f'{tid}.json'
            _write(p, {'seasons': season_data})
            season_files += 1
            season_bytes += p.stat().st_size

        rec = {
            'id': sid, 'tmdbId': tid, 'imdbId': s['imdb'],
            'title': s['title'], 'originalTitle': d['originalName'] if d['originalName'] != s['title'] else None,
            'mini': s['type'] == 'tvMiniSeries',
            'startYear': s['startYear'], 'endYear': s['endYear'],
            'status': d['status'], 'kind': d['kind'],
            'firstAirDate': d['firstAirDate'], 'lastAirDate': d['lastAirDate'],
            'overview': d['overview'] or '', 'tagline': d['tagline'],
            'genres': s['genres'], 'keywords': d['keywords'],
            'networks': [{'name': n, 'logo': l} for n, l in d['networks']],
            'countries': d['countries'], 'language': d['language'],
            'posterPath': f'{IMG}/w500{d["poster"]}' if d['poster'] else None,
            'backdropPath': f'{IMG}/original{d["backdrop"]}' if d['backdrop'] else None,
            'rating': s['rating'], 'votes': s['votes'],
            'tmdbRating': d['tmdbRating'], 'tmdbVotes': d['tmdbVotes'],
            'runtime': d['runtime'] or s['runtime'],
            'seasonCount': d['seasonCount'], 'episodeCount': d['episodeCount'],
            'seasons': [x for x in d['seasons'] if x['episodes'] > 0],
            'hasEpisodes': bool(season_data),
            'lastEpisode': d['lastEpisode'], 'nextEpisode': d['nextEpisode'],
            'cast': cast, 'crew': crew,
            'trailers': d['trailers'],
            'certification': d['certification'],
            'availability': offers(d['availability']),
            'releaseLanguages': release_languages(s['imdb'], d['language']),
            'updated': d['fetchedAt'],
        }
        shards[tv_shard(tid)][sid] = rec

        gmask = sum(1 << genres.index(g) for g in s['genres'])
        poster = d['poster'] or ''
        rows.append([tid, s['title'], s['startYear'] or 0, poster, gmask, s['rating'], s['votes'],
                     d['language'] or '', ' '.join(d['countries'][:3]), s['endYear'] or 0,
                     d['seasonCount'] or 0, 1 if rec['mini'] else 0, rec['originalTitle'] or '',
                     ' '.join(((rec['releaseLanguages'] or {}).get('IN') or [])[1:])])

        def credit(person_id, name, photo, job, character, episodes):
            p = people.setdefault(person_id, {'name': name, 'photo': photo, 'credits': []})
            if photo and not p['photo']:
                p['photo'] = photo
            p['credits'].append([tid, job, character, episodes])

        for c in cast:
            credit(c['personId'], c['name'], c['profilePath'], 'cast', c['character'], c['episodes'])
        for c in crew:
            credit(c['personId'], c['name'], c['profilePath'], JOB_ROLE.get(c['job'], 'crew'), c['job'], c['episodes'])

    for key, recs in shards.items():
        _write(MOVI_DATA / 'tv' / f'{key}.json', recs)

    rows.sort(key=lambda r: -r[6])
    _write(MOVI_DATA / 'search' / 'tv.json', {'v': 1, 'posterPrefix': POSTER_PREFIX, 'genres': genres, 'rows': rows})

    for mk in MARKETS:
        by_provider = defaultdict(list)
        for shard in shards.values():
            for rec in shard.values():
                seen = set()
                for o in rec['availability'].get(mk) or []:
                    if o['t'] in STREAM_TYPES and o['p'] not in seen:
                        seen.add(o['p'])
                        by_provider[o['p']].append(rec['tmdbId'])
        providers = {p: ids for p, ids in sorted(by_provider.items(), key=lambda kv: -len(kv[1])) if len(ids) >= 10}
        _write(MOVI_DATA / 'search' / f'tv-streaming-{mk}.json', {'v': 1, 'providers': providers})

    by_shard = defaultdict(dict)
    for person_id, p in people.items():
        by_shard[person_shard(person_id)][person_id] = p
    for key, recs in by_shard.items():
        _write(MOVI_DATA / 'people-tv' / f'{key}.json', recs)

    log.info(f'  tv/: {len(shards)} shards, {len(rows):,} series')
    log.info(f'  tv-seasons/: {season_files:,} files, {season_bytes / 1e6:,.0f} MB')
    log.info(f'  people-tv/: {len(people):,} people in {len(by_shard)} shards')
    log.info('TV COMPILE DONE')


if __name__ == '__main__':
    main()
