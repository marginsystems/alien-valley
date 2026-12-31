"""Hill shading of all four grids into shots/shade.jpg, to judge the land without a browser."""
import sys, time
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import land

t = time.time()
H = land.grow(lambda *a: print(round(time.time() - t, 1), *a, flush=True))
print('grown in', round(time.time() - t, 1))
S = np.array([.7636, .3275, .5563])
sheet = Image.new('L', (2400, 2400))
for i, k in enumerate('ABCD'):
    n, c = land.GRIDS[k]
    gz, gx = np.gradient(H[k], c)
    s = np.clip((-gx * S[0] + S[1] - gz * S[2]) / np.sqrt(1 + gx ** 2 + gz ** 2), 0, 1)
    im = Image.fromarray((np.clip(s * 1.3 + .08, 0, 1) ** .7 * 255).astype('u1')).resize((1200, 1200), Image.LANCZOS)
    sheet.paste(im, (i % 2 * 1200, i // 2 * 1200))
Path('shots').mkdir(exist_ok=True)
sheet.save('shots/shade.jpg', quality=88)
