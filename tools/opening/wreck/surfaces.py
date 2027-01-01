# Packs three Poly Haven scans (CC0) into the wreck's surfaces: uv run --with pillow --with numpy tools/opening/wreck/surfaces.py <scans> <out>
# Three layers one above the other, 2048 each. relief.avif: normal x, normal y, roughness. tone.avif: how light it is against its own middle (128).
# 0 paint on sheet (green_metal_rust, 1 m)   1 paint that comes off: 255 paint, 0 bare (rusty_metal_04, 2 m)   2 burnt, crusted metal (rust_coarse_01, 2.2 m)
import sys, numpy as np
from PIL import Image, ImageFilter
scans, out, S = sys.argv[1], sys.argv[2], 2048
def load(n, f, box=False): return np.asarray(Image.open(f'{scans}/{n}/{f}.jpg').convert('RGB').resize((S, S), Image.BOX), np.float32) / 255
relief, tone = [], []
for n, kind in (('green_metal_rust', 'paint'), ('rusty_metal_04', 'peel'), ('rust_coarse_01', 'burnt')):
    c, m, a = load(n, 'Diffuse') ** 2.2, load(n, 'nor_gl') * 2 - 1, load(n, 'arm'); m /= np.maximum(1e-6, np.linalg.norm(m, axis=2))[..., None]; l = c @ np.array([.3, .59, .11], np.float32)
    if kind == 'peel': # grey paint against brown rust: how blue it is for its brightness
        k = (c[..., 2] - c[..., 0] * .42) / (l + .01); lo, hi = np.percentile(k, 12), np.percentile(k, 88); t = np.clip((k - lo) / (hi - lo), 0, 1); print('paint share', t.mean())
    else:
        if kind == 'paint': rust = np.clip((c[..., 0] - c[..., 1] * .82) / (c[..., 1] + .01) * 2.2, 0, 1); l = l * (1 - .55 * rust)
        t = np.clip(l / np.median(l) * .5, 0, 1)
    r = a[..., 1]; print(n, 'roughness', r.mean().round(2), r.std().round(3), 'tone', t.mean().round(2), t.std().round(3), 'normal', np.abs(m[..., :2]).mean().round(3))
    relief.append(np.stack([m[..., 0] * .5 + .5, m[..., 1] * .5 + .5, r], -1)); tone.append(t)
q = lambda x: Image.fromarray((np.clip(np.vstack(x), 0, 1) * 255 + .5).astype(np.uint8))
q(relief).save(f'{out}/relief.avif', quality=62, subsampling='4:4:4', speed=4); q(tone).save(f'{out}/tone.avif', quality=84, method=5)
if len(sys.argv) > 3: Image.fromarray((np.hstack([np.hstack([x[:700, :700] for x in relief]), np.hstack([np.repeat(x[:700, :700, None], 3, 2) for x in tone])]) * 255).astype(np.uint8)).save(sys.argv[3])
