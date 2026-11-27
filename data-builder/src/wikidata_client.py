import requests
import json
import time
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

SPARQL_URL  = "https://query.wikidata.org/sparql"
API_URL     = "https://www.wikidata.org/w/api.php"
ENTITY_BATCH = 50   # Wikidata API limit per request

HEADERS = {
    'User-Agent': 'MOVI-DataBuilder/1.0 (movie data pipeline; prashantkeshr@gmail.com)'
}


# ── Retry helpers ─────────────────────────────────────────────────────────────

def _backoff(attempt, base=5, cap=300):
    """5s → 10 → 20 → 40 → 80 → 160 → 300 (max)"""
    return min(cap, base * (2 ** min(attempt, 6)))


def _is_network_down(exc):
    return isinstance(exc, requests.exceptions.ConnectionError)


def _is_timeout(exc):
    return isinstance(exc, requests.exceptions.Timeout)


def _retryable_http(exc):
    if isinstance(exc, requests.exceptions.HTTPError):
        code = exc.response.status_code
        if code in (429, 500, 502, 503, 504):
            return code
    return None


def _wait_for_network(label, attempt):
    """Log and sleep with exponential backoff. Returns incremented attempt."""
    wait = _backoff(attempt)
    logger.warning(f"  Network down [{label}], retrying in {wait}s... (attempt {attempt+1})")
    time.sleep(wait)
    return min(attempt + 1, 8)   # cap at 300s interval


# ── Client ────────────────────────────────────────────────────────────────────

class WikidataClient:
    def __init__(self, cache_dir, batch_size=50, delay=0.3):
        self.cache_dir  = Path(cache_dir)
        self.batch_size = batch_size
        self.delay      = delay

        self.qid_cache_file = self.cache_dir / 'imdb_to_qid.json'
        self.entity_dir     = self.cache_dir / 'entities'
        self.entity_dir.mkdir(parents=True, exist_ok=True)

        if self.qid_cache_file.exists():
            with open(self.qid_cache_file, 'r', encoding='utf-8') as f:
                self.qid_cache = json.load(f)
            logger.info(f"  Loaded {len(self.qid_cache):,} cached QID lookups")
        else:
            self.qid_cache = {}

    def save_qid_cache(self):
        with open(self.qid_cache_file, 'w', encoding='utf-8') as f:
            json.dump(self.qid_cache, f, ensure_ascii=False)

    # ── Stage 2: SPARQL batch lookup ──────────────────────────────────────────

    def batch_lookup_imdb_ids(self, imdb_ids):
        result   = {}
        uncached = []

        for imdb_id in imdb_ids:
            if imdb_id in self.qid_cache:
                qid = self.qid_cache[imdb_id]
                if qid:
                    result[imdb_id] = qid
            else:
                uncached.append(imdb_id)

        logger.info(f"  {len(result):,} from cache, {len(uncached):,} to query")

        for i in range(0, len(uncached), self.batch_size):
            batch = uncached[i:i + self.batch_size]

            if i % 5000 == 0 and i > 0:
                pct = i / len(uncached) * 100
                logger.info(f"  Wikidata lookup: {i:,}/{len(uncached):,} ({pct:.1f}%)...")

            batch_result = self._sparql_lookup(batch)

            for imdb_id in batch:
                qid = batch_result.get(imdb_id)
                self.qid_cache[imdb_id] = qid
                if qid:
                    result[imdb_id] = qid

            if i > 0 and (i // self.batch_size) % 500 == 0:
                self.save_qid_cache()

            time.sleep(self.delay)

        return result

    def _sparql_lookup(self, imdb_ids):
        values  = ' '.join(f'"{tid}"' for tid in imdb_ids)
        query   = f"""
SELECT ?item ?imdbId WHERE {{
  VALUES ?imdbId {{ {values} }}
  ?item wdt:P345 ?imdbId .
}}
"""
        attempt = 0
        while True:
            try:
                resp = requests.get(
                    SPARQL_URL,
                    params={'query': query, 'format': 'json'},
                    headers=HEADERS,
                    timeout=30,
                )
                resp.raise_for_status()
                result = {}
                for b in resp.json()['results']['bindings']:
                    result[b['imdbId']['value']] = b['item']['value'].rsplit('/', 1)[-1]
                return result

            except Exception as e:
                if _is_network_down(e) or _is_timeout(e):
                    attempt = _wait_for_network('SPARQL', attempt)
                elif _retryable_http(e):
                    code = _retryable_http(e)
                    wait = int(e.response.headers.get('Retry-After', 60)) if code == 429 else _backoff(attempt)
                    logger.warning(f"  HTTP {code} (SPARQL), retrying in {wait}s...")
                    time.sleep(wait)
                    attempt += 1
                    if attempt > 12:
                        logger.warning("  SPARQL: too many retries, skipping batch")
                        return {}
                else:
                    logger.warning(f"  SPARQL failed: {e}")
                    return {}

    # ── Stage 3: Batch entity enrichment (50 per API call) ────────────────────

    def get_entities_batch(self, qids):
        """
        Fetch up to 50 Wikidata entities in one API call.
        Returns dict {qid: entity_dict}.
        Already-cached qids are loaded from disk, not re-fetched.
        """
        result    = {}
        to_fetch  = []

        for qid in qids:
            cache_file = self.entity_dir / f'{qid}.json'
            if cache_file.exists():
                with open(cache_file, 'r', encoding='utf-8') as f:
                    result[qid] = json.load(f)
            else:
                to_fetch.append(qid)

        if not to_fetch:
            return result

        attempt = 0
        while True:
            try:
                resp = requests.get(
                    API_URL,
                    params={
                        'action':    'wbgetentities',
                        'ids':       '|'.join(to_fetch),
                        'format':    'json',
                        'languages': 'en',
                        'props':     'labels|aliases|claims',
                    },
                    headers=HEADERS,
                    timeout=60,
                )
                resp.raise_for_status()
                entities = resp.json().get('entities', {})

                for qid in to_fetch:
                    entity = entities.get(qid, {})
                    cache_file = self.entity_dir / f'{qid}.json'
                    with open(cache_file, 'w', encoding='utf-8') as f:
                        json.dump(entity, f, ensure_ascii=False)
                    result[qid] = entity

                time.sleep(self.delay)
                return result

            except Exception as e:
                if _is_network_down(e) or _is_timeout(e):
                    attempt = _wait_for_network('entity-batch', attempt)
                elif _retryable_http(e):
                    code = _retryable_http(e)
                    wait = int(e.response.headers.get('Retry-After', 60)) if code == 429 else _backoff(attempt)
                    logger.warning(f"  HTTP {code} (entity batch), retrying in {wait}s...")
                    time.sleep(wait)
                    attempt += 1
                    if attempt > 10:
                        logger.warning(f"  Entity batch: giving up after {attempt} retries")
                        # Return whatever was cached, empty dicts for rest
                        for qid in to_fetch:
                            if qid not in result:
                                result[qid] = {}
                        return result
                else:
                    logger.warning(f"  Entity batch failed: {e}")
                    for qid in to_fetch:
                        if qid not in result:
                            result[qid] = {}
                    return result
