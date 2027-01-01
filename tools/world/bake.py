"""Bakes the valley into public/world: heights, placed rocks, sun and sky light, what lies on the ground.

Runs on a Mergestorm machine (about two minutes):
  mergestorm run --no-setup --fetch 'public/world/**' --fetch 'shots/**' -- ". tools/world/setup.sh; $PY tools/world/bake.py"
"""
import hashlib, json, math, sys, time
from pathlib import Path
import numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter
from scipy.spatial import cKDTree
here = Path(__file__).parent
sys.path.insert(0, str(here))
import land, stream
from land import GRIDS, DIP, smooth, fbm, _hash

out = here / '../../public/world'
t0 = time.time()
log = lambda *a: print(f'{time.time() - t0:6.1f}', *a, flush=True)
sky = json.load(open(out / 'sky.json'))
az, el = sky['sun']['azimuth'], sky['sun']['elevation']
def towards(az, el): return np.array([math.cos(el) * math.cos(az), math.sin(el), math.cos(el) * math.sin(az)])
SUN = towards(az, el)
LATER = {int(f.stem[3:]): towards(*[json.load(open(f))['sun'][k] for k in ('azimuth', 'elevation')]) for f in sorted(out.glob('day?.json'))}

key = hashlib.sha1((here / 'land.py').read_bytes() + (here / 'stream.py').read_bytes()).hexdigest()[:12]
kept = here / f'cache/land-{key}.npz'
if kept.exists():
    H = dict(np.load(kept))
else:
    H = land.grow(log)
    kept.parent.mkdir(exist_ok=True)
    np.savez(kept, **H)
log('land')


meta = json.load(open(out / 'rocks.json'))
rocks_bin = (out / 'rocks.bin').read_bytes()
shapes = []
for r in meta['rocks']:
    l = r['lods'][0]
    p = np.frombuffer(rocks_bin, np.int16, l['vertices'] * 4, l['position']).reshape(-1, 4)[:, :3] / 32767 * r['scale']
    f = np.frombuffer(rocks_bin, np.uint16, l['indices'], l['index']).reshape(-1, 3)
    shapes.append((p.astype(np.float64), f.astype(np.int64), r['size']))
rng = np.random.default_rng(20261231)


@njit(cache=True)
def bilinear(h, cell, x, z):
    n = h.shape[0]
    fx = min(max(x / cell + n // 2, 0.0), n - 1.001); fz = min(max(z / cell + n // 2, 0.0), n - 1.001)
    i = int(fx); j = int(fz); u = fx - i; v = fz - j
    return (h[j, i] * (1 - u) + h[j, i + 1] * u) * (1 - v) + (h[j + 1, i] * (1 - u) + h[j + 1, i + 1] * u) * v


@njit(cache=True)
def ground_at(A, B, C, D, x, z):
    m = max(abs(x), abs(z))
    if m < 63.4: return bilinear(A, .0625, x, z)
    if m < 250: return bilinear(B, .5, x, z)
    if m < 1000: return bilinear(C, 2., x, z)
    return bilinear(D, 8., x, z)


def gh(x, z):
    return ground_at(H['A'], H['B'], H['C'], H['D'], float(x), float(z))


def quat(axis, a):
    axis = np.asarray(axis, float); axis = axis / np.linalg.norm(axis)
    return np.array([*(axis * math.sin(a / 2)), math.cos(a / 2)])


def qmul(a, b):
    x, y, z, w = a; X, Y, Z, W = b
    return np.array([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z])


def rot(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


KINDS = {'boulder': [0, 1, 2, 3], 'block': [2, 3, 4, 5, 6], 'stone': [4, 5, 6, 7, 8, 9], 'pebble': [6, 7, 8, 9, 10, 11, 12, 13, 14]}
placed = []


def put(kind, x, z, tall, sink):
    k = KINDS[kind][rng.integers(len(KINDS[kind]))]
    p, f, size = shapes[k]
    s = tall / (size[1] * (1 - sink))
    r = max(size[0], size[2]) * s / 2
    e = max(r * .8, .06)
    nx, nz = gh(x - e, z) - gh(x + e, z), gh(x, z - e) - gh(x, z + e)
    n = np.array([nx, 2 * e, nz]); n /= np.linalg.norm(n)
    turn = np.cross([0, 1, 0], n); l = np.linalg.norm(turn)
    q = quat([0, 1, 0], rng.uniform(0, 2 * math.pi))
    a = rng.uniform(0, 2 * math.pi)
    q = qmul(quat([math.cos(a), 0, math.sin(a)], abs(rng.normal(0, .14 if kind in ('boulder', 'block') else .3))), q)
    if l > 1e-5:
        q = qmul(quat(turn, math.asin(min(l, 1)) * .8), q)
    low = min(gh(x + r * .75 * math.cos(b), z + r * .75 * math.sin(b)) for b in np.arange(0, 6.28, .785))
    y = min(gh(x, z), low + size[1] * s * .12) - sink * size[1] * s
    placed.append((x, y, z, *q, s, k))
    return r


def weights(grid, cell):
    """Where stones gather: on and below the rock ribs, along the washes, in loose fields."""
    n = grid.shape[0]
    t = (np.arange(n) - n // 2) * cell
    x, z = np.meshgrid(t, t)
    soft = gaussian_filter(grid, .35 / cell)
    edge = np.clip(soft - gaussian_filter(grid, 1.6 / cell), 0, None)
    foot = np.clip(gaussian_filter(edge, .7 / cell) / .05, 0, 1)
    field = smooth(-.05, .55, fbm(x, z, 21, 3, .5, 201))
    knots = smooth(.05, .6, fbm(x, z, 5.5, 3, .55, 202))
    return x, z, .05 + 1.0 * foot + .55 * field * (.25 + .75 * knots) + .25 * knots


def scatter(x, z, w, count, keep):
    c = np.cumsum((w * keep).ravel().astype(np.float64)); c /= c[-1]
    i = np.searchsorted(c, rng.random(count))
    step = x[0, 1] - x[0, 0]
    return x.ravel()[i] + rng.uniform(-.5, .5, count) * step, z.ravel()[i] + rng.uniform(-.5, .5, count) * step


a4 = H['A'][::4, ::4]
x, z, w = weights(a4, .25)
mask = H['mask'][::4, ::4]
inside = np.maximum(np.abs(x), np.abs(z)) < 63.3
wet = H['wet'][::4, ::4]
free = (1 - smooth(.02, .3, mask)) * inside * (1 - .93 * wet)
family = []
for px, pz in zip(*scatter(x, z, w ** 1.5, 26, free * (np.hypot(x, z) > 9))):
    tall = rng.uniform(.55, 1.35)
    family.append((px, pz, put('boulder', px, pz, tall, rng.uniform(.22, .42)), tall))
for px, pz in zip(*scatter(x, z, w ** 1.3, 230, free)):
    tall = .2 + .32 * rng.random() ** 1.6
    family.append((px, pz, put('block', px, pz, tall, rng.uniform(.2, .45)), tall))
for px, pz in zip(*scatter(x, z, w, 1100, (1 - smooth(.04, .5, mask)) * inside * (1 - .55 * wet))):
    put('stone', px, pz, .07 + .15 * rng.random() ** 2, rng.uniform(.18, .45))
for px, pz in zip(*scatter(x, z, w, 3000, (1 - .55 * mask) * inside * (1 + 1.2 * wet))):
    put('pebble', px, pz, .03 + .05 * rng.random() ** 2, rng.uniform(.15, .45))
rd, ri, _ = stream.near(x, z); ru = rd / stream.L['half'][ri]; clear = (1 - stream.L['ford'][ri]) ** 2 * inside * (np.hypot(x + 9, z - 7) > 7)
for px, pz in zip(*scatter(x, z, w ** .5, 15, (ru < .86) * clear)):
    tall = rng.uniform(.45, 1.15); family.append((px, pz, put('boulder', px, pz, tall + .35, rng.uniform(.25, .4)), tall))
for px, pz in zip(*scatter(x, z, w ** .5, 34, np.exp(-((ru - 1.08) / .13) ** 2) * clear)):
    tall = rng.uniform(.35, 1.3); family.append((px, pz, put('boulder', px, pz, tall, rng.uniform(.25, .42)), tall))
for px, pz in zip(*scatter(x, z, w ** .5, 170, (ru < 1.35) * (ru > .35) * clear)):
    tall = rng.uniform(.14, .45); family.append((px, pz, put('block', px, pz, tall, rng.uniform(.2, .45)), tall))
for px, pz, r, tall in family:
    for _ in range(rng.poisson(5 if tall > .5 else 3)):
        a, d = rng.uniform(0, 6.283), r * (.8 + rng.exponential(.7))
        qx, qz = px + math.cos(a) * d, pz + math.sin(a) * d
        if max(abs(qx), abs(qz)) > 63.2: continue
        e = mask[min(int(qz / .25 + 256), 511), min(int(qx / .25 + 256), 511)]
        s = min(tall * rng.uniform(.08, .4), .3)
        if s < .025 or (e > .2 and s > .07): continue
        put('stone' if s > .07 else 'pebble', qx, qz, s, rng.uniform(.15, .4))
near = len(placed)
b1 = H['B']
x, z, w = weights(b1, .5)
m = np.maximum(np.abs(x), np.abs(z))
for px, pz in zip(*scatter(x, z, w ** 1.5, 330, (m > 65) * (m < 250))):
    r = put('boulder', px, pz, .5 + 2.2 * rng.random() ** 2.2, rng.uniform(.2, .42))
for px, pz in zip(*scatter(x, z, w ** 1.3, 1500, (m > 64) * (m < 200))):
    put('block', px, pz, .2 + .5 * rng.random() ** 1.6, rng.uniform(.2, .45))
for px, pz in zip(*scatter(x, z, w, 2400, (m > 63.5) * (m < 120))):
    put('stone', px, pz, .08 + .16 * rng.random() ** 2, rng.uniform(.18, .45))
placed = np.array(placed)
log('rocks', near, 'near,', len(placed), 'in all')


WIND = np.array([.871, -.491])


@njit(cache=True)
def drift(add, cell, x, z, r, tall, wx, wz):
    n = add.shape[0]
    R = r * 5.5
    i0 = max(int((x - R) / cell) + n // 2, 0); i1 = min(int((x + R) / cell) + n // 2 + 1, n - 1)
    j0 = max(int((z - R) / cell) + n // 2, 0); j1 = min(int((z + R) / cell) + n // 2 + 1, n - 1)
    for j in range(j0, j1 + 1):
        for i in range(i0, i1 + 1):
            dx = (i - n // 2) * cell - x; dz = (j - n // 2) * cell - z
            d = math.hypot(dx, dz) / r
            a = (dx * wx + dz * wz) / r; p = (-dx * wz + dz * wx) / r
            v = .17 * tall * math.exp(-(max(d - .75, 0.) / .42) ** 2) * (1 + .35 * a / max(d, .3))
            if a > 0:
                w = .75 + .12 * a
                v = max(v, .30 * tall * math.exp(-(p / w) ** 2) * math.exp(-(a / 2.3) ** 1.5))
            elif d < 2.2:
                v -= .05 * tall * math.exp(-((d - 1.35) / .3) ** 2) * min(-a, 1.)
            if abs(v) > abs(add[j, i]): add[j, i] = v


for name, lo, hi in (('A', 0, near), ('B', near, len(placed))):
    n, cell = GRIDS[name]
    add = np.zeros((n, n), np.float32)
    for row in placed[lo:hi]:
        size = shapes[int(row[8])][2]; s = row[7]
        r = (size[0] + size[2]) * s / 4; tall = row[1] + size[1] * s - gh(row[0], row[2])
        if r > cell * 1.2: drift(add, cell, row[0], row[2], r, min(tall, .9), WIND[0], WIND[1])
    x, z = land.coords(name)
    m = np.maximum(np.abs(x), np.abs(z))
    keep = (1 - smooth(61, 62.8, m)) * (1 - .8 * H['mask']) * (1 - H['wet']) if name == 'A' else smooth(64.5, 67, m) * (1 - smooth(225, 240, m))
    H[name] = (H[name] + np.clip(add, -.06, .22) * keep).astype(np.float32)


@njit(cache=True, parallel=True)
def seam(A, B):
    n = A.shape[0]
    for j in prange(n):
        z = (j - n // 2) * .0625
        for i in range(n):
            x = (i - n // 2) * .0625
            e = min(max((max(abs(x), abs(z)) - 60.5) / 2.4, 0.), 1.)
            if e > 0:
                e = e * e * (3 - 2 * e)
                A[j, i] = A[j, i] * (1 - e) + bilinear(B, .5, x, z) * e


seam(H['A'], H['B'])


FINE = 1 / 64
NF = 8192


@njit(cache=True)
def fill(top, tri, cell, n):
    for k in range(tri.shape[0]):
        ax, ay, az, bx, by, bz, cx, cy, cz = tri[k]
        i0 = max(int(math.ceil(min(ax, bx, cx) / cell)) + n // 2, 0); i1 = min(int(math.floor(max(ax, bx, cx) / cell)) + n // 2, n - 1)
        j0 = max(int(math.ceil(min(az, bz, cz) / cell)) + n // 2, 0); j1 = min(int(math.floor(max(az, bz, cz) / cell)) + n // 2, n - 1)
        d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
        if abs(d) < 1e-14: continue
        for j in range(j0, j1 + 1):
            pz = (j - n // 2) * cell - az
            for i in range(i0, i1 + 1):
                px = (i - n // 2) * cell - ax
                u = (px * (cz - az) - (cx - ax) * pz) / d; v = ((bx - ax) * pz - px * (bz - az)) / d
                if u >= -1e-9 and v >= -1e-9 and u + v <= 1 + 1e-9:
                    y = ay + u * (by - ay) + v * (cy - ay)
                    if y > top[j, i]: top[j, i] = y


def triangles(row):
    p, f, _ = shapes[int(row[8])]
    v = (p * row[7]) @ rot(row[3:7]).T + row[:3]
    return v[f].reshape(-1, 9)


top = np.full((NF, NF), -1e9, np.float32)
for row in placed[:near]:
    fill(top, triangles(row), FINE, NF)


@njit(cache=True, parallel=True)
def above(top, A, cell, n):
    out = np.zeros((n, n), np.float32)
    for j in prange(n):
        for i in range(n):
            if top[j, i] > -1e8:
                d = top[j, i] - bilinear(A, .0625, (i - n // 2) * cell, (j - n // 2) * cell)
                if d > 0: out[j, i] = d
    return out


STEP = .0005
q = lambda h, lo, step: np.round((h - lo) / step).astype(np.int32)
grids = {}
for k in 'ABCD':
    step = {'A': .0005, 'B': .002, 'C': .008, 'D': .03}[k]
    lo = float(H[k].min())
    grids[k] = (q(H[k], lo, step), lo, step)
    H[k] = (grids[k][0] * step + lo).astype(np.float32)
delta = above(top, H['A'], FINE, NF)
delta[:8] = 0; delta[-8:] = 0; delta[:, :8] = 0; delta[:, -8:] = 0
log('top, share under rock', float((delta > 0).mean()))


@njit(cache=True)
def rice(v, n, stride, buf):
    """Each value minus what its three neighbours foretell, in groups of 32 with their own Rice length."""
    total = v.shape[0]
    r = np.empty(total, np.int64)
    for i in range(total):
        x = i % stride
        p = 0
        if i >= stride:
            p = v[i - stride] if x == 0 else v[i - 1] + v[i - stride] - v[i - stride - 1]
        elif x > 0:
            p = v[i - 1]
        d = v[i] - p
        r[i] = d * 2 if d >= 0 else -d * 2 - 1
    bit = 0

    for g in range(0, total, 32):
        e = min(g + 32, total)
        best = 1 << 60; k = 0
        for c in range(15):
            s = 0
            for i in range(g, e):
                h = r[i] >> c
                s += (h + 1 + c) if h < 20 else 20 + 20
            if s < best:
                best = s; k = c
        for b in range(4):
            if (k >> b) & 1: buf[bit >> 3] |= 1 << (bit & 7)
            bit += 1
        for i in range(g, e):
            h = r[i] >> k
            if h < 20:
                for _ in range(h):
                    buf[bit >> 3] |= 1 << (bit & 7); bit += 1
                bit += 1
                for b in range(k):
                    if (r[i] >> b) & 1: buf[bit >> 3] |= 1 << (bit & 7)
                    bit += 1
            else:
                for _ in range(20):
                    buf[bit >> 3] |= 1 << (bit & 7); bit += 1
                for b in range(20):
                    if (r[i] >> b) & 1: buf[bit >> 3] |= 1 << (bit & 7)
                    bit += 1
    return (bit + 7) >> 3


def pack(v, stride):
    v = v.ravel().astype(np.int64)
    buf = np.zeros(v.size * 6 + 64, np.uint8)
    n = rice(v, 0, stride, buf)
    return buf[:n + (-n % 4)].tobytes()


blob, info = b'', {'version': 1, 'half': land.HALF, 'grids': [], 'dip': DIP.round(5).tolist()}
for k in 'ABCD':
    v, lo, step = grids[k]
    b = pack(v, v.shape[1])
    info['grids'].append({'name': k, 'n': GRIDS[k][0], 'cell': GRIDS[k][1], 'min': lo, 'step': step, 'at': len(blob), 'bytes': len(b)})
    blob += b
BL = 32
nb = NF // BL
dq = np.round(delta / .001).astype(np.int32)
used = dq.reshape(nb, BL, nb, BL).max((1, 3)) > 0
order = np.flatnonzero(used.ravel())
tiles = dq.reshape(nb, BL, nb, BL).transpose(0, 2, 1, 3).reshape(-1, BL, BL)[order]
bits = np.packbits(used.ravel(), bitorder='little').tobytes()
info['rocks'] = {'block': BL, 'cell': FINE, 'n': NF, 'step': .001, 'count': int(order.size), 'map': len(blob)}
blob += bits
b = pack(tiles.reshape(-1, BL), BL)
info['rocks']['at'] = len(blob); info['rocks']['bytes'] = len(b)
blob += b
k = np.linspace(0, 1, 257)[:-1]
info['path'] = land.loop(k).round(3).tolist()
starts = []
for a, b in land.LANES:
    for p, e in ((a, b), (b, a)):
        d = np.array(e, float) - np.array(p, float); l = np.hypot(*d); s = np.array(p) + d / l * 4
        starts.append({'x': round(float(s[0]), 2), 'z': round(float(s[1]), 2), 'heading': round(math.atan2(d[0], d[1]), 4), 'run': round(float(l - 8), 1)})
info['starts'] = starts
info['sun'] = SUN.round(6).tolist()
info['river'], info['pools'] = stream.told([None if np.isnan(v) else float(v) for v in H['pools']])
(out / 'top.bin').write_bytes(blob)
json.dump(info, open(out / 'top.json', 'w'))
log('top.bin', len(blob), [g['bytes'] for g in info['grids']], 'rock blocks', order.size, info['rocks']['bytes'])


@njit(cache=True, inline='always')
def tall(x, z, T, A, B, C, D, rocks):
    m = max(abs(x), abs(z))
    if m < 63.4: return bilinear(T if rocks else A, .0625, x, z)
    if m < 250: return bilinear(B, .5, x, z)
    if m < 1000: return bilinear(C, 2., x, z)
    return bilinear(D, 8., x, z)


@njit(cache=True)
def sunlit(x, y, z, sx, sy, sz, T, A, B, C, D, rocks, first, reach, soft):
    """1 in the sun, 0 in shade, soft where the sun's disc is half hidden and by `soft` metres of unevenness."""
    l = math.hypot(sx, sz); dx = sx / l; dz = sz / l; up = sy / l
    d = first; best = 1.0
    while d < reach:
        h = tall(x + dx * d, z + dz * d, T, A, B, C, D, rocks)
        c = (y + up * d - h) / (d * .0085 + soft)
        if c < best:
            best = c
            if best < -1: return 0.0
        if y + up * d > 700: break
        d += max(first * .7, d * .012)
    return min(max(best * .5 + .5, 0.0), 1.0)


@njit(cache=True, parallel=True)
def sunny(n, cell, S, T, A, B, C, D, first, reach, own):
    """Four looks per point. How the ground itself leans is in its normals already: here a lean of a few millimetres must
    not decide between sun and shade, or a crest that the light only grazes gets a dotted edge."""
    sun = np.empty((n, n), np.float32)
    soft = .012 + .3 * cell
    for j in prange(n):
        for i in range(n):
            s = 0.0
            for k in range(4):
                u = i + (-.125, .375, -.375, .125)[k]; v = j + (-.375, -.125, .125, .375)[k]
                x = (u - n // 2) * cell; z = (v - n // 2) * cell
                s += sunlit(x, bilinear(own, cell, x, z) + soft * .9, z, S[0], S[1], S[2], T, A, B, C, D, True, first, reach, soft)
            sun[j, i] = s / 4
    return sun


@njit(cache=True, parallel=True)
def openness(n, cell, T, A, B, C, D, first, scale, own):
    open_ = np.empty((n, n), np.float32)
    for j in prange(n):
        for i in range(n):
            x = (i - n // 2) * cell; z = (j - n // 2) * cell
            y = own[j, i] + .004
            s = 0.0
            for a in range(12):
                t = (a + .37 * ((i * 7 + j * 3) % 5)) * 0.5235988
                ca = math.cos(t); sa = math.sin(t)
                d = first; m = 0.0
                for _ in range(11):
                    g = (tall(x + ca * d, z + sa * d, T, A, B, C, D, True) - y) / d
                    if g > m: m = g
                    d *= scale
                s += 1 / (1 + m * m)
            open_[j, i] = s / 12
    return open_


T = H['A'].copy()
c = delta[::4, ::4]
T += np.maximum(c, 0)
PLAN = (('A', .07, 900., 1.62), ('B', .5, 2600., 1.75), ('C', 2., 5200., 1.75), ('D', 8., 6000., 1.7))
light, later = {}, {d: {} for d in LATER}
for k, first, reach, scale in PLAN:
    n, cell = GRIDS[k]
    a = (T, H['A'], H['B'], H['C'], H['D'])
    light[k] = sunny(n, cell, SUN, *a, first, reach, H[k]), openness(n, cell, *a, first, scale, H[k])
    for d, S in LATER.items(): later[d][k] = sunny(n, cell, S, *a, first, reach * 2, H[k])
    log('light', k, [round(float(v.mean()), 3) for v in light[k]], 'later', [round(float(v[k].mean()), 3) for v in later.values()])


def gray(a): return np.clip(np.round(a * 255), 0, 255).astype(np.uint8)


Image.fromarray(np.vstack([gray(light['A'][0]), gray(light['A'][1])])).save(out / 'light_near.webp', quality=86, method=5)
Image.fromarray(np.vstack([gray(light[k][c]) for k in 'BCD' for c in (0, 1)])).save(out / 'light_far.webp', quality=86, method=5)
for d, v in later.items():
    Image.fromarray(gray(v['A'])).save(out / f'day{d}_near.webp', quality=86, method=5)
    Image.fromarray(np.vstack([gray(v[k]) for k in 'BCD'])).save(out / f'day{d}_far.webp', quality=86, method=5)


def cover(k):
    n, cell = GRIDS[k]
    h = H[k]
    if k == 'A': h = h[::2, ::2]; cell *= 2; n //= 2
    t = (np.arange(n) - n // 2) * cell
    x, z = np.meshgrid(t, t)
    gz, gx = np.gradient(h, cell)
    slope = np.hypot(gx, gz)
    s1 = {'A': 4, 'B': 3, 'C': 3, 'D': 2}[k]
    hollow = (gaussian_filter(h, s1 * 3) - gaussian_filter(h, s1 * .6)) / (cell * s1)
    patch = fbm(x, z, 17 if k in 'AB' else 160, 4, .55, 301)
    sand = smooth(-.03, .16, hollow - .28 * slope + .10 * patch)
    ridge = (h - gaussian_filter(h, s1 * 2)) / (cell * s1)
    bare = np.maximum(smooth({'A': .42, 'B': .36, 'C': .42, 'D': .45}[k], {'A': .85, 'B': .75, 'C': .85, 'D': .9}[k], slope),
                      smooth(.05, .22, ridge + .04 * patch) * .9)
    u, w = land.across(x, z)
    crust = smooth(.12, .5, fbm(x, z, 75, 3, .5, 302)) * smooth(-.1, .25, hollow * 3 + .3 * fbm(x, z, 9, 3, .5, 303)) * (1 - smooth(.12, .3, slope)) * (1 - smooth(200, 480, np.abs(w)))
    if k in 'CD':
        crust = H['blade'] if k == 'C' else land.blades(x, z)[1]
        bare = np.maximum(bare, crust)
    if k == 'A':
        bare = np.maximum(bare * .8, H['block'][::2, ::2])
        sand = np.maximum(sand, .6 * H['mask'][::2, ::2] * smooth(-.3, .4, patch))
        sand = np.maximum(sand, H['wet'][::2, ::2] * smooth(-.30, .10, patch) * .85); crust = crust * (1 - H['wet'][::2, ::2])
    return np.stack([gray(gaussian_filter(v, .7)) for v in (sand, bare, crust)], -1)


covers = [cover(k) for k in 'ABCD']
Image.fromarray(np.vstack(covers)).save(out / 'cover.webp', quality=80, method=5)


shades = {d: np.zeros((len(placed), 2), np.uint8) for d in LATER}
rec = np.zeros(len(placed), np.dtype([('p', '<f4', 3), ('s', '<f4'), ('q', '<i2', 4), ('k', 'u1'), ('lo', 'u1'), ('hi', 'u1'), ('ao', 'u1'), ('r', '<f4')]))
for i, row in enumerate(placed):
    k = int(row[8]); size = shapes[k][2]; s = row[7]
    x, y, z = row[:3]
    g = gh(x, z); up = y + size[1] * s * .9
    args = (T, H['A'], H['B'], H['C'], H['D'], False)
    first = max(size[0], size[2]) * s * .3
    sun = lambda S, far: [sunlit(x, at, z, *S, *args, max(first, .1), far, .012) for at in (g + .02, max(up, g + .02))]
    lo, hi = sun(SUN, 2600.)
    for d, S in LATER.items(): shades[d][i] = [round(v * 255) for v in sun(S, 5200.)]
    m = max(abs(x), abs(z))
    name = 'A' if m < 63 else 'B'
    n, cell = GRIDS[name]
    ao = light[name][1][min(int(round(z / cell)) + n // 2, n - 1), min(int(round(x / cell)) + n // 2, n - 1)] if name == 'B' else .9
    rec[i] = (row[:3], s, np.round(row[3:7] * 32767), k, round(lo * 255), round(hi * 255), round(ao * 255), meta['rocks'][k]['scale'] * s * 1.25)
near_order = np.argsort(np.arange(len(rec)) >= near, kind='stable')
rec[near_order].tofile(out / 'placed.bin')
for d, v in shades.items(): v[near_order].tofile(out / f'day{d}_stones.bin')
log('placed', rec.nbytes)

shots = here / '../../shots'
shots.mkdir(exist_ok=True)
for d, v in later.items(): Image.fromarray(np.hstack([gray(v['A'][512:1536, 512:1536]), gray(v['B'])])).save(shots / f'light{d}.jpg', quality=88)
Image.fromarray(np.hstack([gray(light['A'][0][768:1792, 768:1792]), gray(light['A'][1][768:1792, 768:1792])])).save(shots / 'light.jpg', quality=88)
Image.fromarray(np.hstack([np.vstack(covers[:2]), np.vstack(covers[2:])])).resize((1400, 1400)).save(shots / 'cover.jpg', quality=85)
for f in sorted(out.iterdir()): print(f.name, f.stat().st_size)
print('total', sum(f.stat().st_size for f in out.iterdir()))
