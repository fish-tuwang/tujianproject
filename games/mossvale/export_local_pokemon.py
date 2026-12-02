#!/usr/bin/env python3
"""Export only National Pokédex 001–151 and matching existing Atlas cache files."""

import argparse
import hashlib
import io
import json
from pathlib import Path
import subprocess
import tarfile
from urllib.parse import quote, unquote, urlsplit, urlunsplit


QUERY = """
BEGIN READ ONLY;
SELECT json_build_object(
  'id', p.dex,
  'name', COALESCE(override.names->>'name_zh', p.name_zh),
  'nameEn', COALESCE(override.names->>'name_en', p.name_en),
  'types', COALESCE(override.names->'types', p.types::jsonb),
  'abilityNames', COALESCE(override.names->'abilities', p.abilities::jsonb),
  'height', COALESCE((override.names->>'height_m')::double precision, p.height_m),
  'weight', COALESCE((override.names->>'weight_kg')::double precision, p.weight_kg),
  'baseStats', d.data->'base_stats'->0,
  'sourceUrl', p.source_url,
  'imageSourceUrl', i.source_url,
  'assetId', i.id
)
FROM pokemon p
JOIN pokemon_details d USING(dex)
JOIN image_assets i ON p.primary_image_id = i.id
LEFT JOIN LATERAL (
  SELECT jsonb_object_agg(field, value) AS names FROM field_overrides
  WHERE kind = 'pokemon' AND entity_key = p.dex::text
    AND field IN ('name_zh','name_en','types','abilities','height_m','weight_kg')
) override ON true
WHERE p.dex BETWEEN 1 AND 151
ORDER BY p.dex;
ROLLBACK;
"""

STAT_KEYS = {
    'HP': 'hp', '攻击': 'attack', '防御': 'defense', '特攻': 'specialAttack',
    '特防': 'specialDefense', '速度': 'speed'
}
ABILITY_NAMES = {'蟲之預感': '虫之预感', '神奇鱗片': '神奇鳞片'}
EXPORT_DIR = Path(__file__).resolve().parent / 'dist'


def command(args, input_text):
    return subprocess.run(args, input=input_text.encode(), capture_output=True, check=True).stdout


def catalog_rows(container):
    output = command([
        'docker', 'exec', '-i', container, 'sh', '-c',
        'psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
    ], QUERY)
    rows = [json.loads(line) for line in output.splitlines()]
    if [row['id'] for row in rows] != list(range(1, 152)):
        raise ValueError('Local Atlas must cover all 151 National Pokédex IDs.')
    for row in rows:
        group = row['baseStats']
        stats = {STAT_KEYS[entry['name']]: entry['value'] for entry in group['stats']}
        if set(stats) != set(STAT_KEYS.values()) or sum(stats.values()) != group['total']:
            raise ValueError(f"Invalid base stat group for #{row['id']:03d}.")
        row['baseStats'] = stats
        row['statLabel'] = group['label']
        row['abilityNames'] = list(dict.fromkeys(
            ABILITY_NAMES.get(ability, ability) for ability in row['abilityNames']
        ))
        if not row['name'] or not row['types'] or not row['abilityNames']:
            raise ValueError(f"Incomplete catalog entry #{row['id']:03d}.")
    return rows


def canonical_url(value):
    parts = urlsplit(value)
    if (parts.scheme, parts.netloc) != ('https', 's1.52poke.com') or parts.query:
        raise ValueError('Image metadata uses a host outside the local Atlas Pokémon cache.')
    return urlunsplit((parts.scheme, parts.netloc, quote(unquote(parts.path), safe='/()_-.,&:!'), '', ''))


def cache_keys(row):
    asset_id = row.pop('assetId')
    original = row['imageSourceUrl']
    canonical = canonical_url(original)
    row['imageSourceUrl'] = canonical
    return [hashlib.sha256(f'{asset_id}:{url}'.encode()).hexdigest() + '.image'
            for url in dict.fromkeys([canonical, original])]


def cached_images(container, rows, cache_dir):
    choices = [cache_keys(row) for row in rows]
    filenames = list(dict.fromkeys(name for keys in choices for name in keys))
    result = command([
        'docker', 'exec', '-i', container, 'sh', '-c',
        'while IFS= read -r name; do if test -f "$1/$name"; then printf "%s\\n" "$name"; fi; done',
        'atlas-cache', cache_dir
    ], '\n'.join(filenames) + '\n')
    present = set(result.decode().splitlines())
    missing = [row['id'] for row, keys in zip(rows, choices) if not any(key in present for key in keys)]
    if missing:
        raise ValueError(f'Local Atlas cache is missing images for {missing}.')
    selected = [next(key for key in keys if key in present) for keys in choices]
    archive = command([
        'docker', 'exec', '-i', container, 'tar', '-c', '-C', cache_dir, '-T', '-'
    ], '\n'.join(dict.fromkeys(selected)) + '\n')
    with tarfile.open(fileobj=io.BytesIO(archive)) as files:
        return [files.extractfile(name).read() for name in selected]


def image_extension(data):
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'png'
    if data.startswith(b'\xff\xd8\xff'):
        return 'jpg'
    if data.startswith(b'GIF8'):
        return 'gif'
    if data.startswith(b'RIFF') and data[8:12] == b'WEBP':
        return 'webp'
    raise ValueError('Unsupported image signature in local Atlas cache.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--database-container', default='little-atlas-mac-postgres-1')
    parser.add_argument('--api-container', default='little-atlas-mac-api-1')
    parser.add_argument('--image-cache', default='/app/artifacts/reference-images')
    args = parser.parse_args()

    rows = catalog_rows(args.database_container)
    images = cached_images(args.api_container, rows, args.image_cache)
    extensions = [image_extension(data) for data in images]
    image_dir = EXPORT_DIR / 'assets' / 'pokemon'
    image_dir.mkdir(parents=True, exist_ok=True)
    for row, data, extension in zip(rows, images, extensions):
        filename = f"{row['id']:03d}.{extension}"
        (image_dir / filename).write_bytes(data)
        row['image'] = 'assets/pokemon/' + filename
        row['imageSha256'] = hashlib.sha256(data).hexdigest()
    serialized = ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows)
    (EXPORT_DIR / 'pokemon-data.js').write_text(
        '// Generated from the local Little Atlas Pokédex and its image cache.\n'
        '// The cache files remain byte-for-byte identical to the recorded sources.\n'
        'globalThis.MossAtlasPokemon = [\n' + serialized + '\n];\n',
        encoding='utf-8'
    )
    print(f'Exported {len(rows)} local Pokédex entries and images ({sum(map(len, images)):,} bytes).')


if __name__ == '__main__':
    main()
