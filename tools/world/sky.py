"""Packs the photographed sky.

base   512 x 136, half floats: the smooth light of the sky, sun disc taken out
detail 4096 x 1088: how the photo differs from that, so 8 bits are enough and nothing bands
json   where the sun stands, how strong it is, what the sky and the ground give
Only the sky itself is kept (to 5.6 degrees below the horizon): the photo below is a mirrored fake.
Run: uv run --with numpy --with scipy --with pillow python tools/world/sky.py
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
sys.path.insert(0, str(Path(__file__).parent))
from hdr import read_hdr

here = Path(__file__).parent
out = here / '../../public/world'
a = read_hdr(here / 'cache/qwantani_late_afternoon_puresky.hdr')
H, W, _ = a.shape
rows = 1088
th = (np.arange(H) + .5) / H * np.pi
ph = ((np.arange(W) + .5) / W - .5) * 2 * np.pi
dw = (np.pi / H) * (2 * np.pi / W) * np.sin(th)[:, None]

# The photo is seen from inside: x = cos(phi), z = sin(phi), like caldera's sky.
l = a.mean(-1)
m = l > l.max() * .3
ys, xs = np.nonzero(m)
az, el = ph[int(round(xs.mean()))], np.pi / 2 - th[int(round(ys.mean()))]
sun = np.array([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)])
d = np.stack([np.sin(th)[:, None] * np.cos(ph), np.repeat(np.cos(th)[:, None], W, 1), np.sin(th)[:, None] * np.sin(ph)], -1)
angle = np.degrees(np.arccos(np.clip(d @ sun, -1, 1)))

# Take the disc and the lens flare out: inside 2.6 degrees the light carries on as it falls off outside.
ring = [(r, np.median(a[(angle > r - .1) & (angle < r + .1)], 0)) for r in np.arange(2.6, 7, .4)]
r = np.array([q[0] for q in ring]); v = np.array([q[1] for q in ring])
fits = [np.polyfit(np.log(r), np.log(v[:, k]), 1) for k in range(3)]
print('falloff', [f.round(2).tolist() for f in fits])
halo = np.stack([np.exp(np.polyval(f, np.log(np.maximum(angle, 1.0)))) for f in fits], -1)
soft = np.clip((angle - 2.6) / .6, 0, 1)[..., None]
sky = a * soft + np.minimum(a, halo) * (1 - soft)
glow = (a - sky)
E_sun = (glow * dw[..., None])[angle < 4].sum(0)
print('sun irradiance', E_sun, 'elevation', np.degrees(el), 'azimuth', np.degrees(az))

up = np.cos(th)[:, None] > 0
E_sky = (sky * (dw * np.cos(th)[:, None] * up)[..., None]).sum((0, 1))
print('sky irradiance', E_sky, 'sun on level ground', E_sun * sun[1])

# Colour of the horizon by azimuth, for the haze: mean of 1 to 5 degrees up.
band = (np.degrees(np.pi / 2 - th) > 1) & (np.degrees(np.pi / 2 - th) < 5)
horizon = sky[band].mean(0)
haze = horizon.mean(0)
print('horizon mean', haze, 'min', horizon.min(0), 'max', horizon.max(0))

sky = sky[:rows]
low = sky.reshape(rows // 8, 8, W // 8, 8, 3).mean((1, 3))
low = np.stack([gaussian_filter(low[..., k], .8, mode=('nearest', 'wrap')) for k in range(3)], -1)

def up8(b):
    """Bilinear sampling exactly as the graphics card does it."""
    y = (np.arange(rows) + .5) / 8 - .5
    x = (np.arange(W) + .5) / 8 - .5
    yy, xx = np.meshgrid(y, x, indexing='ij')
    return np.stack([map_coordinates(b[..., k], [np.clip(yy, 0, b.shape[0] - 1), xx], order=1, mode='grid-wrap') for k in range(3)], -1)

ratio = sky / np.maximum(up8(low), 1e-5)
print('detail range', np.percentile(ratio, [.01, 1, 50, 99, 99.99]))
R = .07
pic = np.clip((ratio - 1) / (2 * R) + .5, 0, 1)
pic = np.clip(pic * 255, 0, 255).round().astype(np.uint8)
Image.fromarray(pic).save(out / 'sky_detail.webp', quality=80, method=4)
low.astype(np.float16).tofile(out / 'sky_base.bin')
json.dump({
    'asset': 'qwantani_late_afternoon_puresky', 'source': [W, H], 'rows': rows, 'base': [W // 8, rows // 8], 'detail': R,
    'sun': {'azimuth': float(az), 'elevation': float(el), 'irradiance': E_sun.round(4).tolist()},
    'skyIrradiance': E_sky.round(4).tolist(), 'horizon': haze.round(4).tolist(),
}, open(out / 'sky.json', 'w'), indent=1)
for f in ('sky_detail.webp', 'sky_base.bin'):
    print(f, (out / f).stat().st_size)
