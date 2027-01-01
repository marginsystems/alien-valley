# The noise that clouds and glowing air are made of: a cube of 96 dots that repeats, as slices side by side.
#   uv run --with numpy --with scipy --with pillow python tools/opening/fall/billows.py public/opening/fall/billows.webp
# left half: billows (rounded heads, sharp creases between them), right half: smooth turbulence.
import sys
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from PIL import Image
N, COLS = 96, 12; rng = np.random.default_rng(20)
g = np.stack(np.meshgrid(*[(np.arange(N) + .5) / N] * 3, indexing='ij'), -1).reshape(-1, 3)
def heads(cells):                           # 1 in the middle of a head, 0 in the crease
  p = (np.stack(np.meshgrid(*[np.arange(cells)] * 3, indexing='ij'), -1).reshape(-1, 3) + rng.random((cells ** 3, 3))) / cells
  d, _ = cKDTree(p % 1, boxsize=1).query(g, k=1); return np.clip(1 - d * cells / 1.05, 0, 1).reshape(N, N, N)
def soft(cells):                            # value noise that repeats
  v = rng.standard_normal((cells,) * 3); q = (g * cells - .5).T
  return map_coordinates(v, q, order=3, mode='grid-wrap').reshape(N, N, N)
even = lambda v: (np.argsort(np.argsort(v.ravel(), kind='stable')) / v.size).reshape(v.shape)
b = heads(4) * .52 + heads(9) * .27 + heads(19) * .14 + heads(36) * .07
t = sum(soft(c) * .5 ** i for i, c in enumerate((4, 8, 16, 32)))
lo, hi = np.quantile(b, [.002, .998]); b = np.clip((b - lo) / (hi - lo), 0, 1); t = np.clip(t / t.std() * .19 + .5, 0, 1)
print('means', b.mean(), t.mean(), b.std(), t.std())
rows = N // COLS; sheet = np.zeros((rows * N, COLS * N * 2), np.uint8)     # both side by side, so that neither colours the other
for i in range(N):
  r, c = divmod(i, COLS); sheet[r * N:(r + 1) * N, c * N:(c + 1) * N] = np.round(b[i] * 255); sheet[r * N:(r + 1) * N, (COLS + c) * N:(COLS + c + 1) * N] = np.round(t[i] * 255)
Image.fromarray(sheet).save(sys.argv[1], quality=82, method=6)
import os; print(sheet.shape, os.path.getsize(sys.argv[1]))
