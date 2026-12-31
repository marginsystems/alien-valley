"""Hill shading of the packed heights into shots/shade_*.jpg, to judge the land without a browser."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import top

H, info, _ = top.read(); S = np.array([.7636, .3275, .5563]); Path('shots').mkdir(exist_ok=True)
for g in info['grids']:
    h, k = H[g['name']], g['name']
    gz, gx = np.gradient(h, g['cell'])
    s = np.clip((-gx * S[0] + S[1] - gz * S[2]) / np.sqrt(1 + gx ** 2 + gz ** 2), 0, 1)
    Image.fromarray((np.clip(s * 1.3 + .08, 0, 1) ** .7 * 255).astype('u1')).save(f'shots/shade_{k}.jpg', quality=88)
    c = h[::32, ::32] if g['n'] == 1024 else h[::64, ::64]
    print(k, 'every', g['cell'] * (32 if g['n'] == 1024 else 64), 'm'); print('\n'.join(' '.join(f'{v:6.1f}' for v in r) for r in c))
