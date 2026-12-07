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

from build_phase3_tmdb import best_trailer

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
    # Checked against TMDB's original language for films listing a single Wikidata language (2026-12-07)
    'Q13955':'ar','Q9610':'bn','Q9303':'bs',
    'Q9056':'cs','Q9035':'da','Q188':'de','Q9129':'el','Q1860':'en',
    'Q7976':'en','Q1321':'es','Q8752':'eu','Q9168':'fa','Q1412':'fi',
    'Q150':'fr','Q9288':'he','Q1568':'hi','Q9067':'hu','Q9240':'id',
    'Q294':'is','Q652':'it','Q5287':'ja','Q33673':'kn','Q9176':'ko',
    'Q36368':'ku','Q36236':'ml','Q1571':'mr',
    'Q7411':'nl','Q9043':'no','Q58635':'pa',
    'Q809':'pl','Q5146':'pt','Q750553':'pt','Q7913':'ro','Q7737':'ru',
    'Q9299':'sr','Q9027':'sv',
    'Q5885':'ta','Q8097':'te','Q9217':'th','Q256':'tr',
    'Q9186':'yue','Q7033959':'yue','Q9192':'zh','Q7850':'zh',
    'Q727694':'zh','Q24841726':'zh','Q262828':'zh',
}

SOURCE_DEFS = {
    'imdb':     {'id':'imdb',     'name':'IMDb',    'url':'https://www.imdb.com',          'license':'Personal non-commercial use'},
    'wikidata': {'id':'wikidata', 'name':'Wikidata','url':'https://www.wikidata.org',      'license':'CC0'},
    'tmdb':     {'id':'tmdb',     'name':'TMDB',    'url':'https://www.themoviedb.org',    'license':'CC BY-NC 4.0'},
}


POSTER_PREFIX = 'https://image.tmdb.org/t/p/w500'
SEARCH_CORE = 8000

# ─── Helpers ──────────────────────────────────────────────────────────────────

def normalize(text: str) -> str:
    nfkd = unicodedata.normalize('NFKD', text.lower())
    ascii_text = ''.join(c for c in nfkd if not unicodedata.combining(c))
    return re.sub(r'[^\w\s]', ' ', ascii_text).strip()


def shard_key(canonical_id: str) -> str:
    """First six digits of MOV-00305635 → 003056 (100 ids per file, ~7 site films)."""
    num = canonical_id.split('-')[1] if '-' in canonical_id else '00000000'
    return num[:6]


def _write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


# ─── People lookup ────────────────────────────────────────────────────────────

def build_people_lookup(needed: set | None = None) -> dict:
    """nconst → {name, born, died, professions} from people shards (only `needed` ids if given)."""
    people_dir = _ORIG_BUILDER / 'output' / 'people'
    shards = sorted(people_dir.glob('*.json'))
    if not shards:
        log.warning('No people shards found, cast/crew names will be missing')
        return {}

    log.info(f'Loading people from {len(shards)} shard(s)…')
    lookup = {}
    for shard_path in shards:
        with open(shard_path, 'r', encoding='utf-8') as f:
            people = json.load(f)
        for p in people:
            nconst = (p.get('identifiers') or {}).get('imdb')
            if nconst and p.get('name') and (needed is None or nconst in needed):
                lookup[nconst] = {'name': p['name'], 'born': p.get('birth_year'), 'died': p.get('death_year'),
                                  'professions': p.get('professions') or []}
        del people
        log.info(f'  {shard_path.name}: lookup size {len(lookup):,}')
    return lookup


# ─── TMDB extras: credits, collections, availability ─────────────────────────

CACHE_ROOT = _ORIG_BUILDER / 'cache'
MARKETS = ['IN', 'US', 'GB', 'JP', 'KR', 'AU']
ROLE_FOR_JOB = {'Director': 'director', 'Screenplay': 'writer', 'Writer': 'writer', 'Story': 'writer',
                'Novel': 'writer', 'Author': 'writer', 'Original Music Composer': 'composer',
                'Director of Photography': 'cinematographer'}


def name_key(name: str) -> str:
    return re.sub(r'[^a-z0-9]', '', normalize(name or ''))


def load_nm_by_tmdb() -> dict:
    """TMDB person id → IMDb nm id, from Phase 6's mapping (unambiguous ones only). Lets a TMDB credit
    whose name didn't match the film's IMDb credits still join the person's IMDb record, so one person
    doesn't appear twice (nm0000217 and t1032 are both Martin Scorsese)."""
    path = CACHE_ROOT / 'person_tmdb_ids.json'
    if not path.exists():
        return {}
    by_tmdb: dict[int, set] = defaultdict(set)
    for pid, tmdb in json.loads(path.read_text(encoding='utf-8')).items():
        if pid.startswith('nm'):
            by_tmdb[tmdb].add(pid)
    return {t: next(iter(ids)) for t, ids in by_tmdb.items() if len(ids) == 1}


NM_BY_TMDB: dict = {}

# IMDb id → {market: [language codes]} from build_release_languages.py
RELEASE_LANGS: dict = {}


def load_release_languages() -> dict:
    path = CACHE_ROOT / 'release_languages.json'
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}


def release_languages(imdb_id: str, original: str | None) -> dict | None:
    """{market: [original language first, then the other language versions released there]}"""
    found = RELEASE_LANGS.get(imdb_id)
    if not found:
        return None
    # Only India's lists are real evidence of language versions (Hindi, Tamil, Telugu… dubs). Elsewhere
    # IMDb gives almost every film a title in the local language (US Spanish, Japanese), and in India an
    # English display title, so English counts only as the original.
    out = {}
    for mk, langs in found.items():
        if mk != 'IN':
            continue
        lst = ([original] if original else []) + [l for l in langs if l != original and l != 'en']
        if len(lst) > 1:
            out[mk] = lst
    return out or None


def load_credits(tmdb_id) -> dict | None:
    if not tmdb_id:
        return None
    p = CACHE_ROOT / 'tmdb_credits' / f'{tmdb_id}.json'
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else None


def load_tmdb_extras(tmdb_id) -> tuple[dict | None, list | None, dict]:
    """(belongs_to_collection, [best YouTube trailer], facts) from the cached TMDB movie record.
    facts: releaseDate, budget, revenue (US dollars; tiny placeholder values dropped), companies,
    homepage, spoken language codes, production country codes, original language."""
    if not tmdb_id:
        return None, None, {}
    p = CACHE_ROOT / 'tmdb' / f'{tmdb_id}.json'
    if not p.exists():
        return None, None, {}
    try:
        data = json.loads(p.read_bytes()) or {}
    except Exception:
        return None, None, {}
    t = best_trailer((data.get('videos') or {}).get('results') or [])
    trailer = [{'site': 'youtube', 'key': t['key'], 'name': t.get('name', 'Trailer'),
                'type': (t.get('type') or 'Trailer').lower(), 'official': bool(t.get('official'))}] if t else None
    money = lambda v: v if isinstance(v, (int, float)) and v >= 10000 else None
    facts = {
        'releaseDate': data.get('release_date') or None,
        'budget': money(data.get('budget')),
        'revenue': money(data.get('revenue')),
        'companies': [c['name'] for c in data.get('production_companies') or [] if c.get('name')][:6],
        'homepage': data.get('homepage') or None,
        'spoken': [l['iso_639_1'] for l in data.get('spoken_languages') or [] if l.get('iso_639_1')],
        'countries': [c['iso_3166_1'] for c in data.get('production_countries') or [] if c.get('iso_3166_1')],
        'language': data.get('original_language') or None,
    }
    return data.get('belongs_to_collection'), trailer, facts


def load_release(tmdb_id) -> tuple[list | None, list | None]:
    """(certifications, releaseDates) per market from Phase 8 (TMDB release_dates)."""
    if not tmdb_id:
        return None, None
    p = CACHE_ROOT / 'tmdb_release' / f'{tmdb_id}.json'
    if not p.exists():
        return None, None
    data = json.loads(p.read_text(encoding='utf-8'))
    types = {1: 'premiere', 2: 'theatrical', 3: 'theatrical', 4: 'digital', 5: 'physical', 6: 'broadcast'}
    certs = [{'market': mk, 'rating': d['cert']} for mk, d in data.items() if d.get('cert')]
    dates = [{'market': mk, 'date': d['date'], 'type': types.get(d.get('type'), 'theatrical')}
             for mk, d in data.items() if d.get('date')]
    return certs or None, dates or None


OFFER_TYPES = ('subscription', 'free', 'ad_supported', 'rent', 'buy')


def load_availability(tmdb_id) -> dict | None:
    """{market: [{p: provider, t: type, l: logo path, u: TMDB watch link}]} from Phase 4 (TMDB watch/providers, data by JustWatch)."""
    if not tmdb_id:
        return None
    path = CACHE_ROOT / 'tmdb_providers' / f'{tmdb_id}.json'
    if not path.exists():
        return None
    data = json.loads(path.read_text(encoding='utf-8'))
    out = {}
    for mk in MARKETS:
        m = data.get(mk)
        if not m:
            continue
        offers = []
        for t in OFFER_TYPES:
            for name, logo in m.get(t) or []:
                o = {'p': name, 't': t}
                if logo: o['l'] = logo
                if m.get('link'): o['u'] = m['link']
                offers.append(o)
        if offers:
            out[mk] = offers
    return out or None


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

    # People: IMDb ids for directors/writers/cast, enriched with TMDB credits (photos, characters, full cast)
    ppl = m.get('people', {}) or {}
    pname = lambda n: (people.get(n) or {}).get('name', n)
    credits = load_credits(tmdb_id) or {'cast': [], 'crew': []}
    imdb_by_name = {}
    for n in (ppl.get('cast') or []) + (ppl.get('directors') or []) + (ppl.get('writers') or []):
        imdb_by_name.setdefault(name_key(pname(n)), n)

    def pid(tmdb_person: dict) -> str:
        return (imdb_by_name.get(name_key(tmdb_person.get('name')))
                or NM_BY_TMDB.get(tmdb_person['id']) or f"t{tmdb_person['id']}")

    if credits['cast']:
        cast = [{'personId': pid(c), 'name': c['name'], 'character': c.get('character') or None,
                 'profilePath': c.get('profile'), 'order': i + 1} for i, c in enumerate(credits['cast'][:15])]
    else:
        cast = [{'personId': n, 'name': pname(n), 'order': i + 1} for i, n in enumerate((ppl.get('cast') or [])[:10])]

    crew = []
    seen_crew = set()
    tmdb_crew = {(name_key(c['name']), ROLE_FOR_JOB.get(c['job'])): c for c in credits['crew']}
    for role, key in (('director', 'directors'), ('writer', 'writers')):
        for n in ppl.get(key) or []:
            t = tmdb_crew.get((name_key(pname(n)), role))
            crew.append({'personId': n, 'name': pname(n), 'role': role, 'profilePath': t and t.get('profile')})
            seen_crew.add((n, role))
    for c in credits['crew']:
        role = ROLE_FOR_JOB.get(c['job'])
        if role in ('composer', 'cinematographer') or (role and not ppl.get(role + 's')):
            k = (pid(c), role)
            if k not in seen_crew:
                seen_crew.add(k)
                crew.append({'personId': k[0], 'name': c['name'], 'role': role, 'profilePath': c.get('profile')})
    directors = [c['name'] for c in crew if c['role'] == 'director']
    writers = [c['name'] for c in crew if c['role'] == 'writer']
    coll, cached_trailer, facts = load_tmdb_extras(tmdb_id)
    certifications, release_dates = load_release(tmdb_id)
    # Wikidata's lists come first; TMDB fills gaps (Wikidata ids we don't map, films it lacks)
    if not languages and facts.get('language') and facts['language'] != 'xx':
        languages = [facts['language']]
    languages = list(dict.fromkeys(languages + [l for l in facts.get('spoken', []) if l != 'xx']))[:8]
    if not countries:
        countries = facts.get('countries', [])[:6]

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
        'productionCompanies': facts.get('companies') or None,
        'releaseDate':     facts.get('releaseDate'),
        'releaseDates':    release_dates,
        'certifications':  certifications,
        'budget':          facts.get('budget'),
        'revenue':         facts.get('revenue'),
        'homepage':        facts.get('homepage'),
        'releaseLanguages': release_languages(imdb_id, languages[0] if languages else None),
        'directors':       directors or None,
        'writers':         writers or None,
        'cast':            cast or None,
        'crew':            crew or None,
        'collection':      ({'id': f"c{coll['id']}", 'name': coll['name']} if coll else None),
        'availability':    load_availability(tmdb_id),
        'trailers':        m.get('trailers') or cached_trailer,
        'externalIds':     ext_ids or None,
        'sources':         sources or None,
        'lastUpdated':     (m.get('data_quality') or {}).get('last_updated'),
    }


PEOPLE_WRITTEN = [0]


def person_shard(pid: str) -> str:
    digits = re.sub(r'\D', '', pid)
    return digits[-3:].rjust(3, '0')


def write_people(all_content: list, people: dict) -> None:
    """people/{shard}.json: {personId: {id, name, photo, born, died, professions, credits:[[contentId, role, character]]}}"""
    log.info('Writing people…')
    out: dict[str, dict] = {}
    for c in all_content:
        entries = [(p['personId'], p['name'], p.get('profilePath'), 'actor', p.get('character')) for p in c.get('cast') or []]
        entries += [(p['personId'], p['name'], p.get('profilePath'), p['role'], None) for p in c.get('crew') or []]
        for pid, name, photo, role, character in entries:
            rec = out.get(pid)
            if rec is None:
                info = people.get(pid) or {}
                rec = out[pid] = {'id': pid, 'name': info.get('name') or name}
                for k in ('born', 'died'):
                    if info.get(k): rec[k] = info[k]
                if info.get('professions'): rec['professions'] = info['professions']
                rec['credits'] = []
            if photo and not rec.get('photo'):
                rec['photo'] = photo
            rec['credits'].append([c['id'], role, character] if character else [c['id'], role])
    shards: dict[str, dict] = defaultdict(dict)
    for pid, rec in out.items():
        shards[person_shard(pid)][pid] = rec
    for key, recs in shards.items():
        _write(MOVI_DATA / 'people' / f'{key}.json', recs)
    write_people_index(out, all_content)
    PEOPLE_WRITTEN[0] = len(out)
    log.info(f'  {len(out):,} people in {len(shards)} shards')
    write_bios(out)


PEOPLE_INDEX_SIZE = 20000
STREAM_TYPES = {'subscription', 'free', 'ad_supported'}


def write_people_index(people: dict, all_content: list) -> None:
    """search/people.json: the most-credited people, for name search. Rows: [id, name, photo, films, best-known film title]."""
    votes = {c['id']: c.get('popularity') or 0 for c in all_content}
    title = {c['id']: c['title'] for c in all_content}
    ranked = []
    for p in people.values():
        films = {cr[0] for cr in p['credits']}
        best = max(films, key=lambda f: votes.get(f, 0))
        ranked.append((len(films), sum(votes.get(f, 0) for f in films), p, title.get(best, '')))
    ranked.sort(key=lambda r: (r[0], r[1]), reverse=True)
    # Pick the most-credited people, then list them by total votes on their films: the app treats
    # row order as fame, so "nolan" finds Christopher Nolan before Lloyd Nolan
    chosen = sorted(ranked[:PEOPLE_INDEX_SIZE], key=lambda r: r[1], reverse=True)
    rows = [[p['id'], p['name'], p.get('photo') or '', n, best] for n, _, p, best in chosen]
    _write(MOVI_DATA / 'search' / 'people.json', {'v': 1, 'rows': rows})
    log.info(f'  people index: {len(rows):,} names')


def write_streaming(films: list) -> None:
    """search/streaming-{market}.json: {provider: [film id numbers]} for subscription, free and ad-supported offers."""
    for mk in MARKETS:
        by_provider: dict[str, list] = defaultdict(list)
        for c in films:
            seen = set()
            for o in (c.get('availability') or {}).get(mk) or []:
                if o['t'] in STREAM_TYPES and o['p'] not in seen:
                    seen.add(o['p'])
                    by_provider[o['p']].append(int(c['id'].split('-')[1]))
        providers = {p: ids for p, ids in sorted(by_provider.items(), key=lambda kv: -len(kv[1])) if len(ids) >= 25}
        _write(MOVI_DATA / 'search' / f'streaming-{mk}.json', {'v': 1, 'providers': providers})
        log.info(f'  streaming {mk}: {len(providers)} providers')


def write_search(all_content: list) -> list:
    """search/core.json + rest.json (compact rows, most-voted first, so the app starts on core and streams
    the rest), search/aka.json (original titles) and search/streaming-*.json. Returns the indexed films."""
    log.info('Building search index (core + rest)…')
    sorted_content = sorted(all_content, key=lambda c: c.get('popularity') or 0, reverse=True)[:50000]
    genres = sorted({g for c in sorted_content for g in (c.get('genres') or [])})
    gbit = {g: 1 << i for i, g in enumerate(genres)}

    def row(c):
        poster = c.get('posterPath') or ''
        if poster.startswith(POSTER_PREFIX):
            poster = poster[len(POSTER_PREFIX):]
        # [id number, title, year, poster, genre bits, rating, votes, language, up to 3 countries "US GB",
        #  other language versions released in India "hi ta te"]
        india = ((c.get('releaseLanguages') or {}).get('IN') or [])[1:]
        return [int(c['id'].split('-')[1]), c['title'], c['year'] or 0, poster,
                sum(gbit[g] for g in (c.get('genres') or [])), c.get('rating') or 0, c.get('popularity') or 0,
                (c.get('languages') or [''])[0], ' '.join((c.get('countries') or [])[:3]), ' '.join(india)]

    for name, part in (('core', sorted_content[:SEARCH_CORE]), ('rest', sorted_content[SEARCH_CORE:])):
        _write(MOVI_DATA / 'search' / f'{name}.json',
               {'v': 2, 'posterPrefix': POSTER_PREFIX, 'genres': genres, 'rows': [row(c) for c in part]})
    old_index = MOVI_DATA / 'search' / 'index.json'
    if old_index.exists():
        old_index.unlink()
    log.info(f'  {len(sorted_content):,} entries: core {min(SEARCH_CORE, len(sorted_content)):,} + rest')
    write_aka(sorted_content)
    write_streaming(sorted_content)
    return sorted_content


def write_aka(films: list) -> None:
    """search/aka.json: original titles that differ from the English one ("Sen to Chihiro no kamikakushi",
    "La vita è bella"), so they're searchable. Rows: [id number, original title]."""
    key = lambda t: re.sub(r'[^\w]+', ' ', normalize(t or '')).strip()
    rows = [[int(c['id'].split('-')[1]), c['originalTitle']] for c in films
            if c.get('originalTitle') and key(c['originalTitle']) != key(c['title'])]
    _write(MOVI_DATA / 'search' / 'aka.json', {'v': 1, 'rows': rows})
    log.info(f'  aka: {len(rows):,} original titles')


def load_written_content() -> list:
    """Every film in the content shards already written to public/data (for --search-only)."""
    films = []
    for path in sorted((MOVI_DATA / 'content').glob('*.json')):
        films.extend(json.loads(path.read_text(encoding='utf-8')))
    return films


def write_bios(people: dict) -> None:
    """people-bio/{shard}.json: {personId: {bio, birthday, deathday, birthplace}} from Phase 6 (TMDB person details)."""
    ids_path = CACHE_ROOT / 'person_tmdb_ids.json'
    if not ids_path.exists():
        log.info('  no person_tmdb_ids.json yet: skipping biographies (run build_phase6_people.py)')
        return
    tmdb_ids = json.loads(ids_path.read_text(encoding='utf-8'))
    shards: dict[str, dict] = defaultdict(dict)
    n = 0
    for pid in people:
        t = tmdb_ids.get(pid)
        path = CACHE_ROOT / 'tmdb_people' / f'{t}.json' if t else None
        if not path or not path.exists():
            continue
        d = json.loads(path.read_text(encoding='utf-8'))
        rec = {k: d[k] for k in ('bio', 'birthday', 'deathday', 'birthplace') if d.get(k)}
        if rec:
            shards[person_shard(pid)][pid] = rec
            n += 1
    for key, recs in shards.items():
        _write(MOVI_DATA / 'people-bio' / f'{key}.json', recs)
    log.info(f'  {n:,} biographies in {len(shards)} shards')


def write_collections(all_content: list) -> int:
    groups: dict[str, dict] = {}
    by_id = {c['id']: c for c in all_content}
    for c in all_content:
        col = c.get('collection')
        if col:
            groups.setdefault(col['id'], {'id': col['id'], 'name': col['name'], 'parts': []})['parts'].append(c['id'])
    cols = []
    for g in groups.values():
        if len(g['parts']) < 2:
            continue
        g['parts'].sort(key=lambda i: by_id[i]['year'] or 9999)
        g['votes'] = sum(by_id[i].get('popularity') or 0 for i in g['parts'])
        cols.append(g)
    cols.sort(key=lambda g: g['votes'], reverse=True)
    # Films whose collection has <2 parts on the site lose the link
    keep = {g['id'] for g in cols}
    for c in all_content:
        if c.get('collection') and c['collection']['id'] not in keep:
            c['collection'] = None
    _write(MOVI_DATA / 'collections' / 'index.json', cols)
    log.info(f'  {len(cols):,} collections with 2+ films')
    return len(cols)


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=None,
                        help='Hard cap on input rows (preserves input order)')
    parser.add_argument('--search-only', action='store_true',
                        help='Rebuild only the search files (index, aka, streaming) from the content shards '
                             'already in public/data: minutes instead of a full compile')
    parser.add_argument('--top', type=int, default=None,
                        help='Keep top-N by IMDb votes (sorted). '
                             'Use --top 50000 for a ~40MB slim deploy build.')
    args = parser.parse_args()

    log.info('=' * 60)
    log.info('MOVI compile: data-builder output → frontend static data')
    log.info('=' * 60)

    if args.search_only:
        log.info(f'Reading content shards from {MOVI_DATA / "content"} …')
        films = load_written_content()
        log.info(f'  {len(films):,} films')
        write_search(films)
        log.info('SEARCH FILES REBUILT')
        return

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

    needed = set()
    for m in raw_movies:
        for v in (m.get('people') or {}).values():
            needed.update(v or [])
    NM_BY_TMDB.update(load_nm_by_tmdb())
    RELEASE_LANGS.update(load_release_languages())
    log.info(f'  {len(RELEASE_LANGS):,} films with release languages')
    log.info(f'  {len(NM_BY_TMDB):,} TMDB people mapped to IMDb ids')
    needed.update(NM_BY_TMDB.values())
    people = build_people_lookup(needed)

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

    write_people(all_content, people)
    n_collections = write_collections(all_content)

    # Write content shards
    log.info(f'Writing content shards to {MOVI_DATA / "content"} …')
    for old in (MOVI_DATA / 'content').glob('*.json'):  # shard size may have changed
        old.unlink()
    for key, movies in shards.items():
        _write(MOVI_DATA / 'content' / f'{key}.json', movies)
    log.info(f'  {len(shards)} shard files written')

    search_index = write_search(all_content)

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
        'peopleCount':          PEOPLE_WRITTEN[0],
        'providerCount':        8,
        'marketCount':          6,
        'availabilityCount':    sum(1 for c in all_content if c.get('availability')),
        'collectionCount':      n_collections,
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
                'path': ['data/search/core.json', 'data/search/rest.json'],
                'type': 'compact-rows',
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
