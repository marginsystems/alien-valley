"""Packs the photographed skies, one for each hour in days.json.

base   512 x 136, half floats: the smooth light of the sky, sun disc taken out
detail 4096 x 1088: how the photo differs from that, so 8 bits are enough and nothing bands
json   where the sun stands, how strong it is, what the sky and the ground give
Only the sky itself is kept (to 5.6 degrees below the horizon): the photo below is a mirrored fake.
The late morning is the photo as it was measured. The later hours are turned so that their sun stands where the valley
is open, made as bright as a photographer would expose them, and their sun has the colour and the strength of days.json:
those photos differ in haze and white balance, the hours of one day must not. `tint` balances the whole sky, `near` the glow
around the sun, `low` the haze along the horizon; `film` is how src/world/glsl.js holds the glare: its tint and how much
colour it gives back; `grains` how much rough ground glows when a low sun is behind us. `elevation` lifts the sun a little and stretches the lowest sky with it.
Run: uv run --with numpy --with scipy --with pillow python tools/world/sky.py 0 (or 1 2)
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
sys.path.insert(0, str(Path(__file__).parent))
from hdr import read_hdr

here = Path(__file__).parent
out = here / '../../public/world'
days = json.load(open(here / 'days.json'))


def pack(step):
    day = days[step]
    name = [f'day{step}_sky.bin', f'day{step}_sky.webp', f'day{step}.json'] if step else ['sky_base.bin', 'sky_detail.webp', 'sky.json']
    print('----', step, day['asset'])
    a = read_hdr(here / f"cache/{day['asset']}.hdr")
    H, W, _ = a.shape
    rows = 1088
    th = (np.arange(H) + .5) / H * np.pi
    ph = ((np.arange(W) + .5) / W - .5) * 2 * np.pi
    dw = (np.pi / H) * (2 * np.pi / W) * np.sin(th)[:, None]

    # The photo is seen from inside: x = cos(phi), z = sin(phi), like caldera's sky.
    l = a.mean(-1)
    m = l > l[:H // 2].max() * .3
    m[H // 2:] = False                                   # the photo is mirrored below the horizon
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

    if step:
        Y = np.array([.2126, .7152, .0722])
        high = np.pi / 2 - th[:, None] + 0 * angle
        glowing = np.exp(-(angle / 26) ** 1.5)[..., None]; lying = (np.exp(-np.maximum(np.degrees(high), 0) / 7))[..., None] * (1 - glowing)
        for w, k in ((np.ones_like(glowing), 'tint'), (glowing, 'near'), (lying, 'low')): sky = sky * (1 + (np.array(day[k]) - 1) * w)
        if 'elevation' in day:                           # rows from a little further down, most at the sun, none at the zenith
            up_, to = np.degrees(np.pi / 2 - th), day['elevation']
            down = up_ - (to - np.degrees(el)) * (up_ / to) * np.exp(1 - np.maximum(up_, -4) / to)
            rows_ = (90 - down) / 180 * H - .5
            sky = np.stack([map_coordinates(sky[..., k], [np.repeat(np.clip(rows_, 0, H - 1)[:, None], W, 1), np.repeat(np.arange(W, dtype=float)[None], H, 0)], order=1) for k in range(3)], -1)
            el = math.radians(to)
        E_sky = (sky * (dw * np.cos(th)[:, None] * up)[..., None]).sum((0, 1))
        turn = int(round((math.radians(day['azimuth']) - az) / (2 * np.pi) * W))
        sky = np.roll(sky, turn, 1); az += turn / W * 2 * np.pi
        k = day['sky'] / (E_sky @ Y)
        sky = sky * k; E_sky = E_sky * k
        print('measured sun over sky', E_sun @ Y / (E_sky @ Y / k), 'its colour', E_sun / E_sun.max())
        c = np.array(day['sun'], float)
        E_sun = c * (day['strength'] * day['sky'] / (c @ Y))

    # Colour of the horizon by azimuth, for the haze: mean of 1 to 5 degrees up.
    band = (np.degrees(np.pi / 2 - th) > 1) & (np.degrees(np.pi / 2 - th) < 5)
    horizon = sky[band].mean(0)
    haze = horizon.mean(0)
    print('horizon mean', haze, 'min', horizon.min(0), 'max', horizon.max(0))

    for e in (30, 8, 3): print(f'sky {e:2d} degrees up, away from the sun by 10 45 90 180:', [(sky[int((90 - e) / 180 * H), int((math.degrees(az) + b + 180) / 360 * W) % W]).round(2).tolist() for b in (10, 45, 90, 180)])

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
    Image.fromarray(pic).save(out / name[1], quality=80, method=4)
    low.astype(np.float16).tofile(out / name[0])
    json.dump({
        'asset': day['asset'], 'source': [W, H], 'rows': rows, 'base': [W // 8, rows // 8], 'detail': R,
        'sun': {'azimuth': float(az), 'elevation': float(el), 'irradiance': E_sun.round(4).tolist()},
        'skyIrradiance': E_sky.round(4).tolist(), 'horizon': haze.round(4).tolist(), **({'haze': day['haze'], 'film': day['film'], 'grains': day['grains']} if step else {}),
    }, open(out / name[2], 'w'), indent=1)
    for f in name[:2]:
        print(f, (out / f).stat().st_size)


for step in map(int, sys.argv[1:] or ['0']):
    pack(step)
