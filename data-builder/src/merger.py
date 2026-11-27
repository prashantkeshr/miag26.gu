import logging
from datetime import date

logger = logging.getLogger(__name__)
TODAY = date.today().isoformat()


def _movie_id(index):
    return f"MOV-{index:08d}"


def _person_id(index):
    return f"PER-{index:08d}"


def _quality_score(imdb, enrichment, qid):
    score = 0
    if imdb.get('primary_title'):   score += 10
    if imdb.get('year'):            score += 10
    if imdb.get('genres'):          score += 10
    if imdb.get('directors'):       score += 10
    if imdb.get('rating'):          score += 10
    if qid:                         score += 10
    if enrichment.get('countries'): score += 10
    if enrichment.get('original_language'): score += 10
    if enrichment.get('aliases'):   score += 10
    if imdb.get('cast'):            score += 10
    return score


def merge_movie(imdb_record, enrichment, movie_index, qid=None):
    enrichment = enrichment or {}
    sources = ['imdb']
    if qid:
        sources.append('wikidata')

    # Build deduplicated alias list
    aliases = []
    seen = set()

    for aka in imdb_record.get('aliases', []):
        t = (aka.get('title') or '').strip()
        if t and t not in seen:
            aliases.append({
                'title': t,
                'region': aka.get('region'),
                'language': aka.get('language'),
                'source': 'imdb',
            })
            seen.add(t)

    for alias in enrichment.get('aliases', []):
        t = (alias.get('title') or '').strip()
        if t and t not in seen:
            aliases.append({
                'title': t,
                'language': alias.get('language'),
                'source': alias.get('source', 'wikidata'),
            })
            seen.add(t)

    # External IDs
    external_ids = {}
    if qid:
        external_ids['wikidata'] = qid
    tmdb = enrichment.get('external_ids', {}).get('tmdb', [])
    if tmdb:
        external_ids['tmdb'] = tmdb[0]

    return {
        'id': _movie_id(movie_index),
        'identifiers': {
            'imdb': imdb_record['tconst'],
            'wikidata': qid,
        },
        'type': imdb_record.get('type', 'movie'),
        'title': {
            'primary':  imdb_record.get('primary_title'),
            'original': imdb_record.get('original_title'),
            'aliases':  aliases,
        },
        'release': {
            'year':            imdb_record.get('year'),
            'runtime_minutes': imdb_record.get('runtime_minutes'),
        },
        'genres':   imdb_record.get('genres', []),
        'countries': enrichment.get('countries', []),
        'languages': enrichment.get('original_language', []),
        'rating': {
            'imdb': {
                'score': imdb_record.get('rating'),
                'votes': imdb_record.get('votes'),
            }
        } if imdb_record.get('rating') else {},
        'people': {
            'directors': imdb_record.get('directors', []),
            'writers':   imdb_record.get('writers', []),
            'cast':      imdb_record.get('cast', []),
        },
        'franchise':             enrichment.get('series', []),
        'production_companies':  enrichment.get('production_companies', []),
        'official_websites':     enrichment.get('official_websites', []),
        'external_ids':          external_ids,
        'sources':               sources,
        'data_quality': {
            'score':        _quality_score(imdb_record, enrichment, qid),
            'last_updated': TODAY,
        },
    }


def merge_person(imdb_person, person_index, qid=None):
    sources = ['imdb']
    if qid:
        sources.append('wikidata')

    return {
        'id': _person_id(person_index),
        'identifiers': {
            'imdb':     imdb_person['nconst'],
            'wikidata': qid,
        },
        'name':       imdb_person.get('name'),
        'birth_year': imdb_person.get('birth_year'),
        'death_year': imdb_person.get('death_year'),
        'professions': imdb_person.get('professions', []),
        'sources':    sources,
        'data_quality': {
            'last_updated': TODAY,
        },
    }
