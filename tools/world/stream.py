"""The river: it comes through a gap in the western cliff, lies still before the pod, runs under the rock arch and falls into the
gully where the land ends. Its line, how high its water stands and how wide it is are set by hand here; `carve` puts it into a grid.

bake.py carves it into the land and writes `river` and `pools` into top.json, far.py carves it once more after everything that is laid
around the middle, and src/world/river.ts draws the water from the same numbers.
"""
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
import land
from land import fbm, smooth

COURSE = np.array([
    (-262, 30, .95, 4.6, .5), (-238, 49, .85, 4.8, .5), (-226, 57, .72, 5.0, .45), (-204, 69, .45, 5.4, .5), (-178, 85, .12, 6.2, .55), (-152, 88, -.08, 7.2, .6),
    (-130, 78, -.18, 7.6, .3), (-110, 62, -.55, 6.6, .5), (-90, 53, -1.02, 7.8, .3), (-70, 49, -1.16, 6.8, .6), (-50, 41, -1.32, 8.2, .7), (-33, 32, -1.40, 9.6, .35),
    (-18, 21, -1.42, 10.6, .8), (-9, 7, -1.43, 11.8, 1.0), (-12, -9, -1.45, 10.4, .8), (-20, -24, -1.50, 8.6, .55), (-19, -40, -1.62, 8.4, .3), (-6, -54, -1.80, 6.8, .5),
    (4, -68, -2.02, 7.6, .65), (-2, -85, -2.12, 7.2, .6), (-13, -100, -2.22, 7.2, .5), (-8, -116, -2.42, 8.6, .3), (8, -127, -2.78, 6.6, .4), (21, -136, -3.02, 6.0, .6),
    (30, -148, -3.10, 5.4, .7), (38, -163, -3.28, 8.2, .8), (30, -184, -3.72, 7.0, .4), (14, -204, -4.72, 6.6, .35), (4, -222, -5.62, 9.5, .6), (0, -238, -5.70, 11, .6)], float)
FORDS = [(-130, 78), (-90, 53), (-27, 28), (-19, -38), (-9, -114)]
REACH = 13.
LAKE, WADE = -5.69, 1.25     # how high the lake stands, and how deep it gets at most: everybody can wade through it


def line(step=.5):
    """Points along the river: x, z, water, half width, depth, how much it is a ford, and how sharply it turns (right +, like `side` in `near`)."""
    p = land.curve(COURSE[:, :2], step); knots = [int(np.argmin(np.hypot(p[:, 0] - x, p[:, 1] - z))) for x, z in COURSE[:, :2]]
    of = lambda c: gaussian_filter1d(np.interp(np.arange(len(p)), knots, COURSE[:, c]), 5 / step, mode='nearest')
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; t = np.gradient(gaussian_filter1d(p, 6 / step, axis=0, mode='nearest'), axis=0); t /= np.hypot(*t.T)[:, None]
    turn = gaussian_filter1d(t[:, 0] * np.gradient(t[:, 1]) - t[:, 1] * np.gradient(t[:, 0]), 5 / step, mode='nearest') / step
    ford = np.zeros(len(p))
    for x, z in FORDS: k = np.argmin(np.hypot(p[:, 0] - x, p[:, 1] - z)); ford = np.maximum(ford, np.exp(-((s - s[k]) / 8.5) ** 4))
    fall = np.clip((-201 - p[:, 1]) / 8, 0, 1) ** 1.3; water = np.minimum.accumulate(of(2)) * (1 - fall) + LAKE * fall; deep = of(4) * (1 - ford) + .17 * ford
    return {'p': p, 's': s, 't': t, 'water': water, 'half': of(3), 'deep': deep, 'ford': ford, 'turn': turn}


L = line()


def near(X, Z):
    d, i = land.distance(X, Z, L['p']); side = (X - L['p'][i, 0]) * -L['t'][i, 1] + (Z - L['p'][i, 1]) * L['t'][i, 0]
    return d, i, side


def carve(X, Z, h, fine=False):
    """The land with its river. Also 1 in the bed and on the beaches, 0 away from them."""
    m = np.abs(X) < 400; d, i, side = near(X, Z); water, ford, turn = L['water'][i], L['ford'][i], L['turn'][i]
    half = L['half'][i] * (1 + .13 * fbm(X, Z, 17, 3, .5, 701)) + .45 * fbm(X, Z, 4.2, 3, .55, 702)
    cut = np.clip(-np.sign(side) * turn * 30, -1, 1) * (1 - ford)
    u = d / half
    deep = L['deep'][i] * (1 + .45 * np.clip(cut, -1, 1) * np.clip(u, 0, 1))
    bed = water - deep * (1 - np.clip(u, 0, 1) ** 2.6) + (.05 + .20 * L['deep'][i] * (1 - ford)) * fbm(X, Z, 7, 4, .55, 703) * (1 - np.clip(u, 0, 1) ** 4)
    if fine: bed = bed + .022 * fbm(X, Z, .9, 3, .55, 704) * (1 - np.clip(u - .9, 0, 1) * 5).clip(0, 1)
    soft = gaussian_filter(h, 3)
    rise = np.maximum(soft - water, .3)
    wide = np.maximum(3.4 - 1.5 * np.clip(cut, 0, 1) + 5.5 * np.clip(-cut, 0, 1) + 4.2 * ford, rise * (1.15 + .9 * (1 - np.clip(cut, 0, 1)) + 1.6 * ford)) * (1 + .22 * fbm(X, Z, 6, 3, .5, 705))
    v = np.clip((d - half) / wide, 0, 1)
    steep = v ** .72; easy = v * v * (3 - 2 * v) * .55 + v ** 1.5 * .45
    k = np.clip(cut * 1.4, 0, 1); e = easy * (1 - k) + steep * k
    out = d - half; dam = water + np.minimum(.05 * (1 - np.exp(-np.maximum(out, 0) / .7)) + .05 * np.maximum(out, 0), .5) - .30 * np.maximum(out - REACH, 0)
    end = smooth(-206, -214, Z)
    up = np.maximum(h, dam * (1 - end) + h * end)
    bank = water * (1 - e) + up * e
    r = np.where(u < 1, bed, np.maximum(bank, np.where(end > .5, -99, np.minimum(dam, up))))
    r = np.where(end > 0, np.minimum(r, h + .25 * (1 - end) + .6 * (u < 1)), r)
    keep = (d < half + wide + REACH + 6) & m
    r = np.where(keep, r, h); below = np.maximum(LAKE - r, 0) * smooth(-200, -204, Z) * (np.abs(X) < 90)
    r = r + below - WADE * (1 - np.exp(-below / WADE)) * (1 + .16 * fbm(X, Z, 8, 3, .5, 706))
    return r, (1 - smooth(half + .6, half + wide * .8 + 1.5, d))


POOLS = [(-20, 37.5, 2.6), (-9.5, 24.5, 1.5), (-34.5, 18, 2.3), (-31, 11, 1.4), (3.5, -1.5, 2.2), (6.5, 6, 1.3), (-25.5, -8, 1.7), (-29.5, -26, 2.4), (-9, -30, 1.8), (-7.5, -39, 2.3), (-28, -45, 1.5), (4.5, -45, 2.0), (12, 12.5, 1.6), (-41.5, 26, 2.0),
         (-47, 53, 2.1), (-15, 41, 1.1), (-37.5, 45, 1.3), (13.5, -58, 1.9), (0.5, -14, 1.2), (17, 21, 1.5),
         (-88, 66, 3.6), (-100, 47, 3.0), (-126, 92, 3.4), (-145, 74, 3.8), (8, -103, 3.0), (-22, -118, 4.0), (4, -139, 3.2), (48, -150, 3.6), (18, -168, 3.4), (-178, 70, 3.2), (43, -174, 3.0), (-10, -74, 2.8)]


def pools(X, Z, h, found=None):
    """Shallow basins with a closed rim. `found` keeps the height of each one's water from the first grid it was cut into."""
    first = found is None; found = [] if first else found; cell = X[0, 1] - X[0, 0]; h = h.copy(); soft = gaussian_filter(h, .4 / cell)
    for n, (x, z, r) in enumerate(POOLS):
        w = (np.abs(X - x) < r * 2.6) & (np.abs(Z - z) < r * 2.6)
        if not w.any():
            if first: found.append(None)
            continue
        j, i = np.nonzero(w); box = np.s_[j.min():j.max() + 1, i.min():i.max() + 1]; a, b = X[box] - x, Z[box] - z; turn = n * 2.4; c, s = np.cos(turn), np.sin(turn)
        u = np.hypot((a * c + b * s) / 1.25, (-a * s + b * c) * 1.2) / (r * (1 + .30 * fbm(X[box], Z[box], r * 1.5, 3, .55, 720 + n)))
        if first:
            ring = soft[box][(u > .85) & (u < 1.15)]; found.append(float(np.percentile(ring, 22)) - .03 if len(ring) else None)
        level = found[n]
        if level is None: continue
        g = h[box]; deep = min(.07 + .035 * r, .2)
        inner = level - deep * (1 - np.clip(u, 0, 1) ** 1.8); f = smooth(1, 1.7, u)
        rim = np.maximum(g, level + .025 * np.clip((u - 1) * 4, 0, 1)) * (1 - f) + g * f
        flat = level + (rim - level) * smooth(1, 1.45, u)
        h[box] = np.where(u < 1, inner, np.minimum(np.maximum(flat, level + .012 * np.clip((u - 1) * 12, 0, 1)), rim) if True else rim)
    return h, found


def told(found):
    """What the page needs: every two metres x, z, height, half width, ford; every pool x, z, height, reach."""
    k = np.arange(0, len(L['p']), 4); r = lambda v: [round(float(a), 3) for a in v]
    return [r((*L['p'][n], L['water'][n], L['half'][n], L['ford'][n], L['turn'][n] * 100)) for n in k], [r((x, z, y, q)) for (x, z, q), y in zip(POOLS, found) if y is not None]
