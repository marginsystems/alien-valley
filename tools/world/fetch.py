"""Fetch the CC0 sources of the valley from Poly Haven into tools/world/cache.

Standard library only. Every file is checked against the provider's size and MD5.
Run: python3 tools/world/fetch.py (or `fetch.py skies` for the skies alone)
"""
import hashlib, json, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

CACHE = Path(__file__).parent / 'cache'
SKIES = [d['asset'] for d in json.loads((Path(__file__).parent / 'days.json').read_text())]
SURFACES = ['gravelly_sand', 'sandy_gravel_02', 'rock_face', 'cliff_side']
MODELS = ['namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05',
          'namaqualand_boulder_06', 'namaqualand_boulders_01', 'namaqualand_rocks_01', 'namaqualand_stones_01']

def get(url):
    return urlopen(Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=180)

def save(path, item):
    if path.exists() and hashlib.md5(path.read_bytes()).hexdigest() == item['md5']:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    with get(item['url']) as r:
        data = r.read()
    if len(data) != item['size'] or hashlib.md5(data).hexdigest() != item['md5']:
        raise SystemExit(f'integrity check failed: {path}')
    path.write_bytes(data)
    return path

def files(asset):
    with get(f'https://api.polyhaven.com/files/{asset}') as r:
        return json.load(r)

jobs = [(CACHE / f'{s}.hdr', files(s)['hdri']['4k']['hdr']) for s in SKIES]
if 'skies' in sys.argv: SURFACES = MODELS = []
for s in SURFACES:
    f = files(s)
    for role in ('Diffuse', 'nor_gl', 'arm', 'Displacement'):
        ext = 'png' if role == 'Displacement' else 'jpg'
        jobs.append((CACHE / s / f'{role}.{ext}', f[role]['2k'][ext]))
for m in MODELS:
    f = files(m)['gltf']['1k']['gltf']
    jobs.append((CACHE / m / 'model.gltf', f))
    for name, item in f['include'].items():
        if '..' in name or name.startswith('/'):
            raise SystemExit('unexpected path')
        jobs.append((CACHE / m / name, item))
with ThreadPoolExecutor(8) as ex:
    done = list(ex.map(lambda j: save(*j), jobs))
print(len(done), 'files', sum(p.stat().st_size for p in done) // 1_000_000, 'MB')
