"""Somewhere to go: what far.py lays into the land around the middle, and what stands on it.

Everything is made in code. The rock of the arch, the balanced rock and the standing stones is worn along the same tilted layers whose
colours the page paints, so a band runs on from the ground into them.
"""
import json, math
from pathlib import Path
import numpy as np
from numba import njit, prange
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates
import land
from land import DIP, fbm, smooth

STONES, RIVER_BEND, ARCH, CRATER, PAN, FALL, NEEDLE, BONES = (-152., -10.), (-52., 121.), (30., -148.), (-138., -128.), (117., 9.), (160., -62.), (164., 121.), (-116., 164.)
RIVER = [(-226, 58), (-204, 70), (-178, 86), (-148, 86), (-116, 106), (-84, 102), (-52, 121), (-22, 146), (4, 168), (6, 198), (16, 226), (20, 250)]
CRATER_R, PAN_R = 23., 30.
PLACES = [(p['name'], p['x'], p['z'], p['r']) for p in json.loads((Path(__file__).parent / 'places.json').read_text())]
assert [p[1:3] for p in PLACES] == [STONES, RIVER_BEND, ARCH, CRATER, PAN, FALL, NEEDLE, BONES]
q_of = lambda x, y, z: y + .30 * (x * DIP[0] + z * DIP[1])      # height across the layers


def at(h, x, z):
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
    return map_coordinates(h, [(z.ravel() + 256) * 2, (x.ravel() + 256) * 2], order=1, mode='nearest').reshape(x.shape)


# ---------- the ground, every half metre ----------
def river(X, Z, h):
    line = land.curve(np.array(RIVER, float), .5); d, i = land.distance(X, Z, line)
    g = gaussian_filter1d(at(gaussian_filter(h, 10), line[:, 0], line[:, 1]), 30, mode='nearest')
    fall = np.linspace(g[:20].mean(), g[-20:].mean(), len(g)); bed = np.clip(.55 * fall + .45 * g, g - .9, g + .3) - 2.9
    t = np.gradient(gaussian_filter1d(line, 8, axis=0, mode='nearest'), axis=0); t /= np.hypot(*t.T)[:, None]
    turn = gaussian_filter1d(t[:, 0] * np.gradient(t[:, 1]) - t[:, 1] * np.gradient(t[:, 0]), 14, mode='nearest') / .5
    side = (X - line[i, 0]) * -t[i, 1] + (Z - line[i, 1]) * t[i, 0]                                   # which bank, in metres from the middle
    cut = np.clip(-np.sign(side) * turn[i] * 38, -1, 1)                                               # 1 at the outside of a bend: there the bank breaks off
    half = 5.4 + 1.5 * fbm(X, Z, 21, 3, .5, 501) + .8 * fbm(X, Z, 6, 3, .5, 502)
    wide = 3.6 - 2.2 * np.clip(cut, 0, 1) + 5.5 * np.clip(-cut, 0, 1)
    v = np.clip((d - half) / wide, 0, 1); v = np.where(cut > 0, v ** .8, v * v * (3 - 2 * v))
    floor = bed[i] + .30 * fbm(X, Z, 8, 3, .55, 503) + .45 * np.clip(-side * np.sign(turn[i]) / 6, -.6, .6) * np.clip(np.abs(turn[i]) * 30, 0, 1)
    floor = floor - .40 * np.exp(-((side - 2.4 * np.sin(i * .035)) / 1.1) ** 2)                       # the last water kept to a narrow run
    return np.where(d < half + wide, np.minimum(floor * (1 - v) + h * v, h + .3), h), 1 - smooth(half - .5, half + wide + 1.5, d)


def crater(X, Z, h):
    x, z = X - CRATER[0], Z - CRATER[1]; d = np.hypot(x, z) + 1e-6; a = np.arctan2(z, x)
    u = d / (CRATER_R * (1 + .07 * np.sin(2 * a + 1) + .05 * np.sin(3 * a + 4) + .04 * np.sin(5 * a)) + 1.4 * fbm(X, Z, 9, 3, .55, 511))
    gap = np.exp(-(np.angle(np.exp(1j * (a - .42))) / .42) ** 2)                                      # to the south-east the rim has slumped: there one can walk in
    bowl = -4.0 * (1 - u ** 2.1) + 2.2 * u ** 6; easy = -4.0 * np.clip(1 - u, 0, 1) + .35 * u ** 6
    z_in = np.maximum(bowl * (1 - gap) + easy * gap, -3.5 + .12 * fbm(X, Z, 5, 3, .5, 512) - .25 * (1 - np.clip(u * 2, 0, 1)))
    z_out = (2.8 * (1 - .86 * gap)) * np.clip(u, 1, 9) ** -3.4 * (1 + .30 * fbm(X, Z, 6, 3, .55, 513))
    rest = gaussian_filter(h, 14); w = 1 - smooth(1.1, 1.9, u)
    return (h * (1 - w) + (rest * .8 + h * .2) * w) + np.where(u < 1, z_in, z_out) * (1 - smooth(2.6, 3.4, u)), 1 - smooth(.55, .95, u), u


def pan(X, Z, h):
    x, z = X - PAN[0], Z - PAN[1]; a = np.arctan2(z, x)
    u = np.hypot(x, z) / (PAN_R * (1 + .13 * np.sin(2 * a + .5) + .08 * np.sin(3 * a + 2)) + 5 * fbm(X, Z, 24, 3, .55, 521))
    level = np.percentile(gaussian_filter(h, 6)[u < 1], 30); m = 1 - smooth(.92, 1.28, u)
    flat = level + .05 * fbm(X, Z, 13, 3, .5, 522)
    return h * (1 - m) + flat * m, m, 1 - smooth(.97, 1.03, u + .05 * fbm(X, Z, 3, 3, .6, 523))


def fallen(X, Z, h):
    """A piece of the cliff has come down: a fan of debris below, a bite out of the edge above."""
    s = gaussian_filter(h, 2)
    soft = gaussian_filter(h, 12); gx, gz = [float(at(soft, FALL[0] + a * 6, FALL[1] + b * 6) - at(soft, FALL[0] - a * 6, FALL[1] - b * 6)) for a, b in ((1, 0), (0, 1))]
    l = math.hypot(gx, gz); ux, uz = gx / l, gz / l                                                   # uphill
    run = np.arange(-6, 24, .5); line = at(s, FALL[0] + ux * run, FALL[1] + uz * run); top = run[np.argmax(np.gradient(line))] + 2.
    ax, az = FALL[0] + ux * top, FALL[1] + uz * top; apex = float(at(s, ax, az)) - .2
    d = np.hypot(X - ax, Z - az) + 1.6 * fbm(X, Z, 10, 3, .55, 531)
    fan = apex - .52 * d + .45 * fbm(X, Z, 3.4, 3, .6, 532)
    return np.maximum(h, np.where(d < 22, fan, -99)), np.exp(-np.maximum(d - 4, 0) / 9), (ax, az, apex)


def ground(X, Z, h):
    """The land with its places. Also where it is calm, where salt lies, and how many stones each spot takes."""
    h, wet = river(X, Z, h); h, inside, rim = crater(X, Z, h); h, flat, salt = pan(X, Z, h); h, scree, apex = fallen(X, Z, h)
    for (cx, cz), r, tall in ((NEEDLE, 8, 1.5), (ARCH, 15, .5), (BONES, 13, .4)):
        d = np.hypot(X - cx, Z - cz); w = 1 - smooth(r * .9, r * 2.2, d); h = h * (1 - .6 * w) + gaussian_filter(h, 12) * .6 * w + tall * np.exp(-(d / r) ** 2)
    calm = np.maximum.reduce([wet, inside * .8, flat, 1 - smooth(12, 24, np.hypot(X - BONES[0], Z - BONES[1])), .8 * (1 - smooth(10, 26, np.hypot(X - ARCH[0], Z - ARCH[1])))])
    few = np.clip(1 - .75 * wet - 1.05 * flat - .5 * inside, 0, 1)
    return h, calm, salt, few, scree, apex, rim


# ---------- roads ----------
ROADS = [('pod', 'salt pan'), ('salt pan', 'fallen cliff'), ('fallen cliff', 'rock arch'), ('rock arch', 'crater'), ('crater', 'standing stones'), ('standing stones', 'dry river'),
         ('dry river', 'bones'), ('dry river', 'balanced rock'), ('balanced rock', 'salt pan'), ('pod', 'rock arch'), ('pod', 'standing stones')]
# Where a road reaches a place: at its edge, with the best view.
DOORS = {'pod': (13., 36.5), 'standing stones': (-118., -14.), 'dry river': (-46., 104.), 'rock arch': (30., -122.), 'crater': (-108., -116.), 'salt pan': (92., 6.), 'fallen cliff': (132., -58.), 'balanced rock': (142., 128.), 'bones': (-92., 154.)}
ROAM = [(96, -78), (62, -112), (6, -112), (-52, -124), (-96, -84), (-116, -46), (-112, 20), (-126, 70), (-146, 112), (-74, 146), (-30, 178), (40, 188), (112, 178), (150, 92), (118, 48), (128, -28)]


def ways(h, tall):
    """Cheapest ways over the land, cell of a metre: flat ones, wide enough. tall: how high the rocks stand in the middle, per metre."""
    from skimage.graph import MCP_Geometric
    g = gaussian_filter(h, 2)[::2, ::2]; slope = np.hypot(*np.gradient(g)); slope = np.maximum(slope, gaussian_filter(slope, 1.5))
    n = np.arange(512) - 256.; x, z = np.meshgrid(n, n); m = np.maximum(np.abs(x), np.abs(z))
    cost = 1 + (slope / .16) ** 2 * 2 + 60 * smooth(.26, .40, slope) + 200 * smooth(186, 196, m)
    free = distance_transform_edt(tall < .24); cost += np.where(m < 66, 26 * np.clip(3.4 - free, 0, 3.4), 0)
    for name, cx, cz, r in PLACES:
        if name not in ('dry river', 'salt pan'): cost += 60 * (np.hypot(x - cx, z - cz) < r + 1)
    c = lambda p: (int(round(p[1])) + 256, int(round(p[0])) + 256)
    def go(a, b, extra=0.):
        m_ = MCP_Geometric(cost + extra); m_.find_costs([c(a)], [c(b)]); p = np.array(m_.traceback(c(b)), float) - 256
        p = p[:, ::-1]; s = gaussian_filter1d(p, 3.2, axis=0, mode='nearest'); s[0], s[-1] = a, b
        return s
    roads = [go(DOORS[a], DOORS[b]) for a, b in ROADS]
    line = [go(ROAM[k], ROAM[(k + 1) % len(ROAM)], 60 * (m < 66))[:-1] for k in range(len(ROAM))]
    loop_ = gaussian_filter1d(np.vstack(line), 5, axis=0, mode='wrap')
    return roads, loop_


def steps(p, step, closed=False):
    """The same way in even steps."""
    if closed: p = np.vstack([p, p[:1]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = max(2, int(round(s[-1] / step))); t = np.linspace(0, s[-1], n + (not closed), endpoint=not closed)
    return np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], -1)


def drivable(X, Z, h, lines):
    """Years of the same feet and wheels: along the ways the ground is worn even."""
    m = np.maximum(np.abs(X), np.abs(Z)); d, _ = land.distance(X, Z, np.vstack([steps(p, .5) for p in lines]))
    w = (1 - smooth(2.6, 6.5, d)) * smooth(62, 68, m)
    for s in (9, 6, 4): h = h * (1 - w) + gaussian_filter(h, s) * w
    return h, d


# ---------- shapes ----------
@njit(cache=True, inline='always')
def _h3(i, j, k, s):
    v = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) & 0xffffffff
    v = ((v ^ (v >> 13)) * 1274126177) & 0xffffffff
    return v ^ (v >> 16)


@njit(cache=True, inline='always')
def _g3(i, j, k, s, x, y, z):
    v = _h3(i, j, k, s) % 12
    a = x if v < 8 else y; b = y if v < 4 else (x if v == 12 else z)
    return (a if v & 1 else -a) + (b if v & 2 else -b)


@njit(cache=True, parallel=True)
def noise3(x, y, z, wave, octaves, gain, seed):
    x = x.astype(np.float64).ravel(); y = y.astype(np.float64).ravel(); z = z.astype(np.float64).ravel(); out = np.empty(x.shape[0], np.float32)
    for n in prange(x.shape[0]):
        s = 0.; a = 1.; f = 1 / wave
        for o in range(octaves):
            u = x[n] * f + o * 17.3; v = y[n] * f + o * 9.1; w = z[n] * f - o * 5.7
            i = int(math.floor(u)); j = int(math.floor(v)); k = int(math.floor(w)); u -= i; v -= j; w -= k
            p = u * u * u * (u * (u * 6 - 15) + 10); q = v * v * v * (v * (v * 6 - 15) + 10); r = w * w * w * (w * (w * 6 - 15) + 10); t = 0.
            for c in range(8):
                di = c & 1; dj = c >> 1 & 1; dk = c >> 2
                t += _g3(i + di, j + dj, k + dk, seed + o, u - di, v - dj, w - dk) * (p if di else 1 - p) * (q if dj else 1 - q) * (r if dk else 1 - r)
            s += a * t; a *= gain; f *= 2
        out[n] = s
    return out


def worn(d, x, y, z, much=1.):
    """Wind and water on a shape: hard layers stand out, soft ones are eaten back, lumps, cracks, grain."""
    q = q_of(x, y, z) + .35 * noise3(x, y, z, 5., 2, .5, 601).reshape(d.shape); s = np.zeros_like(q)
    one = lambda wave, seed: noise3(q * 0 + seed * 3.7, q, q * 0 + .5, wave, 1, .5, seed).reshape(d.shape)
    layer = np.tanh(one(2.3, 611) * 5) * .30 + np.tanh(one(.85, 612) * 5) * .14 + np.tanh(one(.33, 613) * 4) * .045
    lumps = .55 * noise3(x, y * 1.4, z, 3.6, 3, .5, 621).reshape(d.shape) + .10 * noise3(x, y * 1.8, z, .7, 3, .55, 622).reshape(d.shape)
    crack = np.abs(noise3(x, y * .35, z, 2.4, 2, .5, 631).reshape(d.shape)); crack = -.34 * np.exp(-(crack / .035) ** 2)
    return d - much * (layer + lumps + crack)


def both(a, b, k):
    f = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - f) + a * f - k * f * (1 - f)


def mesh(field, lo, hi, step, name, least=.5):
    """field(x, y, z) < 0 inside. Marching cubes over the box. Pieces smaller than `least` of the largest one hang in the air: they go."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from skimage.measure import marching_cubes
    ax = [np.arange(a, b + step, step, dtype=np.float32) for a, b in zip(lo, hi)]; x, y, z = np.meshgrid(*ax, indexing='ij')
    f = field(x, y, z).astype(np.float32); f[0], f[-1], f[:, -1], f[:, :, 0], f[:, :, -1] = 1, 1, 1, 1, 1
    v, t, n, _ = marching_cubes(f, 0, spacing=(step,) * 3)
    if np.mean(map_coordinates(f, ((v + n * step) / step).T, order=1, mode='nearest')) < 0: n = -n                  # outwards, faces too
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    if np.mean(np.sum(np.cross(b - a, c - a) * n[t[:, 0]], 1)) < 0: t = t[:, ::-1]
    _, piece = connected_components(coo_matrix((np.ones(len(t) * 2, bool), (t[:, [0, 1]].ravel(), t[:, [1, 2]].ravel())), shape=(len(v),) * 2), directed=False)
    many = np.bincount(piece); stay = many[piece] > least * many.max(); new = np.cumsum(stay) - 1; t = new[t[stay[t[:, 0]]]]; v, n = v[stay], n[stay]
    v += np.array([a[0] for a in ax], np.float32)
    return v.astype(np.float32), n.astype(np.float32), t.astype(np.uint32)


def joined(parts):
    at_, v, n, t = 0, [], [], []
    for a, b, c in parts: v.append(a); n.append(b); t.append(c + at_); at_ += len(a)
    return np.vstack(v), np.vstack(n), np.vstack(t)


@njit(cache=True, parallel=True)
def tube(ds, dn, yy, s, y, thick, deep):
    """Distance to a bent beam, wider than thick."""
    out = np.empty(ds.shape[0], np.float32)
    for n in prange(ds.shape[0]):
        best = 1e9
        for k in range(s.shape[0]): best = min(best, (math.sqrt(((ds[n] - s[k]) ** 2 + (yy[n] - y[k]) ** 2) / thick[k] ** 2 + (dn[n] / deep[k]) ** 2) - 1) * min(thick[k], deep[k]))
        out[n] = best
    return out


def arch(h, log):
    cx, cz = ARCH; a = math.radians(24); e = np.array([math.cos(a), math.sin(a)]); y0 = float(at(gaussian_filter(h, 6), cx, cz))
    u = np.linspace(0, 1, 90); s = -11.2 * np.cos(u * math.pi) + 1.4 * np.sin(u * math.pi) ; y = 11.6 * np.sin(u * math.pi) ** .72 - .9 + 1.0 * (u - .5) * np.sin(u * math.pi)
    thick = 1.25 + 2.3 * np.abs(2 * u - 1) ** 1.7 + .35 * np.sin(u * 9); deep = 1.75 + 1.5 * np.abs(2 * u - 1) ** 1.5

    def field(x, y_, z):
        ds = (x - cx) * e[0] + (z - cz) * e[1]; dn = -(x - cx) * e[1] + (z - cz) * e[0] + .7 * np.sin(ds * .16); yy = y_ - y0; best = tube(ds.ravel(), dn.ravel(), yy.ravel(), s, y, thick, deep).reshape(x.shape)
        # What is left of the wall it was once part of.
        for s0, tall, long, w in ((-17.5, 9.4, 9.2, 2.7), (15.8, 5.5, 7.6, 2.5), (22, 3.1, 5.8, 2.0)):
            r = np.sqrt(((ds - s0) / long) ** 2 + (np.maximum(yy, 0) / tall) ** 2 + (dn / w) ** 2); g_ = np.sqrt((ds - s0) ** 2 / long ** 4 + np.maximum(yy, 0) ** 2 / tall ** 4 + dn ** 2 / w ** 4); best = both(best, np.where(r < .3, -w * .7, r * (r - 1) / np.maximum(g_, 1e-4)), 1.3)
        return worn(best, x, y_, z)
    ext = np.abs(e[::-1]) * 5 + np.abs(e) * 28
    return mesh(field, (cx - ext[0], y0 - 3, cz - ext[1]), (cx + ext[0], y0 + 14, cz + ext[1]), .13, 'arch')


def needle(h, log):
    cx, cz = NEEDLE; y0 = float(at(gaussian_filter(h, 4), cx, cz))
    ys = [-3, 0, 2.5, 6, 9.5, 11.6, 12.4, 13.2, 15.4, 17.0, 17.9]; rs = [5.6, 4.6, 3.2, 2.45, 1.75, 1.25, 1.35, 3.1, 3.3, 2.3, .4]

    def field(x, y, z):
        yy = y - y0; r = np.interp(yy, ys, rs); top = smooth(12, 13.4, yy)
        dx = x - cx - .5 * np.sin(yy * .25) - .75 * top; dz = z - cz - .4 * np.sin(yy * .21 + 2) + .3 * top
        a = np.arctan2(dz, dx); r = r * (1 + .16 * np.sin(2 * a + 1 + yy * .1) + .07 * np.sin(3 * a + yy * .3) + .10 * top * np.cos(2 * a))
        return worn((np.hypot(dx, dz) - r) * .8, x, y, z, .85)
    return mesh(field, (cx - 7, y0 - 3, cz - 7), (cx + 7, y0 + 19, cz + 7), .13, 'needle')


def standing(h, log):
    rng = np.random.default_rng(77); parts, spots = [], []
    strike = math.atan2(DIP[0], -DIP[1])
    for n in range(6000):
        r = 24 * math.sqrt(rng.random()); b = rng.random() * 6.283; x, z = STONES[0] + r * math.cos(b), STONES[1] + r * math.sin(b) * .8; tall = 3.6 + 9.8 * math.exp(-(r / 13) ** 2) * rng.uniform(.5, 1.1) + rng.uniform(0, 1.8)
        w = (.27 + tall * .058) * rng.uniform(.85, 1.15); l = w * rng.uniform(1.1, 1.75)
        if any(math.hypot(x - p[0], z - p[1]) < 3.0 + l + p[2] for p in spots) or len(spots) >= 21: continue
        spots.append((x, z, l, tall, w, strike + rng.normal(0, .16), rng.normal(0, .035), rng.normal(0, .035)))
    for x0, z0, l, tall, w, yaw, tx, tz in spots:
        y0 = float(at(gaussian_filter(h, 2), x0, z0)); c, s = math.cos(yaw), math.sin(yaw); k = rng.uniform(.12, .36); cap = rng.choice([0, .22, .34], p=[.5, .3, .2]); bump = rng.uniform(0, 6)

        def field(x, y, z):
            yy = y - y0; dx, dz = x - x0 - tx * yy, z - z0 - tz * yy; a, b = dx * c + dz * s, -dx * s + dz * c; f = np.clip(yy / tall, 0, 1)
            a = a - .25 * w * np.sin(yy * .5 + bump); hl = l * (1 - k * f ** 1.6) * (1 + .12 * np.sin(yy * .9 + bump)); hw = w * (1 - .30 * f ** 1.4) * (1 + .10 * np.sin(yy * 1.3 + bump * 2))
            top = 1 + cap * smooth(.80, .86, f) - .20 * smooth(.62, .74, f) * (1 - smooth(.76, .82, f)) * (cap > 0); hl, hw = hl * top, hw * top      # some still carry the hard layer that kept them
            foot = .26 * np.exp(-np.maximum(yy, 0) / .55); da, db, dy = np.abs(a) - hl - foot + .3, np.abs(b) - hw - foot + .3, yy - tall + .3 + .35 * a / l
            out = np.sqrt(np.maximum(da, 0) ** 2 + np.maximum(db, 0) ** 2 + np.maximum(dy, 0) ** 2) + np.minimum(np.maximum.reduce([da, db, dy]), 0) - .3
            return worn(out, x, y, z, min(.28 + .022 * tall, w * .55))
        r = l * 1.25 + 1.4; parts.append(mesh(field, (x0 - r, y0 - 1.6, z0 - r), (x0 + r, y0 + tall + .9, z0 + r), .10, 'stone'))
    log('standing stones', len(spots), 'tallest', round(max(s[3] for s in spots), 1))
    return joined(parts)


@njit(cache=True, parallel=True)
def chain(x, y, z, p, best):
    """Distance to a chain of balls that grow and shrink: rows x, y, z, radius."""
    mx, my, mz = p[:, 0].mean(), p[:, 1].mean(), p[:, 2].mean(); far = 0.
    for k in range(p.shape[0]): far = max(far, math.sqrt((p[k, 0] - mx) ** 2 + (p[k, 1] - my) ** 2 + (p[k, 2] - mz) ** 2) + p[k, 3])
    for n in prange(x.shape[0]):
        d = best[n]
        if math.sqrt((x[n] - mx) ** 2 + (y[n] - my) ** 2 + (z[n] - mz) ** 2) - far > d: continue
        for k in range(p.shape[0] - 1):
            ax, ay, az, ar = p[k]; bx, by, bz = p[k + 1, 0] - ax, p[k + 1, 1] - ay, p[k + 1, 2] - az; l = bx * bx + by * by + bz * bz
            px, py, pz = x[n] - ax, y[n] - ay, z[n] - az; f = min(max((px * bx + py * by + pz * bz) / l, 0.), 1.)
            e = math.sqrt((px - bx * f) ** 2 + (py - by * f) ** 2 + (pz - bz * f) ** 2) - (ar + (p[k + 1, 3] - ar) * f)
            if e < d: d = e
        best[n] = d
    return best


def bones(h, log):
    """What is left of something 34 m long that lay down on its back: a cage of ribs, a row of vertebrae, a skull half in the sand."""
    rng = np.random.default_rng(5); cx, cz = BONES; a = math.radians(-32); e, n = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)]); soft = gaussian_filter(h, 3)
    spine = lambda s: (s, 1.5 * math.sin(s * .13 + .6))                                               # along, sideways
    chains = []
    def put(points): chains.append(np.array(points, float))
    ribs_ = 12
    for i in range(ribs_):
        s = -7.5 + i * 1.42; big = math.sqrt(max(0, 1 - ((i - 5.2) / 7.6) ** 2)); H = 6.9 * big; W = 3.3 * big; along, off = spine(s)
        for side in (-1, 1):
            end = rng.choice([1, .97, .9, .62, .38], p=[.42, .2, .16, .13, .09]); lean_, twist = rng.normal(0, .25), rng.normal(0, .12); pts = []
            for t in np.linspace(0, end, 15):
                w = W * math.sin(min(t * 2.45, 2.62)) * 1.02; y = H * (t ** .88) - .15
                pts.append((along - 1.5 * t * t * big + lean_ * t, y, off + side * (w * (1 + twist * t) + .25), (.27 - .15 * t ** 1.5) * (.75 + .3 * big) * (1 if t < end or end < .9 else .8)))
            put(pts)
    for i in range(30):                                                                               # vertebrae, sunk by turns
        s = -20.5 + i * 1.13; along, off = spine(s); r = .58 * min(1, .30 + (i / 10) ** 1.1) * (1 if i < 24 else .84); y = .05 + .22 * math.sin(i * .9) - (.35 if i < 5 else 0) + rng.normal(0, .06); d = rng.normal(0, .10)
        put([(along - .36, y, off - d, r * .98), (along - .12, y, off, r * .80), (along + .12, y, off, r * .80), (along + .36, y, off + d, r * .98)])
        for side in (-1, 1): put([(along, y + .1, off, r * .5), (along - .15, y + .22 + rng.normal(0, .05), off + side * r * 2.5, r * .20)])
        put([(along - .05, y, off, r * .45), (along - .45, y + r * 1.9, off + d, r * .20)])
    for _ in range(5):                                                                                # ribs that have fallen
        s, off, b = rng.uniform(-9, 9), rng.choice([-1, 1]) * rng.uniform(4.6, 7.5), rng.uniform(0, 6.28); L = rng.uniform(2.5, 4.6)
        put([(s + math.cos(b) * L * (t - .5) - math.sin(b) * 1.1 * math.sin(t * 3.14), .04 + .10 * math.sin(t * 3.1), off + math.sin(b) * L * (t - .5) + math.cos(b) * 1.1 * math.sin(t * 3.14), .19 - .09 * t) for t in np.linspace(0, 1, 9)])
    # The skull lies on its lower jaw, 7 m long: along from the back of the head, up, to the side.
    s0, o0 = spine(14.6); big_ = 1.14
    def skull(points): return np.array([(p[0] * big_, p[1] * big_, p[2] * big_, p[3] * big_) for p in points], float)
    half_ = lambda a: float(np.interp(a, [2.2, 3.4, 4.8, 5.9, 6.25], [.80, .60, .47, .33, .12]))        # how wide the row of teeth is
    crown = [skull([(-.05, 1.62, 0, .50), (.55, 1.62, 0, .74), (1.35, 1.52, 0, .74), (2.1, 1.36, 0, .60), (3.2, 1.10, 0, .44), (4.5, .92, 0, .33), (5.6, .80, 0, .26), (6.1, .70, 0, .20)])]
    for sd in (-1, 1):
        crown += [skull([(2.0, .95, sd * .74, .30), (3.2, .82, sd * .58, .27), (4.6, .72, sd * .42, .24), (5.8, .66, sd * .26, .20), (6.15, .66, sd * .08, .19)]),       # upper jaw
                  skull([(-.15, 1.15, sd * 1.12, .22), (.6, .86, sd * 1.36, .15), (1.4, .80, sd * 1.27, .15), (2.1, .95, sd * .86, .22)]),                              # cheek
                  skull([(-.05, 1.75, sd * .55, .20), (-.22, 1.45, sd * 1.0, .20), (-.12, 1.1, sd * 1.12, .22)]),                                                     # back corner
                  skull([(1.0, 1.98, sd * .62, .15), (1.55, 2.00, sd * .78, .20), (2.1, 1.74, sd * .72, .17), (2.5, 1.44, sd * .55, .12)]),                             # brow
                  skull([(1.12, 1.75, sd * .80, .13), (1.05, 1.25, sd * 1.16, .11), (1.1, .84, sd * 1.32, .12)])]                                                      # behind the eye
        for k in range(15): a = 2.35 + k * .262; long_ = (.34 if k % 3 else .24) * (1.15 - .02 * k) * (0 if k in (4, 11) else 1); w = half_(a); crown += [skull([(a, .62, sd * w, .085), (a + .05, .62 - long_ * .6, sd * (w + .03), .062), (a - .02, .62 - long_, sd * w, .02)])] if long_ else []
    lower = []
    for sd in (-1, 1):
        lower += [skull([(.05, .80, sd * 1.10, .20), (.9, .26, sd * 1.12, .32), (2.4, .08, sd * .88, .27), (4.2, .02, sd * .56, .22), (5.7, .05, sd * .20, .19)])]
        for k in range(12): a = 2.75 + k * .25; w = float(np.interp(a, [2.4, 4.2, 5.7], [.88, .56, .20])); lower += [skull([(a, .18, sd * w, .075), (a + .06, .36, sd * w, .05), (a + .03, .48, sd * (w - .02), .02)])]
    holes = [((1.62, 1.40, sd * 1.02), (.44, .36, .62)) for sd in (-1, 1)] + [((.52, 1.32, sd * 1.14), (.40, .34, .50)) for sd in (-1, 1)] + [((3.05, 1.04, sd * .66), (.52, .20, .34)) for sd in (-1, 1)] + [((5.35, .86, sd * .24), (.30, .12, .20)) for sd in (-1, 1)]

    def field(x, y, z):
        g = map_coordinates(soft, [(z[:, 0].ravel() + 256) * 2, (x[:, 0].ravel() + 256) * 2], order=1).reshape(x.shape[0], 1, x.shape[2]).astype(np.float32); yy = y - g
        s = (x - cx) * e[0] + (z - cz) * e[1]; o = (x - cx) * n[0] + (z - cz) * n[1]; S, Y, O = (v.astype(np.float64).ravel() for v in (s, yy, o)); best = np.full(S.shape[0], 1.)
        for c in chains: best = chain(S, Y, O, c, best)
        best = best.reshape(x.shape)
        # The skull, a little turned over, its bones grown into each other.
        a_, b_, c_ = s - s0, yy + .10, o - o0; lie = math.radians(9); b_, c_ = b_ * math.cos(lie) - c_ * math.sin(lie), c_ * math.cos(lie) + b_ * math.sin(lie)
        spot_ = (a_ > -1.2) & (a_ < 8.2) & (np.abs(c_) < 2.6) & (b_ < 3.2); A, B, C = (np.ascontiguousarray(v[spot_], np.float64) for v in np.broadcast_arrays(a_, b_, c_)); whole = np.full(A.shape[0], 2.)
        for c in crown: whole = both(whole, chain(A, B, C, c, np.full(A.shape[0], 2.)), .16 if c[0, 3] > .12 else .03)
        for (p0, p1, p2), (r0, r1, r2) in holes:
            e_ = np.sqrt(((A / big_ - p0) / r0) ** 2 + ((B / big_ - p1) / r1) ** 2 + ((C / big_ - p2) / r2) ** 2); whole = -both(-whole, (e_ - 1) * min(r0, r1, r2) * big_, .10)
        for c in lower: whole = chain(A, B, C, c, whole)
        head = np.full(best.shape, 2.); head[spot_] = whole; best = np.minimum(best, head)
        grain = noise3(s, yy * 2.2, o * 2.2, .55, 3, .55, 641).reshape(x.shape); pits = np.clip(noise3(x, y, z, .28, 2, .5, 642).reshape(x.shape) - .28, 0, 1)
        return best + .030 * grain + .12 * pits
    r = 24; ext = np.abs(e) * 22.6 + np.abs(n) * 9
    return mesh(field, (cx - ext[0], float(at(soft, cx, cz)) - 1.8, cz - ext[1]), (cx + ext[0], float(at(soft, cx, cz)) + 8.2, cz + ext[1]), .07, 'bones', .002)


# ---------- where they are in the way ----------
def circles(v, t, h, up=3.0, cell=.25):
    """Circles that hold what stands between knee height and `up` metres above the ground: people and vehicles stop at them."""
    x0, z0 = v[:, 0].min() - 1, v[:, 2].min() - 1; w, d = int((v[:, 0].max() - x0 + 2) / cell), int((v[:, 2].max() - z0 + 2) / cell); full = np.zeros((d, w), bool)
    c = v[t].mean(1); high = c[:, 1] - at(h, c[:, 0], c[:, 2]); c = c[(high > .3) & (high < up)]
    full[((c[:, 2] - z0) / cell).astype(int), ((c[:, 0] - x0) / cell).astype(int)] = True
    from scipy.ndimage import binary_closing, binary_fill_holes
    full = binary_fill_holes(binary_closing(np.pad(full, 3), iterations=2))[3:-3, 3:-3]; left, out = full.copy(), []; far = distance_transform_edt(full) * cell; zz, xx = np.mgrid[0:d, 0:w]
    while left.sum() * cell * cell > .02 and len(out) < 260:
        k = np.argmax(np.where(left, far, 0)); j, i = np.unravel_index(k, far.shape); r = max(float(far[j, i]), cell * .75)
        out.append((round(float(x0 + (i + .5) * cell), 2), round(float(z0 + (j + .5) * cell), 2), round(r + .08, 2))); left &= np.hypot(xx - i, zz - j) * cell > r + .17
    return out


def build(h, log):
    out = {}
    for name, f in (('rock arch', arch), ('balanced rock', needle), ('standing stones', standing), ('bones', bones)):
        v, n, t = f(h, log); out[name] = (v, n, t); log(name, 'triangles', len(t), 'height', round(float(v[:, 1].max() - at(h, float(v[:, 0].mean()), float(v[:, 2].mean()))), 1))
    return out


# ---------- their shadows ----------
@njit(cache=True)
def _roof(tri, x0, z0, cell, w, d):
    """Highest point of the shape over every spot of a plane it has been slid onto along the light."""
    top = np.full((d, w), -1e9, np.float32)
    for k in range(tri.shape[0]):
        ax, ay, az, bx, by, bz, cx, cy, cz = tri[k]
        i0 = max(int(math.floor((min(ax, bx, cx) - x0) / cell)), 0); i1 = min(int(math.ceil((max(ax, bx, cx) - x0) / cell)), w - 1)
        j0 = max(int(math.floor((min(az, bz, cz) - z0) / cell)), 0); j1 = min(int(math.ceil((max(az, bz, cz) - z0) / cell)), d - 1)
        e = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
        if abs(e) < 1e-12: continue
        slack = 1e-6 + .35 * cell * (abs(bx - ax) + abs(bz - az) + abs(cx - ax) + abs(cz - az)) / abs(e) * 1.
        slack = min(slack, .6)
        for j in range(j0, j1 + 1):
            pz = j * cell + z0 - az
            for i in range(i0, i1 + 1):
                px = i * cell + x0 - ax; u = (px * (cz - az) - (cx - ax) * pz) / e; v = ((bx - ax) * pz - px * (bz - az)) / e
                if u >= -slack and v >= -slack and u + v <= 1 + slack:
                    y = ay + min(max(u, 0.), 1.) * (by - ay) + min(max(v, 0.), 1.) * (cy - ay)
                    if y > top[j, i]: top[j, i] = y
    return top


class Roof:
    def __init__(self, v, t, kx, kz, cell):
        s = v.astype(np.float64).copy(); s[:, 0] -= kx * s[:, 1]; s[:, 2] -= kz * s[:, 1]
        self.k, self.cell = (kx, kz), cell; self.x0, self.z0 = s[:, 0].min() - cell * 2, s[:, 2].min() - cell * 2
        self.top = _roof(s[t].reshape(-1, 9), self.x0, self.z0, cell, int((s[:, 0].max() - self.x0) / cell) + 3, int((s[:, 2].max() - self.z0) / cell) + 3)


@njit(cache=True, parallel=True)
def _covered(top, x0, z0, cell, kx, kz, x, y, z, slack, out, w):
    for n in prange(x.shape[0]):
        i = int((x[n] - kx * y[n] - x0) / cell + .5); j = int((z[n] - kz * y[n] - z0) / cell + .5)
        if 0 <= i < top.shape[1] and 0 <= j < top.shape[0] and top[j, i] > y[n] + slack: out[n] += w


SKY = []                                             # 32 directions, as many to each part of the sky as it gives light to flat ground
for i_ in range(4):
    for k_ in range(8): r_ = math.sqrt((i_ + .5) / 4); b_ = (k_ + .5 * (i_ % 2)) * math.pi / 4; SKY.append((r_ * math.cos(b_), math.sqrt(1 - r_ * r_), r_ * math.sin(b_)))


def discs(S):
    """Five points of the sun's disc."""
    a = np.cross(S, [0, 1, 0]); a /= np.linalg.norm(a); b = np.cross(S, a)
    return [S / np.linalg.norm(S)] + [(S + .0038 * (math.cos(k * 1.571) * a + math.sin(k * 1.571) * b)) for k in range(4)]


def shadows(objects, points, sun=None):
    """Share of the sun (or of the sky) the shapes take from points x, y, z of the ground."""
    x, y, z = (np.ascontiguousarray(p, np.float64).ravel() for p in points); out = np.zeros(x.shape[0], np.float32)
    dirs = discs(sun) if sun is not None else SKY
    for v, n, t in objects.values():
        for d in dirs:
            r = Roof(v, t, d[0] / d[1], d[2] / d[1], .10 if sun is not None else .2); _covered(r.top, r.x0, r.z0, r.cell, *r.k, x, y, z, .12, out, 1 / len(dirs))
    return np.minimum(out, 1).reshape(points[0].shape)


def lit(v, n, t, suns, far):
    """Light at every point of a shape: the three hours' sun and the open sky, 0..1. far(points, sun): what the land leaves of the sun."""
    p = v + n * .16; x, y, z = (p[:, k].astype(np.float64).copy() for k in range(3)); out = np.zeros((len(v), 4), np.float32)
    for h, S in enumerate(suns):
        c = np.zeros(len(v), np.float32)
        for d in discs(S): r = Roof(v, t, d[0] / d[1], d[2] / d[1], .08); _covered(r.top, r.x0, r.z0, r.cell, *r.k, x, y, z, .10, c, .2)
        out[:, h] = (1 - c) * far(x, y, z, S)
    got, all_ = np.zeros(len(v), np.float32), np.zeros(len(v), np.float32)
    for d in SKY:
        c = np.zeros(len(v), np.float32); r = Roof(v, t, d[0] / d[1], d[2] / d[1], .12); _covered(r.top, r.x0, r.z0, r.cell, *r.k, x, y, z, .12, c, 1.)
        w = np.clip(n @ np.array(d, np.float32), 0, 1); got += w * (1 - c); all_ += w
    out[:, 3] = (got + .5) / (all_ + 1.2 * .5 + .4 * np.exp(-all_)); out[:, 3] = np.clip(out[:, 3], 0, 1)
    return out


def store(folder, objects, lights):
    """For places.mjs, which makes the levels of detail."""
    import json
    folder.mkdir(exist_ok=True); info, blob = [], b''
    for name, (v, n, t) in objects.items():
        c = v.min(0) / 2 + v.max(0) / 2; parts = {'position': (v - c).astype('<f4'), 'normal': n.astype('<f4'), 'light': np.round(np.clip(lights[name], 0, 1) * 255).astype(np.uint8), 'index': t.astype('<u4')}; one = {'name': name, 'centre': [round(float(a), 4) for a in c], 'vertices': len(v), 'indices': int(t.size)}
        for k, a in parts.items(): one[k] = len(blob); blob += a.tobytes()
        info.append(one)
    (folder / 'places_raw.bin').write_bytes(blob); (folder / 'places_raw.json').write_text(json.dumps(info))
