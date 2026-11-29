#!/usr/bin/env python3
"""
Compile Phase 1+2 data builder output → MOVI frontend static data files.

Reads  : output/movies/00.json, output/people/
Writes : movi/public/data/
  manifest.json
  search/index.json        (top 50K by IMDb votes, for Fuse.js)
  content/{shard}.json     (all 758K movies, 1000/shard, 5-char key)

Usage:
  python compile_frontend_data.py
  python compile_frontend_data.py --limit 5000  # dev/test run
"""
import json
import sys
import logging
import unicodedata
import re
import argparse
from pathlib import Path
from collections import defaultdict
from datetime import date, datetime, timezone

logging.basicConfig(level=logging.INFO, format='%(asctime)s  %(message)s', datefmt='%H:%M:%S')
log = logging.getLogger(__name__)

# ─── Paths ────────────────────────────────────────────────────────────────────

BUILDER_ROOT    = Path(__file__).parent
MOVI_DATA       = BUILDER_ROOT.parent / 'public' / 'data'
_ORIG_BUILDER   = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder')
OUTPUT_DIR      = _ORIG_BUILDER / 'output'

# ─── Lookup tables ────────────────────────────────────────────────────────────

COUNTRY_QID = {
    'Q30':'US','Q145':'GB','Q142':'FR','Q183':'DE','Q38':'IT','Q17':'JP',
    'Q884':'KR','Q668':'IN','Q96':'MX','Q16':'CA','Q155':'BR','Q408':'AU',
    'Q159':'RU','Q148':'CN','Q79':'EG','Q28':'HU','Q218':'RO','Q40':'AT',
    'Q29':'ES','Q35':'DK','Q36':'PL','Q55':'NL','Q77':'UY','Q78':'CH',
    'Q191':'EE','Q213':'CZ','Q214':'SK','Q222':'AL','Q224':'HR','Q229':'LV',
    'Q232':'BY','Q261':'MG','Q963':'NZ','Q851':'SA','Q858':'TR','Q878':'AE',
    'Q252':'ID','Q258':'ZA','Q264':'TZ','Q265':'KE','Q298':'CL','Q414':'AR',
    'Q419':'PE','Q420':'BO','Q421':'CO','Q424':'VE','Q733':'PY','Q750':'GT',
    'Q754':'HN','Q756':'NI','Q757':'CR','Q766':'PA','Q786':'CU','Q787':'JM',
    'Q790':'HT','Q800':'SV','Q811':'DO','Q843':'PK','Q869':'TH','Q928':'PH',
    'Q934':'KH','Q948':'TN','Q971':'LB','Q974':'JO','Q977':'MA','Q986':'DZ',
    'Q1000':'BW','Q1041':'SN','Q1049':'SO','Q1065':'LY','Q1101':'CG',
    'Q1246':'PG','Q1261':'MU','Q1385':'KG','Q1386':'KZ','Q1397':'MD',
    'Q1400':'AZ','Q1407':'AM','Q1410':'GE','Q1414':'UZ','Q1421':'TJ',
    'Q1476':'ET','Q1495':'CM','Q1498':'CD','Q1499':'CF','Q1527':'LR',
    'Q1540':'MR','Q1542':'GM','Q1548':'GN','Q1552':'GW','Q1560':'TD',
    'Q1065':'LY','Q974':'JO','Q928':'PH',
}

LANG_QID = {
    'Q1860':'en','Q1568':'hi','Q5287':'ja','Q9176':'ko','Q150':'fr',
    'Q188':'de','Q1321':'es','Q652':'it','Q9067':'pt','Q7737':'ru',
    'Q7850':'zh','Q5885':'bn','Q36236':'ta','Q7020':'te','Q32952':'mr',
    'Q8097':'gu','Q27175':'kn','Q36811':'ml','Q9240':'ur','Q9316':'pa',
    'Q33578':'or','Q36368':'ne','Q33057':'si','Q11059':'my','Q9074':'vi',
    'Q9129':'id','Q9237':'ms','Q33549':'tl','Q9043':'ar','Q9252':'fa',
    'Q8752':'tr','Q9087':'nl','Q9333':'ro','Q9402':'cs','Q9339':'sk',
    'Q7026':'ca','Q9292':'sv','Q9299':'no','Q9303':'da','Q9344':'fi',
    'Q9351':'hu','Q9358':'bg','Q9367':'sr','Q9375':'lt','Q9381':'lv',
    'Q9383':'et','Q9414':'sl','Q9417':'mk','Q9418':'sq','Q9412':'bs',
    'Q9306':'ru','Q9315':'uk','Q9327':'be','Q35564':'sw','Q36392':'am',
    'Q36643':'yo','Q35634':'ha','Q35469':'ig','Q2244':'zu',
}

SOURCE_DEFS = {
    'imdb':     {'id':'imdb',     'name':'IMDb',    'url':'https://www.imdb.com',          'license':'Personal non-commercial use'},
    'wikidata': {'id':'wikidata', 'name':'Wikidata','url':'https://www.wikidata.org',      'license':'CC0'},
    'tmdb':     {'id':'tmdb',     'name':'TMDB',    'url':'https://www.themoviedb.org',    'license':'CC BY-NC 4.0'},
}


# ─── Helpers ──────────────────────────────────────────────────────────────────

def normalize(text: str) -> str:
    nfkd = unicodedata.normalize('NFKD', text.lower())
    ascii_text = ''.join(c for c in nfkd if not unicodedata.combining(c))
    return re.sub(r'[^\w\s]', ' ', ascii_text).strip()


def shard_key(canonical_id: str) -> str:
    num = canonical_id.split('-')[1] if '-' in canonical_id else '00000000'
    return num[:5]


def _write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


# ─── People lookup ────────────────────────────────────────────────────────────

def build_people_lookup() -> dict:
    """nconst → name from people shards."""
    people_dir = _ORIG_BUILDER / 'output' / 'people'
    shards = sorted(people_dir.glob('*.json'))
    if not shards:
        log.warning('No people shards found, cast/crew names will be missing')
        return {}

    log.info(f'Building nconst→name lookup from {len(shards)} people shard(s)…')
    lookup = {}
    for shard_path in shards:
        with open(shard_path, 'r', encoding='utf-8') as f:
            people = json.load(f)
        for p in people:
            nconst = (p.get('identifiers') or {}).get('imdb')
            if nconst and p.get('name'):
                lookup[nconst] = p['name']
        log.info(f'  {shard_path.name}: {len(people):,} people → lookup size {len(lookup):,}')

    return lookup


# ─── Movie transform ──────────────────────────────────────────────────────────

def transform_movie(m: dict, people: dict) -> dict:
    imdb_id  = m.get('identifiers', {}).get('imdb', '')
    tmdb_id  = m.get('external_ids', {}).get('tmdb')
    wiki_id  = m.get('identifiers', {}).get('wikidata')
    imdb_rat = m.get('rating', {}).get('imdb', {}) or {}
    tmdb_rat = m.get('rating', {}).get('tmdb', {}) or {}

    # Ratings array
    ratings = []
    if imdb_rat.get('score'):
        ratings.append({'source':'IMDb', 'value':imdb_rat['score'], 'scale':10, 'count':imdb_rat.get('votes')})
    if tmdb_rat.get('score'):
        ratings.append({'source':'TMDB', 'value':tmdb_rat['score'], 'scale':10, 'count':tmdb_rat.get('votes')})

    # External IDs
    ext_ids = []
    if imdb_id:
        ext_ids.append({'source':'imdb', 'id':imdb_id, 'url':f'https://www.imdb.com/title/{imdb_id}'})
    if tmdb_id:
        ext_ids.append({'source':'tmdb', 'id':tmdb_id, 'url':f'https://www.themoviedb.org/movie/{tmdb_id}'})
    if wiki_id:
        ext_ids.append({'source':'wikidata', 'id':wiki_id})

    # Countries / languages
    countries = [COUNTRY_QID[q] for q in m.get('countries', []) if q in COUNTRY_QID]
    languages = [LANG_QID[q]    for q in m.get('languages', []) if q in LANG_QID]

    # Deduplicate countries/languages
    countries = list(dict.fromkeys(countries))
    languages = list(dict.fromkeys(languages))

    # People
    ppl = m.get('people', {}) or {}
    directors = [people.get(n, n) for n in (ppl.get('directors') or [])]
    writers   = [people.get(n, n) for n in (ppl.get('writers')   or [])]
    cast_raw  = ppl.get('cast') or []
    cast = [
        {'personId': n, 'name': people.get(n, n), 'order': i + 1}
        for i, n in enumerate(cast_raw[:10])
    ]

    # Aliases (keep first 10 non-duplicate non-primary titles)
    primary = m['title']['primary'] or ''
    seen = {primary.lower()}
    alt_titles = []
    for a in m['title'].get('aliases', []):
        t = (a.get('title') or '').strip()
        if t and t.lower() not in seen:
            alt_titles.append(t)
            seen.add(t.lower())
            if len(alt_titles) >= 10:
                break

    # Sources
    sources = [SOURCE_DEFS[s] for s in (m.get('sources') or []) if s in SOURCE_DEFS]

    poster   = m.get('poster_url')
    backdrop = m.get('backdrop_url')

    return {
        'id':              m['id'],
        'type':            m.get('type', 'movie'),
        'title':           primary,
        'originalTitle':   m['title'].get('original') or None,
        'year':            (m.get('release') or {}).get('year') or 0,
        'runtime':         (m.get('release') or {}).get('runtime_minutes') or None,
        'genres':          m.get('genres') or [],
        'countries':       countries,
        'languages':       languages,
        'posterPath':      poster,
        'backdropPath':    backdrop,
        'overview':        m.get('description') or '',
        'tagline':         m.get('tagline') or None,
        'rating':          imdb_rat.get('score') or None,
        'popularity':      imdb_rat.get('votes') or 0,
        'ratings':         ratings or None,
        'alternativeTitles': alt_titles or None,
        'keywords':        m.get('keywords') or None,
        'productionCompanies': None,
        'directors':       directors or None,
        'writers':         writers or None,
        'cast':            cast or None,
        'trailers':        m.get('trailers') or None,
        'externalIds':     ext_ids or None,
        'sources':         sources or None,
        'lastUpdated':     (m.get('data_quality') or {}).get('last_updated'),
    }


def to_search_entry(c: dict) -> dict:
    return {
        'id':              c['id'],
        'type':            'content',
        'title':           c['title'],
        'normalizedTitle': normalize(c['title']),
        'year':            c['year'] or None,
        'contentType':     'movie',
        'posterPath':      c.get('posterPath'),
        'genres':          c.get('genres') or [],
        'rating':          c.get('rating'),
        'popularity':      c.get('popularity') or 0,
    }


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=None,
                        help='Hard cap on input rows (preserves input order)')
    parser.add_argument('--top', type=int, default=None,
                        help='Keep top-N by IMDb votes (sorted). '
                             'Use --top 50000 for a ~40MB slim deploy build.')
    args = parser.parse_args()

    log.info('=' * 60)
    log.info('MOVI compile: data-builder output → frontend static data')
    log.info('=' * 60)

    # Build people lookup
    people = build_people_lookup()

    # Load movies shard
    shard_path = OUTPUT_DIR / 'movies' / '00.json'
    log.info(f'Loading {shard_path} …')
    with open(shard_path, 'r', encoding='utf-8') as f:
        raw_movies = json.load(f)
    log.info(f'  {len(raw_movies):,} movies loaded')

    if args.limit:
        raw_movies = raw_movies[:args.limit]
        log.info(f'  Limiting to {len(raw_movies):,}')

    if args.top:
        raw_movies.sort(
            key=lambda m: (m.get('rating') or {}).get('imdb', {}).get('votes') or 0,
            reverse=True,
        )
        raw_movies = raw_movies[:args.top]
        log.info(f'  Top {len(raw_movies):,} by IMDb votes (slim deploy build)')

    # Transform all movies
    log.info('Transforming movies…')
    shards: dict[str, list] = defaultdict(list)
    all_content = []
    for i, m in enumerate(raw_movies):
        content = transform_movie(m, people)
        shards[shard_key(content['id'])].append(content)
        all_content.append(content)
        if (i + 1) % 50000 == 0:
            log.info(f'  {i+1:,} / {len(raw_movies):,} transformed')

    log.info(f'  Done. {len(all_content):,} movies → {len(shards)} shards')

    # Write content shards
    log.info(f'Writing content shards to {MOVI_DATA / "content"} …')
    for key, movies in shards.items():
        _write(MOVI_DATA / 'content' / f'{key}.json', movies)
    log.info(f'  {len(shards)} shard files written')

    # Build search index (top 50K by popularity)
    log.info('Building search index (top 50K by IMDb votes)…')
    sorted_content = sorted(all_content, key=lambda c: c.get('popularity') or 0, reverse=True)
    search_index = [to_search_entry(c) for c in sorted_content[:50000]]
    _write(MOVI_DATA / 'search' / 'index.json', search_index)
    log.info(f'  {len(search_index):,} entries written')

    # Write manifest
    with_poster   = sum(1 for c in all_content if c.get('posterPath'))
    with_overview = sum(1 for c in all_content if c.get('overview'))
    with_tmdb     = sum(1 for c in all_content if any(
        e['source'] == 'tmdb' for e in (c.get('externalIds') or [])))

    manifest = {
        'version':              '2.0.0',
        'schemaVersion':        '2.0',
        'generatedAt':          datetime.now(timezone.utc).isoformat(),
        'contentCount':         len(all_content),
        'peopleCount':          len(people),
        'providerCount':        8,
        'marketCount':          6,
        'availabilityCount':    0,
        'tmdbEnriched':         with_tmdb,
        'withPoster':           with_poster,
        'withOverview':         with_overview,
        'datasets': {
            'content': {
                'path': 'data/content/',
                'count': len(all_content),
                'shards': len(shards),
                'lastUpdated': date.today().isoformat(),
            }
        },
        'searchIndexes': {
            'main': {
                'path': 'data/search/index.json',
                'type': 'fuse',
                'entryCount': len(search_index),
                'lastUpdated': date.today().isoformat(),
            }
        },
        'marketPacks':          {},
        'supportedMarkets':     ['IN','US','GB','JP','KR','AU'],
        'supportedLanguages':   ['en','hi','ja','ko','fr','de','es','it','pt','ru','zh'],
        'lastContentUpdate':    date.today().isoformat(),
        'lastAvailabilityUpdate': None,
    }
    _write(MOVI_DATA / 'manifest.json', manifest)
    log.info('manifest.json written')

    log.info('=' * 60)
    log.info('COMPILE COMPLETE')
    log.info(f'  Movies        : {len(all_content):,}')
    log.info(f'  With poster   : {with_poster:,}  ({with_poster/max(len(all_content),1)*100:.1f}%)')
    log.info(f'  With overview : {with_overview:,}  ({with_overview/max(len(all_content),1)*100:.1f}%)')
    log.info(f'  TMDB-enriched : {with_tmdb:,}')
    log.info(f'  Content shards: {len(shards)}')
    log.info(f'  Search index  : {len(search_index):,}')
    log.info(f'  Output        : {MOVI_DATA}')
    log.info('=' * 60)


if __name__ == '__main__':
    main()
