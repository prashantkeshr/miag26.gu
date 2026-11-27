import logging

logger = logging.getLogger(__name__)

# Wikidata property IDs
P = {
    'country':            'P495',
    'original_language':  'P364',
    'director':           'P57',
    'writer':             'P58',
    'cast':               'P161',
    'genre':              'P136',
    'series':             'P179',
    'production_company': 'P272',
    'official_website':   'P856',
    'instance_of':        'P31',
    'tmdb_id':            'P4947',
    'based_on':           'P144',
}


def _qids(entity, prop):
    result = []
    for claim in entity.get('claims', {}).get(prop, []):
        try:
            snak = claim['mainsnak']
            if snak['snaktype'] == 'value' and snak['datatype'] == 'wikibase-item':
                result.append(snak['datavalue']['value']['id'])
        except (KeyError, TypeError):
            pass
    return result


def _strings(entity, prop):
    result = []
    for claim in entity.get('claims', {}).get(prop, []):
        try:
            snak = claim['mainsnak']
            # Accept both 'string' and 'external-id' datatypes — same value format
            if snak['snaktype'] == 'value' and snak['datatype'] in ('string', 'external-id'):
                result.append(snak['datavalue']['value'])
        except (KeyError, TypeError):
            pass
    return result


def _labels(entity):
    aliases = []
    seen = set()

    for lang, data in entity.get('labels', {}).items():
        title = data['value'].strip()
        if title and title not in seen:
            aliases.append({'title': title, 'language': lang, 'source': 'wikidata_label'})
            seen.add(title)

    for lang, alias_list in entity.get('aliases', {}).items():
        for data in alias_list:
            title = data['value'].strip()
            if title and title not in seen:
                aliases.append({'title': title, 'language': lang, 'source': 'wikidata_alias'})
                seen.add(title)

    return aliases


def enrich_movie(entity):
    if not entity:
        return {}

    return {
        'countries':            _qids(entity, P['country']),
        'original_language':    _qids(entity, P['original_language']),
        'genres_wikidata':      _qids(entity, P['genre']),
        'series':               _qids(entity, P['series']),
        'production_companies': _qids(entity, P['production_company']),
        'based_on':             _qids(entity, P['based_on']),
        'instance_of':          _qids(entity, P['instance_of']),
        'official_websites':    _strings(entity, P['official_website']),
        'external_ids': {
            'tmdb': _strings(entity, P['tmdb_id']),
        },
        'aliases': _labels(entity),
    }
