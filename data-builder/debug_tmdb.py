import json
from pathlib import Path

entity_dir = Path('cache/entities')
files = list(entity_dir.glob('*.json'))[:200]

has_p4947 = 0
sample = None

for f in files:
    with open(f, 'r', encoding='utf-8') as fp:
        e = json.load(fp)
    claims = e.get('claims', {})
    if 'P4947' in claims:
        has_p4947 += 1
        if not sample:
            sample = (f.stem, claims['P4947'])

print(f"Checked {len(files)} entities")
print(f"Has P4947 (TMDB ID): {has_p4947}")
if sample:
    print(f"Sample: {sample[0]} -> {sample[1][0]['mainsnak']}")

# Also check a movie in output to see external_ids
with open('output/movies/00.json', 'r', encoding='utf-8') as f:
    movies = json.load(f)

# Find one with wikidata
for m in movies[:1000]:
    if m['identifiers'].get('wikidata'):
        print(f"\nSample movie external_ids: {m['external_ids']}")
        print(f"Wikidata Q-ID: {m['identifiers']['wikidata']}")
        break
