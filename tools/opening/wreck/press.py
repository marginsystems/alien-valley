# The baked pictures as small files: uv run --with pillow --with numpy python tools/opening/wreck/press.py <work> <out>
import shutil, sys
import numpy as np
from PIL import Image
work, out = sys.argv[1:3]; Image.MAX_IMAGE_PIXELS = None
def calm(a): # the grain that few rays leave, without touching edges: the middle of three by three where it is close to what is there
    p = np.pad(a, 1, mode='edge').astype(np.int16); n = np.stack([p[i:i + a.shape[0], j:j + a.shape[1]] for i in range(3) for j in range(3)]); m = np.median(n, axis=0); near = np.abs(n - p[1:-1, 1:-1]) < 14; q = (n * near).sum(0) / near.sum(0); return np.where(np.abs(p[1:-1, 1:-1] - m) < 26, q, m).astype(np.uint8)
a = np.asarray(Image.open(f'{work}/light.png').convert('RGB')); a = np.stack([calm(a[..., 0]), calm(a[..., 1]), a[..., 0] * 0], -1)[::-1]; Image.fromarray(a).save(f'{out}/light.avif', quality=68, subsampling='4:4:4', speed=5)
s = calm(np.asarray(Image.open(f'{work}/soil.png').convert('RGB'))[..., 0])[::-1]; Image.fromarray(s).save(f'{out}/soil.webp', quality=86, method=6); shutil.copy(f'{work}/parts.bin', f'{out}/parts.bin')
Image.fromarray(a).resize((1400, 1400), Image.BOX).save(f'{work}/light_small.jpg', quality=90); Image.fromarray(s).save(f'{work}/soil_small.jpg', quality=90)
