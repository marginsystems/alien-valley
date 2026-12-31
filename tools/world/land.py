"""The valley as four nested height grids, each point of a coarse one lying on a point of the finer one.

  A  2048 at 0.0625 m   the playable square
  B  1024 at 0.5 m      the ground around it
  C  1024 at 2 m        the valley and its hogbacks
  D  1024 at 8 m        the ranges on the horizon

Everything leans one way: the strata of the whole country dip along DIP. That one rule makes the low rock
ribs underfoot, the hogbacks and the ranges, and it is what looks foreign about the place.
"""
import math
import numpy as np
from numba import njit, prange

GRIDS = {'A': (2048, 0.0625), 'B': (1024, 0.5), 'C': (1024, 2.0), 'D': (1024, 8.0)}
DIP = np.array([math.cos(math.radians(-38)), math.sin(math.radians(-38))])   # the way the layers go down (x, z)
AXIS = np.array([0.30, 0.954])                                               # the way the valley runs
AXIS = AXIS / np.hypot(*AXIS)
HALF = 60.0


def coords(name):
    n, c = GRIDS[name]
    t = (np.arange(n) - n // 2) * c
    return np.meshgrid(t, t)            # x along columns, z along rows


@njit(cache=True, inline='always')
def _hash(i, j, s):
    h = (i * 374761393 + j * 668265263 + s * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return (h ^ (h >> 16)) & 0xffffffff


@njit(cache=True, inline='always')
def _grad(i, j, s, x, y):
    a = _hash(i, j, s) * (6.283185307179586 / 4294967296.0)
    return math.cos(a) * x + math.sin(a) * y


@njit(cache=True, inline='always')
def gnoise(x, y, s):
    i = math.floor(x); j = math.floor(y)
    fx = x - i; fy = y - j
    i = int(i); j = int(j)
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    a = _grad(i, j, s, fx, fy); b = _grad(i + 1, j, s, fx - 1, fy)
    c = _grad(i, j + 1, s, fx, fy - 1); d = _grad(i + 1, j + 1, s, fx - 1, fy - 1)
    return 1.5 * ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v)


@njit(cache=True, parallel=True)
def fbm(x, z, wave, octaves, gain, seed):
    """Sum of noise, first wavelength in metres. Roughly -1..1."""
    out = np.zeros(x.shape, np.float32)
    for r in prange(x.shape[0]):
        for c in range(x.shape[1]):
            f = 1.0 / wave; a = 1.0; v = 0.0
            px = x[r, c]; pz = z[r, c]
            for o in range(octaves):
                # turned a little every octave, so no direction shows
                v += a * gnoise(px * f, pz * f, seed + o * 17)
                px, pz = px * 0.8 - pz * 0.6 + 11.3, px * 0.6 + pz * 0.8 - 7.1
                f *= 2.03; a *= gain
            out[r, c] = v
    return out


@njit(cache=True, parallel=True)
def ribs(t, wave, seed, scarp, fill):
    """Edges of tilted layers across `t` metres: a short steep scarp, then a long back. 0..1, and the layer's own number."""
    out = np.zeros(t.shape, np.float32)
    for r in prange(t.shape[0]):
        for c in range(t.shape[1]):
            v = t[r, c] / wave
            i = int(math.floor(v))
            best = 0.0
            for k in range(i - 1, i + 2):
                h = _hash(k, 7, seed) / 4294967296.0
                g = _hash(k, 31, seed) / 4294967296.0
                w = 0.35 + 0.6 * _hash(k, 77, seed) / 4294967296.0
                if g > fill:
                    continue
                d = (v - (k + 0.6 * h)) * wave
                high = 0.35 + 0.65 * _hash(k, 13, seed) / 4294967296.0
                if d < 0:
                    e = 1 + d / scarp
                    e = 0.0 if e < 0 else e * e * (3 - 2 * e)
                else:
                    e = 1 - d / (w * wave)
                    e = 0.0 if e < 0 else e * (0.55 + 0.45 * e)
                best = max(best, high * e)
            out[r, c] = best
    return out


@njit(cache=True, parallel=True)
def slabs(t, s, long, wide, seed):
    """Rock broken into plates along its layers. Returns each plate's own height -1..1, its lean, and the distance to its crack in metres."""
    lift = np.zeros(t.shape, np.float32); gap = np.zeros(t.shape, np.float32)
    for r in prange(t.shape[0]):
        for c in range(t.shape[1]):
            u = s[r, c] / long; v = t[r, c] / wide
            i = int(math.floor(u)); j = int(math.floor(v))
            a = 1e9; b = 1e9; bi = 0; bj = 0; ax = 0.0; ay = 0.0
            for q in range(j - 1, j + 2):
                for p in range(i - 1, i + 2):
                    x = (p + .15 + .7 * _hash(p, q, seed) / 4294967296.0 - u) * long
                    y = (q + .15 + .7 * _hash(p, q, seed + 1) / 4294967296.0 - v) * wide
                    d = math.sqrt(x * x + y * y)
                    if d < a:
                        b = a; a = d; bi = p; bj = q; ax = x; ay = y
                    elif d < b:
                        b = d
            h = _hash(bi, bj, seed + 2) / 2147483648.0 - 1
            lift[r, c] = h + (ay / wide) * .8 * (_hash(bi, bj, seed + 3) / 4294967296.0) + (ax / long) * .5 * (_hash(bi, bj, seed + 4) / 2147483648.0 - 1)
            gap[r, c] = b - a
    return lift, gap


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


@njit(cache=True, parallel=True)
def sample(h, cell, x, z):
    """Bicubic (Catmull-Rom) lookup of a centred grid."""
    n = h.shape[0]
    out = np.empty(x.shape, np.float32)
    for r in prange(x.shape[0]):
        w = np.empty(4); q = np.empty(4)
        for c in range(x.shape[1]):
            fx = min(max(x[r, c] / cell + n // 2, 1.0), n - 2.001); fz = min(max(z[r, c] / cell + n // 2, 1.0), n - 2.001)
            i = int(fx); j = int(fz); u = fx - i; v = fz - j
            for p, f in ((w, u), (q, v)):
                p[0] = f * (-0.5 + f * (1 - 0.5 * f)); p[1] = 1 + f * f * (1.5 * f - 2.5)
                p[2] = f * (0.5 + f * (2 - 1.5 * f)); p[3] = f * f * (0.5 * f - 0.5)
            s = 0.0
            for a in range(4):
                for b in range(4):
                    s += h[min(max(j + a - 1, 0), n - 1), min(max(i + b - 1, 0), n - 1)] * q[a] * w[b]
            out[r, c] = s
    return out


@njit(cache=True)
def rain(h, hard, cell, drops, seed, steps, erode, lay, inertia):
    """Drops run downhill, cut the soft rock and leave what they carry where it gets flat."""
    n = h.shape[0]
    np.random.seed(seed)
    flow = np.zeros(h.shape, np.float32)
    for _ in range(drops):
        x = 1 + np.random.random() * (n - 3); z = 1 + np.random.random() * (n - 3)
        dx = 0.0; dz = 0.0; speed = 1.0; water = 1.0; load = 0.0
        for _s in range(steps):
            i = int(x); j = int(z); u = x - i; v = z - j
            h00 = h[j, i]; h10 = h[j, i + 1]; h01 = h[j + 1, i]; h11 = h[j + 1, i + 1]
            gx = ((h10 - h00) * (1 - v) + (h11 - h01) * v) / cell
            gz = ((h01 - h00) * (1 - u) + (h11 - h10) * u) / cell
            old = h00 * (1 - u) * (1 - v) + h10 * u * (1 - v) + h01 * (1 - u) * v + h11 * u * v
            dx = dx * inertia - gx * (1 - inertia); dz = dz * inertia - gz * (1 - inertia)
            m = math.hypot(dx, dz)
            if m < 1e-6:
                a = np.random.random() * 6.283; dx = math.cos(a); dz = math.sin(a); m = 1.0
            dx /= m; dz /= m
            x2 = x + dx; z2 = z + dz
            if x2 < 1 or z2 < 1 or x2 >= n - 2 or z2 >= n - 2:
                break
            i2 = int(x2); j2 = int(z2); u2 = x2 - i2; v2 = z2 - j2
            new = h[j2, i2] * (1 - u2) * (1 - v2) + h[j2, i2 + 1] * u2 * (1 - v2) + h[j2 + 1, i2] * (1 - u2) * v2 + h[j2 + 1, i2 + 1] * u2 * v2
            fall = (old - new) / cell
            can = max(fall, 0.012) * speed * water * 6.0
            if load > can or fall < 0:
                put = min(-fall, load) if fall < 0 else (load - can) * lay
                load -= put
                put *= cell
                h[j, i] += put * (1 - u) * (1 - v); h[j, i + 1] += put * u * (1 - v)
                h[j + 1, i] += put * (1 - u) * v; h[j + 1, i + 1] += put * u * v
            else:
                take = min((can - load) * erode, max(fall, 0.0)) * (1 - hard[j, i])
                load += take
                take *= cell
                h[j, i] -= take * (1 - u) * (1 - v); h[j, i + 1] -= take * u * (1 - v)
                h[j + 1, i] -= take * (1 - u) * v; h[j + 1, i + 1] -= take * u * v
            flow[j, i] += water
            speed = math.sqrt(max(speed * speed + fall * 4.0, 0.05)); speed = min(speed, 4.0)
            water *= 0.985
            x = x2; z = z2
    return flow


@njit(cache=True)
def slump(h, cell, talus, rounds, share):
    """Loose ground steeper than its angle of rest slides down."""
    n = h.shape[0]
    for _ in range(rounds):
        for j in range(1, n - 1):
            for i in range(1, n - 1):
                best = 0.0; bj = 0; bi = 0
                for dj, di, l in ((0, 1, 1.0), (1, 0, 1.0), (0, -1, 1.0), (-1, 0, 1.0), (1, 1, 1.4142), (-1, 1, 1.4142), (1, -1, 1.4142), (-1, -1, 1.4142)):
                    d = h[j, i] - h[j + dj, i + di] - talus[j, i] * cell * l
                    if d > best:
                        best = d; bj = dj; bi = di
                if best > 0:
                    h[j, i] -= best * share; h[j + bj, i + bi] += best * share
    return h


def across(x, z):
    """Metres along the valley and across it, the valley winding a little."""
    u = x * AXIS[0] + z * AXIS[1]
    w = -x * AXIS[1] + z * AXIS[0]
    bend = 150 * np.sin(u / 760 + .4) + 90 * np.sin(u / 330 + 2.1)
    bend0 = 150 * math.sin(.4) + 90 * math.sin(2.1)
    return u, w - bend + bend0


def ranges(x, z):
    """The big country: valley floor, benches that all lean one way, hogbacks, far ranges."""
    u, w = across(x, z)
    warp = 160 * fbm(x, z, 900, 3, .5, 11)
    a = np.abs(w + warp * .7)
    side = np.where(w > 0, 1.0, 0.0)
    t = x * DIP[0] + z * DIP[1]
    floor = 10 * fbm(x, z, 520, 4, .5, 3) + 26 * smooth(150, 620, a) + u * .004
    wall = smooth(430, 1250, a + 120 * fbm(x, z, 420, 4, .55, 5))
    h = floor + wall * (150 + 110 * fbm(x, z, 1500, 4, .5, 7))
    h += smooth(1300, 3300, a) * (190 + 230 * np.abs(fbm(x, z, 2300, 5, .5, 9)))
    # Hogbacks: long plates standing out of the slopes, scarp to one side, bare back to the other.
    lane = t + 90 * fbm(x, z, 700, 3, .5, 21)
    plates = ribs(lane, 330, 5, 26, .8)
    along = -x * DIP[1] + z * DIP[0]
    broken = smooth(-.28, .42, fbm(along, lane * .35, 520, 4, .55, 33))
    zone = smooth(260, 640, a) * (1 - .6 * smooth(1900, 3600, a))
    h += plates * broken * zone * (62 + 95 * smooth(500, 1500, a))
    small = ribs(lane + 17, 88, 8, 9, .75)
    h += small * smooth(-.2, .5, fbm(along, lane * .4, 210, 4, .55, 35)) * zone * 15
    return h.astype(np.float32)


# Leaning blades of hard rock: where, how long and high, how many side by side.
BLADES = [(445, 318, 95, 88, 3), (-372, 430, 115, 74, 2), (-505, -235, 140, 104, 3), (120, -640, 150, 112, 3), (285, 735, 165, 126, 3), (640, -300, 120, 82, 2), (-150, 740, 130, 105, 2)]


def blades(x, z):
    """Plates left standing when the soft layers beside them went: a sheer face on one side, the bare layer on the other."""
    along = -x * DIP[1] + z * DIP[0]
    t = x * DIP[0] + z * DIP[1]
    out_ = np.zeros(x.shape, np.float32); foot = np.zeros(x.shape, np.float32)
    rough = fbm(x, z, 34, 4, .55, 120)
    for k, (cx, cz, long, high, count) in enumerate(BLADES):
        s0 = -cx * DIP[1] + cz * DIP[0]; t0 = cx * DIP[0] + cz * DIP[1]
        for n in range(count):
            h0 = high * (1, .66, .42)[n]
            s = along - s0 - (n * 23 * (-1) ** (k + n)); l = long * (1, .8, .62)[n]
            d = t - t0 - n * (high * .62) + 3.2 * rough + .06 * s
            crest = 1 - np.abs(np.clip(s / l, -1, 1)) ** 2.2
            # A few large breaks in the crest, not a row of teeth.
            wide = fbm(s, d * .55 + k * 191. + n * 77., 92, 3, .5, 130 + k)
            notch = smooth(.12, .3, fbm(s, d * .4 + k * 57. + n * 31., 58, 2, .5, 137 + k))
            e = h0 * crest * np.clip(.80 + .26 * wide - .24 * notch, .2, 1.05)
            e = e + h0 * .10 * fbm(x, z, 17, 4, .6, 139 + k) * crest
            face = np.where(d < 0, e + d * 2.7, e - d * .98)
            # Layers of the plate step back a little down its face.
            step = 7.5 + 2.5 * wide
            v = face / step; f = v - np.floor(v)
            face = np.where(d < 0, (np.floor(v) + np.clip(f * 2.4, 0, 1)) * step, face)
            face = np.where(face > 0, face + 1.6 * rough * crest, 0)
            out_ = np.maximum(out_, face)
            foot = np.maximum(foot, .30 * e * np.exp(-np.abs(d + 6) / (h0 * .42)))
    return np.maximum(out_, foot).astype(np.float32), smooth(1.5, 7, out_ - foot)


def lean(x, z, h, wave, share, seed):
    """Cuts benches along tilted layers into a slope."""
    t = x * DIP[0] + z * DIP[1]
    q = h + t * .30
    v = q / wave + .35 * fbm(x, z, wave * 9, 3, .5, seed)
    i = np.floor(v)
    f = v - i
    s = i + np.where(f < .72, f * .28 / .72, .28 + (f - .72) * .72 / .28)
    return h + (s - v) * wave * share


# Dry washes through the square: points, half width, depth.
WASHES = [
    (np.array([(-80, -46), (-58, -33), (-41, -30), (-26, -16), (-12, -13), (2, 3), (9, 18), (26, 27), (38, 42), (54, 50), (80, 66)], float), 2.6, .95),
    (np.array([(70, -44), (52, -33), (40, -30), (27, -17), (16, -12), (6, -2), (1, 3)], float), 1.3, .55),
    (np.array([(-66, 58), (-48, 47), (-36, 44), (-20, 33), (-8, 31), (4, 21), (9, 17)], float), 1.0, .42),
]


def curve(points, step=.25):
    """Smooth line through points."""
    p = np.vstack([2 * points[0] - points[1], points, 2 * points[-1] - points[-2]])
    out = []
    for i in range(1, len(p) - 2):
        n = max(2, int(np.hypot(*(p[i + 1] - p[i])) / step))
        f = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * f + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * f ** 2
                         + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * f ** 3))
    return np.vstack(out + [p[-2][None]])


def distance(x, z, line):
    """Distance to a line of points, and which point is nearest."""
    from scipy.spatial import cKDTree
    d, i = cKDTree(line).query(np.stack([x.ravel(), z.ravel()], 1), workers=-1)
    return d.reshape(x.shape).astype(np.float32), i.reshape(x.shape)


def loop(k):
    """The closed walk through the square, k 0..1."""
    a = np.asarray(k) * 2 * np.pi
    r = 37 + 7.5 * np.sin(2 * a + .7) + 4.5 * np.sin(3 * a + 2.0) + 2.2 * np.sin(5 * a)
    return np.stack([r * np.cos(a), r * np.sin(a)], -1)


# Straight runs: from, to.
LANES = [((-44, -8), (30, -36)), ((-34, 22), (44, 6)), ((-6, 52), (14, -50))]


def easy(x, z):
    """1 on the walk and the lanes, 0 away from them."""
    d, _ = distance(x, z, loop(np.linspace(0, 1, 1600)))
    m = 1 - smooth(1.6, 4.2, d)
    for a, b in LANES:
        a = np.array(a, float); b = np.array(b, float)
        f = np.clip(((x - a[0]) * (b - a)[0] + (z - a[1]) * (b - a)[1]) / ((b - a) @ (b - a)), 0, 1)
        d = np.hypot(x - a[0] - f * (b - a)[0], z - a[1] - f * (b - a)[1])
        m = np.maximum(m, 1 - smooth(2.6, 5.5, d))
    return m.astype(np.float32)


def close(x, z, h, fine, mask):
    """What the ground does within a few hundred metres: mounds, ribs of tilted rock, washes, roughness."""
    t = x * DIP[0] + z * DIP[1]
    along = -x * DIP[1] + z * DIP[0]
    wobble = 2.2 * fbm(x, z, 24, 3, .5, 41) + .5 * fbm(x, z, 4, 3, .5, 42)
    rocky = smooth(-.12, .42, fbm(x, z, 46, 3, .5, 43))
    gaps = smooth(-.25, .3, fbm(along, t * 2.2, 15, 4, .6, 44))
    quiet = 1 - .82 * mask
    big = ribs(t + wobble, 13, 51, .85, .8)
    h = h + big * gaps * rocky * .95 * quiet
    if fine:
        less = ribs(t + wobble * .8 + 3, 3.4, 52, .22, .75)
        gaps2 = smooth(-.2, .25, fbm(along, t * 3, 5, 4, .6, 45))
        h = h + less * gaps2 * (.25 + .75 * rocky) * .30 * quiet
        tiny = ribs(t + wobble * .6 + 9, .85, 53, .07, .6)
        h = h + tiny * smooth(-.1, .3, fbm(along, t * 3, 1.6, 3, .6, 46)) * rocky * .075 * quiet
    out_ = np.maximum(np.abs(x), np.abs(z))
    for n, (points, half, deep) in enumerate(WASHES):
        far = smooth(64, 110, out_)
        d, i = distance(x, z, curve(points))
        half = half * (1 + .42 * fbm(x, z, 19, 3, .5, 66 + n))
        d = d + (.55 * fbm(x, z, 5, 3, .5, 60 + n) + .18 * fbm(x, z, 1.1, 2, .5, 63 + n)) * half * .6
        cut = 1 - smooth(half * .62, half * (1.25 + 1.2 * mask), d)
        h = h - cut * deep * (1 - far) - .16 * deep * (1 - smooth(half, half * 3.4, d)) * (1 - far)
    return h.astype(np.float32), rocky, np.maximum(gaps * rocky, 0)


def bedrock(x, z, rocky, ribbed, mask):
    """Where the ribs come through, the rock is cracked into plates that have shifted."""
    t = x * DIP[0] + z * DIP[1] + .35 * fbm(x, z, 3.1, 3, .5, 140); s = -x * DIP[1] + z * DIP[0] + .35 * fbm(x, z, 2.7, 3, .5, 141)
    where = smooth(.32, .62, ribbed + .35 * fbm(x, z, 7, 4, .55, 142)) * (1 - .93 * mask)
    a, ga = slabs(t, s, 1.7, .85, 150)
    b, gb = slabs(t, s, .52, .30, 160)
    crack = np.minimum(smooth(0, .11, ga), .35 + .65 * smooth(0, .055, gb))
    # Some plates are gone, their place filled with sand.
    gone = smooth(-.75, -.45, a)
    h = where * ((.105 * a + .032 * b) * gone + .05 * gone - .085 * (1 - crack) * gone)
    return h.astype(np.float32), (where * gone * (.35 + .65 * crack)).astype(np.float32)


def grow(log=print):
    H = {}
    # D
    x, z = coords('D')
    h = ranges(x, z)
    h = lean(x, z, h, 46, .55 * 1, 71)
    hard = np.clip(.35 + .5 * fbm(x, z, 300, 3, .5, 81), 0, .8).astype(np.float32)
    rain(h, hard, 8.0, 260000, 1, 90, .28, .12, .25)
    slump(h, 8.0, np.full(h.shape, 1.25, np.float32), 6, .3)
    H['D'] = h.copy()
    big, _ = blades(x, z)
    tall = h + big
    log('D', h.min(), h.max())
    # C
    x, z = coords('C')
    base = sample(H['D'], 8.0, x, z)
    a = np.abs(across(x, z)[1])
    rough = smooth(120, 520, a)
    h = base + rough * (6.5 * fbm(x, z, 74, 5, .52, 91)) + (1 - rough) * 1.5 * fbm(x, z, 90, 4, .5, 92)
    h = h * (1 - rough) + rough * lean(x, z, h, 11, .7, 72)
    hard = np.clip(.3 + .6 * fbm(x, z, 90, 3, .5, 82), 0, .85).astype(np.float32)
    rain(h, hard, 2.0, 330000, 2, 110, .3, .12, .25)
    slump(h, 2.0, np.full(h.shape, 1.5, np.float32), 6, .3)
    edge = smooth(880, 1010, np.maximum(np.abs(x), np.abs(z)))
    big, H['blade'] = blades(x, z)
    H['C'] = (h * (1 - edge) + base * edge + big).astype(np.float32)
    H['D'] = tall
    # The middle of the valley stands at height 0.
    base = sample(H['C'], 2.0, x, z)
    lift = float(H['C'][512 - 20:512 + 20, 512 - 20:512 + 20].mean())
    H['C'] -= lift; H['D'] -= lift
    log('C', H['C'].min(), H['C'].max())
    # B
    x, z = coords('B')
    base = sample(H['C'], 2.0, x, z)
    mask = easy(x, z)
    near = 1 - smooth(70, 190, np.maximum(np.abs(x), np.abs(z)))
    flat = base * (1 - near) + near * (base * .45)
    plain = flat + .9 * fbm(x, z, 26, 4, .5, 101) * (1 - .45 * mask)
    hard = np.clip(.35 + .5 * fbm(x, z, 30, 3, .5, 83), 0, .85).astype(np.float32)
    rain(plain, hard, .5, 160000, 3, 90, .2, .12, .3)
    h, _, _ = close(x, z, plain, False, mask)
    slump(h, .5, np.full(h.shape, 1.3, np.float32), 3, .3)
    edge = smooth(222, 252, np.maximum(np.abs(x), np.abs(z)))
    H['B'] = (h * (1 - edge) + base * edge).astype(np.float32)
    H['plain'] = plain
    log('B', H['B'].min(), H['B'].max())
    # A
    x, z = coords('A')
    mask = easy(x, z)
    h = sample(plain, .5, x, z)
    h, rocky, ribbed = close(x, z, h, True, mask)
    grain = (.62 - .30 * mask + .45 * rocky)
    h = h + grain * (.085 * fbm(x, z, 5.5, 3, .5, 111) + .030 * fbm(x, z, 1.3, 3, .55, 112) + .0085 * fbm(x, z, .34, 2, .6, 113))
    soft = np.clip(.55 * smooth(-.1, .4, fbm(x, z, 9, 3, .5, 114)), 0, 1).astype(np.float32)
    rain(h, soft, .0625, 200000, 4, 70, .075, .15, .3)
    broken, block = bedrock(x, z, rocky, ribbed, mask)
    h = (h + broken).astype(np.float32)
    # The walk stays rough but never steps up more than an animal of 0.3 m can take.
    from scipy.ndimage import gaussian_filter
    easyh = gaussian_filter(h, 9)
    steep = gaussian_filter(np.hypot(*np.gradient(easyh, .0625)), 10)
    pull = mask * (.45 + .45 * smooth(.18, .5, steep))
    h = h * (1 - pull) + pull * (gaussian_filter(h, 12) + .35 * (h - easyh))
    slump(h, .0625, np.full(h.shape, 2.4, np.float32) - 1.5 * mask, 4, .3)
    outer = sample(H['B'], .5, x, z)
    edge = smooth(59.6, 62.9, np.maximum(np.abs(x), np.abs(z)))
    H['A'] = (h * (1 - edge) + outer * edge).astype(np.float32)
    H['mask'] = mask; H['block'] = block
    log('A', H['A'].min(), H['A'].max())
    # Hand the fine heights back up, so all four agree wherever they meet.
    H['B'][512 - 127:512 + 128, 512 - 127:512 + 128] = H['A'][8:-1:8, 8:-1:8][:255, :255]
    H['C'][512 - 127:512 + 128, 512 - 127:512 + 128] = H['B'][4::4, 4::4][:255, :255]
    H['D'][512 - 127:512 + 128, 512 - 127:512 + 128] = H['C'][4::4, 4::4][:255, :255]
    return H
