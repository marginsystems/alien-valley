"""The land around the middle, out to 256 m: finer relief, stones, light. Runs after bake.py, on a Mergestorm machine:

  mergestorm run --size full --no-setup --fetch 'public/world/**' --fetch 'tools/world/baked.json' --fetch 'shots/**' -- ". tools/world/setup.sh; $PY tools/world/far.py"

Start nothing else in this worktree meanwhile: a second run sends the old files over the new ones. It starts from tools/world/first (what bake.py made: copy top.*, placed.bin, cover.webp and day?_stones.bin there after a new bake) and
leaves the middle 120 m as they are. How the relief works: the half metre grid B is the shape of the land. What is finer than
it is taken from the middle, where every 6 cm were worked out: R = A - smooth A. The land outside is laid with pieces of R, 8 m
wide, blended over 2 m, each chosen so that its ribs of rock lie where B has them and its rim fits its neighbours. Only the number of
the piece is stored, so the page and `ground.height` put the same relief together from what they have loaded anyway.
"""
import hashlib, json, math, sys, time
from pathlib import Path
import numpy as np
from numba import njit, prange
from PIL import Image, ImageDraw
from io import BytesIO
from scipy.ndimage import gaussian_filter, uniform_filter
sys.path.insert(0, str(Path(__file__).parent))
import land, places, top
from land import DIP, smooth, fbm, ribs

here = Path(__file__).parent; first = here / 'first'; out = here / '../../public/world'
shots = here / '../../shots'; shots.mkdir(exist_ok=True)
t0 = time.time()
log = lambda *a: print(f'{time.time() - t0:6.1f}', *a, flush=True)
rng = np.random.default_rng(20270101)
quick = 'quick' in sys.argv                          # heights and stones only, no light

HALF = 224.0                                         # playable
N, CELL = 8192, 1 / 16                               # the finest lattice over the whole of B, x = i / 16 - 256
PIECE, PIECES = 128, 64                              # a piece in lattice points, pieces along a side
H, info, blob = top.read(first)
A, B, C, D = (H[k].astype(np.float64) for k in 'ABCD')
delta = top.stones(info, blob)
log('read', {k: (round(float(v.min()), 2), round(float(v.max()), 2)) for k, v in H.items()})
STEP = {'A': .0005, 'B': .002, 'C': .008, 'D': .03}
low = {'A': info['grids'][0]['min'], 'B': -40.0, 'C': -40.0, 'D': -60.0}
quant = lambda k, h: np.round((h - low[k]) / STEP[k]).astype(np.int64)
seen = lambda k, h: (quant(k, h) * STEP[k] + low[k]).astype(np.float32).astype(np.float64)   # what the page will read

t = (np.arange(1024) - 512) * .5
X, Z = np.meshgrid(t, t); M = np.maximum(np.abs(X), np.abs(Z))


# ---------- the shape at half a metre ----------
def outline(x, z):
    """How far out a point is, corners rounded, the line wandering."""
    bays = np.maximum(8 + 15 * fbm(x, z, 85, 3, .55, 401), .5)      # it comes in by up to 20 m and never lies further out than 221
    return (np.abs(x) ** 7 + np.abs(z) ** 7) ** (1 / 7) + bays + 1.2 * fbm(x, z, 11, 3, .5, 402)


def rocky_end(x, z):
    """0 where the land ends in a gully, 1 where it ends at a step of rock."""
    return smooth(-.12, .12, fbm(x, z, 120, 2, .5, 403) + .55 * smooth(90, 190, np.abs(land.across(x, z)[1])) - .22)


def end(x, z, h):
    """The land ends in what nobody drives over: deep dry gullies where the valley runs on, broken steps of rock at its sides."""
    d = outline(x, z) - 221; kind = rocky_end(x, z)
    # Gully: a long way down that a vehicle also gets up again (at most 21 degrees), a flat sandy bed, and on its far side a bank as
    # steep as earth stands. Whoever drives out here turns round in it; nobody falls into it.
    side = 1.1 * fbm(x, z, 7, 3, .55, 404); down = np.clip((d + .5 * side + 20) / 15, 0, 1)
    bed = (.5 * down + .5 * smooth(0, 1, down)) * (1 - smooth(5.0, 8.6, d + side))
    gully = -(3.7 + .7 * fbm(x, z, 40, 2, .5, 405)) * bed - .7 * smooth(-16, -5, d) * (1 - smooth(-5, 0, d)) * np.clip(fbm(x, z, 9, 3, .55, 406), 0, 1)
    # Step: a wall of layers towards the valley, ledges in it, a long back outwards.
    tall = 4.6 + 2.2 * fbm(x, z, 38, 3, .5, 407)
    face = np.clip((d + 2.9 + side * 1.2) / 3.7, 0, 1); ledge = face * 2.6; i = np.floor(ledge); f = ledge - i
    face = np.clip((i + smooth(0, .8, f)) / 2.6, 0, 1)
    step = tall * face * (1 - smooth(4, 24, d)) + .5 * smooth(-9, -2, d) * (1 - face)
    keep = 1 - smooth(243, 252, np.maximum(np.abs(x), np.abs(z)))
    return h + gaussian_filter(((1 - kind) * gully + kind * step) * keep, .6)       # a point every half metre holds no sharper edge


tall_at_ = np.zeros((512, 512)); tall_at_[192:320, 192:320] = delta.reshape(128, 64, 128, 64).max((1, 3))


def shape():
    tt = X * DIP[0] + Z * DIP[1]; along = -X * DIP[1] + Z * DIP[0]
    wobble = 2.2 * fbm(X, Z, 24, 3, .5, 41) + .5 * fbm(X, Z, 4, 3, .5, 42)
    rocky = smooth(-.12, .42, fbm(X, Z, 46, 3, .5, 43)); gaps = smooth(-.25, .3, fbm(along, tt * 2.2, 15, 4, .6, 44))
    big = ribs(tt + wobble, 13, 51, .85, .8) * gaps * rocky
    # What the middle has and B had not: the lower ribs and the swell of a few metres.
    less = ribs(tt + wobble * .8 + 3, 3.4, 52, .22, .75) * smooth(-.2, .25, fbm(along, tt * 3, 5, 4, .6, 45))
    more = less * (.25 + .75 * rocky) * .30 + (.62 + .45 * rocky) * .085 * fbm(X, Z, 5.5, 3, .5, 111)
    h, calm, salt, few, scree, apex, rim = places.ground(X, Z, B); own = smooth(66, 76, M); h = B + (h - B) * own; calm = calm * own; salt = salt * own
    h = h + more * (1 - calm) * smooth(62, 67, M) * (1 - smooth(238, 250, M))
    h = end(X, Z, h)
    roads, roam = places.ways(np.where(M < 63, B, h), tall_at_); h, near_road = places.drivable(X, Z, h, roads + [np.vstack([roam, roam[:1]])])
    calm = np.maximum(calm, .9 * (1 - smooth(3, 7, near_road)) * own); big, rocky, less = big * (1 - calm), rocky * (1 - calm), less * (1 - calm)
    smoothA = gaussian_filter(A, .55 / .0625)[::8, ::8]
    inner = B.copy(); inner[384:640, 384:640] = smoothA
    e = smooth(60, 63.5, M)
    return inner * (1 - e) + h * e, big, rocky, less, {'salt': salt, 'few': few, 'scree': scree, 'apex': apex, 'rim': rim, 'calm': calm, 'roads': roads, 'roam': roam, 'near_road': near_road}


Bn, big, rocky, less, spot = shape()
log('places and roads', [round(float(np.hypot(*np.diff(p_, axis=0).T).sum())) for p_ in spot['roads']], 'roam', round(float(np.hypot(*np.diff(spot['roam'], axis=0).T).sum())))
Bn = seen('B', Bn)


@njit(cache=True, inline='always')
def cubic(f):
    return (f * (-.5 + f * (1 - .5 * f)), 1 + f * f * (1.5 * f - 2.5), f * (.5 + f * (2 - 1.5 * f)), f * f * (.5 * f - .5))


@njit(cache=True, inline='always')
def shape_at(B, i, j):
    """The half metre grid at a point of the finest lattice, curved, as ground.js reads it."""
    a = i >> 3; b = j >> 3; u = cubic((i & 7) / 8); v = cubic((j & 7) / 8); s = 0.
    for q in range(4):
        r = min(max(b + q - 1, 0), 1023); k = 0.
        for p in range(4): k += B[r, min(max(a + p - 1, 0), 1023)] * u[p]
        s += k * v[q]
    return s


@njit(cache=True, parallel=True)
def finer(A, B):
    """R: what the middle has beyond its own half metre shape."""
    out_ = np.zeros((2048, 2048))
    for j in prange(2048):
        for i in range(2048): out_[j, i] = A[j, i] - shape_at(B, i + 3072, j + 3072)
    return out_


R = finer(A, Bn)
log('relief finer than the shape', 'spread', round(float(R[80:-80, 80:-80].std()), 4), 'most', round(float(np.abs(R[80:-80, 80:-80]).max()), 3))


# ---------- which piece lies where ----------
old = np.fromfile(first / 'placed.bin', np.dtype([('p', '<f4', 3), ('s', '<f4'), ('q', '<i2', 4), ('k', 'u1'), ('lo', 'u1'), ('hi', 'u1'), ('ao', 'u1'), ('r', '<f4')]))
om = np.maximum(np.abs(old['p'][:, 0]), np.abs(old['p'][:, 2])); near = om < 63.42


def choose():
    g = lambda h: h - gaussian_filter(h, 2.4)
    slope = lambda h: np.clip(np.hypot(*np.gradient(gaussian_filter(h, 1.2), .5)), 0, 1.2)
    real = B.copy(); real[M > 60] = Bn[M > 60]
    F = np.stack([g(real) * 1.0, (big * .6 + rocky * .4) * .22, slope(real) * .30, less * .12], -1).astype(np.float32)
    # Better left where they are: the washes of the middle, its smoothed walk, its largest rocks.
    bad = np.zeros((1024, 1024))
    for points, half, _ in land.WASHES: bad = np.maximum(bad, .05 * (1 - smooth(half * 1.2, half * 1.2 + 2, land.distance(X, Z, land.curve(points))[0])))
    bad = np.maximum(bad, .0035 * land.easy(X, Z))
    for o in old[near]:
        if o['r'] > 1.0: bad = np.maximum(bad, .010 * (np.hypot(X - o['p'][0], Z - o['p'][2]) < o['r'] + .6))
    bad = uniform_filter(bad, 20)
    # Corner of the window (a piece and a metre around it) in half metres from -256.
    lo, hi = 512 - 119, 512 + 119 - 20
    pieces = np.full((PIECES, PIECES, 2), 0, np.int32); done = np.zeros((PIECES, PIECES), bool)
    use = np.zeros((1024, 1024), np.float32); r8 = R[::2, ::2].astype(np.float32)      # 1/8 m
    order = sorted(((cj, ci) for cj in range(PIECES) for ci in range(PIECES) if max(abs(ci * 8 - 256), abs(ci * 8 - 248), abs(cj * 8 - 256), abs(cj * 8 - 248)) > 58), key=lambda c: c)
    for cj, ci in order:
        cost = guide(F, ci * 16 - 2, cj * 16 - 2, lo, hi, bad, use)
        for dj in range(-4, 1):                      # not the neighbour's own piece again
            for di in range(-4, 5):
                q, p = cj + dj, ci + di
                if 0 <= q and 0 <= p < PIECES and done[q, p]:
                    sx, sz = pieces[q, p, 0] // 4 - 2 - lo, pieces[q, p, 1] // 4 - 2 - lo      # corner in half metres
                    cost[max(sz - 9, 0):sz + 10, max(sx - 9, 0):sx + 10] += .03
        best = np.argpartition(cost.ravel(), 48)[:48]
        sx = lo + best % cost.shape[1]; sz = lo + best // cost.shape[1]
        x, z = seams(r8, pieces, done, ci, cj, sx.astype(np.int64), sz.astype(np.int64), cost.ravel()[best])
        pieces[cj, ci] = (x, z); done[cj, ci] = True       # corner of the piece in eighths of a metre from -256
        q, p = z // 4, x // 4
        use[max(q - 14, 0):q + 15, max(p - 14, 0):p + 15] += .0011
    return pieces, done


@njit(cache=True, parallel=True)
def guide(F, ti, tj, lo, hi, bad, use):
    n = hi - lo + 1; out_ = np.empty((n, n), np.float32); C_ = F.shape[2]
    for j in prange(n):
        for i in range(n):
            s = 0.
            for q in range(0, 20, 2):
                for p in range(0, 20, 2):
                    a = min(max(tj + q, 0), 1023); b = min(max(ti + p, 0), 1023)
                    for c in range(C_):
                        d = F[a, b, c] - F[lo + j + q, lo + i + p, c]; s += d * d
            out_[j, i] = s / 100 + bad[lo + j + 10, lo + i + 10] + use[lo + j + 2, lo + i + 2]
    return out_


@njit(cache=True, parallel=True)
def seams(r8, pieces, done, ci, cj, sx, sz, cost):
    """Among the best pieces, and shifted by eighths of a metre, the one whose rim runs on into what already lies there."""
    n = sx.shape[0]; best = np.full(n, 1e9); bx = np.zeros(n, np.int64); bz = np.zeros(n, np.int64)
    for k in prange(n):
        for dz in range(-2, 3):
            for dx in range(-2, 3):
                x = (sx[k] + 2) * 4 + dx; z = (sz[k] + 2) * 4 + dz          # corner of the piece in eighths from -256
                s = 0.; m = 0
                for side in range(4):
                    di = (-1, 0, -1, 1)[side]; dj = (0, -1, -1, -1)[side]
                    a = ci + di; b = cj + dj
                    if a < 0 or b < 0 or a >= 64 or not done[b, a]: continue
                    ox = pieces[b, a, 0] - a * 64; oz = pieces[b, a, 1] - b * 64
                    p0 = 56 if di > 0 else -8; p1 = 8 if di < 0 else 72; q1 = 8 if dj else 72
                    for q in range(-8, q1, 2):
                        for p in range(p0, p1, 2):
                            u = x + p - 1536; v = z + q - 1536; U = ci * 64 + p + ox - 1536; V = cj * 64 + q + oz - 1536
                            e = r8[v, u] - r8[V, U]; s += e * e; m += 1
                c = cost[k] + (3. * s / m if m else 0.)
                if c < best[k]: best[k] = c; bx[k] = x; bz[k] = z
    k = np.argmin(best)
    return bx[k], bz[k]


pieces, laid = choose()
# As the page wants it: what to add to a lattice point to find it in the middle's grid.
shift = np.zeros((PIECES, PIECES, 2), np.int64)
for j in range(PIECES):
    for i in range(PIECES): shift[j, i] = (pieces[j, i, 0] * 2 - i * PIECE - 3072, pieces[j, i, 1] * 2 - j * PIECE - 3072) if laid[j, i] else (-3072, -3072)
use = np.zeros((16, 16), int)
for j, i in zip(*np.nonzero(laid)): use[(pieces[j, i, 1] - 1536) // 64, (pieces[j, i, 0] - 1536) // 64] += 1
log('pieces', int(laid.sum()), 'how often each 8 m of the middle is used', use[1:15, 1:15].tolist())


@njit(cache=True, inline='always')
def ease(k):
    f = k / 32; return f * f * (3 - 2 * f)


@njit(cache=True)
def fine_at(R, shift, i, j):
    """The relief laid over the shape at a lattice point: one piece, near its rim two or four of them."""
    ci = i >> 7; cj = j >> 7; fi = i & 127; fj = j & 127; wx = 1.; wz = 1.; di = 0; dj = 0
    if fi < 16: di = -1; wx = ease(16 + fi)
    elif fi > 112: di = 1; wx = 1 - ease(fi - 112)
    if fj < 16: dj = -1; wz = ease(16 + fj)
    elif fj > 112: dj = 1; wz = 1 - ease(fj - 112)
    s = 0.
    for b in range(2 if dj else 1):
        for a in range(2 if di else 1):
            p = min(max(ci + a * di, 0), 63); q = min(max(cj + b * dj, 0), 63)
            w = (1 - wx if a else wx) * (1 - wz if b else wz)
            s += w * R[min(max(j + shift[q, p, 1], 0), 2047), min(max(i + shift[q, p, 0], 0), 2047)]
    return s


@njit(cache=True, inline='always')
def bilinear(h, cell, x, z):
    n = h.shape[0]
    fx = min(max(x / cell + n // 2, 0.0), n - 1.001); fz = min(max(z / cell + n // 2, 0.0), n - 1.001)
    i = int(fx); j = int(fz); u = fx - i; v = fz - j
    return (h[j, i] * (1 - u) + h[j, i + 1] * u) * (1 - v) + (h[j + 1, i] * (1 - u) + h[j + 1, i + 1] * u) * v


@njit(cache=True, parallel=True)
def whole(A, B, C, R, shift, inner):
    """Every lattice point of the 512 m. Inside `inner` metres the finest grid itself."""
    out_ = np.empty((8192, 8192), np.float32)
    for j in prange(8192):
        z = j / 16 - 256
        for i in range(8192):
            x = i / 16 - 256; m = max(abs(x), abs(z))
            if m < inner: out_[j, i] = A[j - 3072, i - 3072]; continue
            h = shape_at(B, i, j) if m < 250 else 0.
            if m < 248: h += fine_at(R, shift, i, j) * (1. if m < 240 else (248 - m) / 8)
            if m > 230:
                f = min((m - 230) / 20, 1.); h = h * (1 - f) + bilinear(C, 2., x, z) * f
            out_[j, i] = h
    return out_


# ---------- the seam: the rim of the finest grid hands over to the land outside, except right under the rocks that stay there ----------
reach = om + old['r'] / 1.25 * 1.05
kept = near & (reach < 62.2)
Cn = C.copy(); k = np.arange(-126, 127); Cn[np.ix_(512 + k, 512 + k)] = Bn[np.ix_(512 + k * 4, 512 + k * 4)]
Cn = seen('C', Cn)
Dn = D.copy(); Dn[np.ix_(512 + k, 512 + k)] = Cn[np.ix_(512 + k * 4, 512 + k * 4)]; Dn = seen('D', Dn)
log('shapes'); outside = whole(A, Bn, Cn, R, shift, 0.)
log('laid')
q = (np.arange(2048) - 1024) / 16; x, z = np.meshgrid(q, q); m = np.maximum(np.abs(x), np.abs(z))
s = smooth(60.2, 62.8, m)
for o in old[kept]:
    if max(abs(o['p'][0]), abs(o['p'][2])) + o['r'] > 60:
        r = o['r'] + .7; i, j = (int((o['p'][c] - r + 64) * 16) for c in (0, 2)); w = slice(max(j, 0), j + int(r * 32) + 3), slice(max(i, 0), i + int(r * 32) + 3)
        s[w] = np.minimum(s[w], np.maximum(smooth(.1, .6, np.hypot(x[w] - o['p'][0], z[w] - o['p'][2]) - o['r'] / 1.25), m[w] > 62.8))
log('rim')
An = A * (1 - s) + outside[3072:5120, 3072:5120] * s
An = np.where(m <= 60, A, seen('A', An))
assert (An[m <= 60] == A[m <= 60]).all()
R2 = finer(An, Bn); assert (R2[80:-80, 80:-80] == R[80:-80, 80:-80]).all()
G = whole(An, Bn, Cn, R, shift, 62.95)               # the ground, everywhere
log('ground')
e = np.abs(np.diff(G[:, 3088:5104], axis=0)).max(1); log('largest step from point to point: at the seam', e[5103].round(3), e[3087].round(3), 'close by', e[5040:5160].max().round(3))
# Rocks of the rim that go: their tops leave the map.
q = (np.arange(8192) - 4096) / 64
for keep in (False, True):
    for o in old[near & (kept == keep)]:
        if not keep or max(abs(o['p'][0]), abs(o['p'][2])) + o['r'] > 58:
            r = o['r'] / 1.25 * 1.05; a = np.searchsorted(q, [o['p'][0] - r, o['p'][0] + r]); b = np.searchsorted(q, [o['p'][2] - r, o['p'][2] + r])
            u, v = np.meshgrid(q[a[0]:a[1]], q[b[0]:b[1]]); on = np.hypot(u - o['p'][0], v - o['p'][2]) < r
            if not keep:
                if 'gone' not in globals(): gone = np.zeros(delta.shape, bool)
                gone[b[0]:b[1], a[0]:a[1]] |= on
            else: gone[b[0]:b[1], a[0]:a[1]] &= ~on
delta[gone] = 0; e = np.abs(q) > 62.6; delta[e] = 0; delta[:, e] = 0
del gone, outside
log('rocks of the middle', int(kept.sum()), 'moved to the new land', int((near & ~kept).sum()))


# ---------- stones ----------
meta = json.load(open(out / 'rocks.json')); rocks_bin = (out / 'rocks.bin').read_bytes()
TILT = [(.05, .3), (.16, .4), (.30, 2.5), (.46, 4.4)]   # how much and which way: four ways to lie
POSES = [(math.sin(a / 2) * math.cos(b), 0., math.sin(a / 2) * math.sin(b), math.cos(a / 2)) for a, b in TILT]
WIDE = 1.45                                          # a table covers -WIDE..WIDE, in the rock's own size


def rot(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


@njit(cache=True)
def fill(top_, tri, cell, n):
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
                    if y > top_[j, i]: top_[j, i] = y


tables, sizes = [], []                               # tops of every rock in every way to lie; how tall, how far out
for r in meta['rocks']:
    l = r['lods'][0]; n = 128 if r['layer'] < 4 else 64
    p = np.frombuffer(rocks_bin, np.int16, l['vertices'] * 4, l['position']).reshape(-1, 4)[:, :3] / 32767
    f = np.frombuffer(rocks_bin, np.uint16, l['indices'], l['index']).reshape(-1, 3).astype(np.int64)
    for pose in POSES:
        v = p @ rot(pose).T; tb = np.full((n, n), -9.); fill(tb, v[f].reshape(-1, 9), 2 * WIDE / n, n)
        tables.append(np.where(tb > -8, np.maximum(np.round((tb + .8) * 500), 1), 0).astype(np.uint16))
        sizes.append((float(v[:, 1].min()), float(v[:, 1].max()), float(np.hypot(v[:, 0], v[:, 2]).max())))
assert min(s[0] for s in sizes) > -.79
YAWS = 64; turn = np.array([[round(math.cos(a) * 32768) / 32768, round(math.sin(a) * 32768) / 32768] for a in np.arange(YAWS) * 2 * math.pi / YAWS])
SCALE = [.015]
for _ in range(255): SCALE.append(SCALE[-1] * 1.024)
SCALE = np.array(SCALE)
KINDS = {'boulder': [0, 1, 2, 3], 'block': [2, 3, 4, 5, 6], 'stone': [4, 5, 6, 7, 8, 9], 'pebble': [6, 7, 8, 9, 10, 11, 12, 13, 14]}
stones = []                                          # x, z, shape, pose, yaw, size step, how deep
objects = places.build(Bn, log); solids = {k: places.circles(v_, t_, Bn) for k, (v_, n_, t_) in objects.items()}
log('solids', {k: len(v_) for k, v_ in solids.items()})
from scipy.spatial import cKDTree
road_tree = cKDTree(np.vstack([places.steps(p_, .5) for p_ in spot['roads']])); roam_tree = cKDTree(places.steps(spot['roam'], .5, True))
solid_all = np.array([c_ for v_ in solids.values() for c_ in v_]); solid_tree = cKDTree(solid_all[:, :2])


def free(x, z, r, tall):
    """May a stone lie here? Not in the salt, not where wheels go, not inside of what stands there."""
    j, i = int(round((z + 256) * 2)), int(round((x + 256) * 2))
    if rng.random() > spot['few'][min(j, 1023), min(i, 1023)]: return False
    if tall > .13 and road_tree.query((x, z))[0] < 2.9 + r: return False
    if tall > .25 and roam_tree.query((x, z))[0] < 1.6 + r: return False
    d, k = solid_tree.query((x, z)); return d > solid_all[k, 2] + r * .5


@njit(cache=True)
def tri_at(G, x, z):
    """The ground as it is drawn: two flat triangles in every cell."""
    fx = (x + 256) * 16; fz = (z + 256) * 16; i = int(fx); j = int(fz); u = fx - i; v = fz - j
    if u + v < 1: return G[j, i] + (G[j, i + 1] - G[j, i]) * u + (G[j + 1, i] - G[j, i]) * v
    c = G[j + 1, i + 1]; return c + (G[j + 1, i] - c) * (1 - u) + (G[j, i + 1] - c) * (1 - v)


def put(kind, x, z, tall, sink, shape=None):
    """A stone that shows `tall` metres above the ground."""
    if max(abs(x), abs(z)) > 250: return 0
    x = round(x * 128) / 128; z = round(z * 128) / 128
    k = shape if shape is not None else KINDS[kind][rng.integers(len(KINDS[kind]))]
    pose = int(rng.choice(4, p=(.3, .35, .25, .1) if kind in ('boulder', 'block') else (.2, .3, .3, .2)))
    lo, hi, wide = sizes[k * 4 + pose]
    if tall > .5: sink = min(sink + .12, .5)         # large ones have settled
    n = int(np.clip(np.round(np.log(tall / ((hi - lo) * (1 - sink)) / .015) / np.log(1.024)), 0, 255)); S = SCALE[n]; r = wide * S
    if max(abs(x), abs(z)) - r < 62.1: return 0      # the middle has its own
    if not free(x, z, r, tall): return 0
    here_ = tri_at(G, x, z); a = np.arange(0, 6.28, .785)
    round_ = [tri_at(G, x + r * .75 * math.cos(b), z + r * .75 * math.sin(b)) for b in a]; lowest = min(round_)
    if r > .06 and max(round_) - lowest > r * 1.2: return 0           # nothing stays lying on a wall
    foot = min(here_, lowest + (hi - lo) * S * .12) - sink * (hi - lo) * S - lo * S
    deep = int(np.clip(round(((foot - here_) / S + 1.3) / 1.8 * 255), 0, 255))
    stones.append((x, z, k, pose, int(rng.integers(YAWS)), n, deep))
    return r


size_of = np.array([r['size'] for r in meta['rocks']])
tall_of = lambda o: size_of[o['k']][1] * o['s'] * .68
# The large ones that were there: sand has drifted against them.
large = []
for o in old[~near][:330]:
    r = put('boulder', float(o['p'][0]), float(o['p'][2]), min(tall_of(o), 3), rng.uniform(.22, .38), int(o['k']))
    if r: large.append((o['p'][0], o['p'][2], r, tall_of(o)))
# With every piece of the middle its stones: each lies in the hollow or behind the drift that was made for it. Another shape, turned another way.
src = old[near]; tree = cKDTree(src['p'][:, [0, 2]]); big_tree = cKDTree(np.array([l[:2] for l in large])); big_r = np.array([l[2] for l in large])
for j, i in zip(*np.nonzero(laid)):
    cx, cz = pieces[j, i] / 8 - 256; ox, oz = i * 8 - 256 - cx, j * 8 - 256 - cz
    for n in tree.query_ball_point((cx + 4, cz + 4), 5.7):
        o = src[n]; x, z = o['p'][0], o['p'][2]
        if not (cx <= x < cx + 8 and cz <= z < cz + 8): continue
        x += ox; z += oz
        d, b = big_tree.query((x, z))
        if d < big_r[b] * .85: continue
        tall = tall_of(o) * rng.uniform(.85, 1.2)
        r = put('boulder' if tall > .55 else 'block' if tall > .2 else 'stone' if tall > .065 else 'pebble', float(x), float(z), tall, rng.uniform(.18, .42))
        if r and tall > .45: large.append((x, z, r, tall))
fitted = len(stones)
for px, pz, r, tall in large:                        # what has broken off lies around them
    for _ in range(rng.poisson(6 if tall > .8 else 3)):
        a, d = rng.uniform(0, 6.283), r * (.8 + rng.exponential(.7)); s_ = min(tall * rng.uniform(.06, .32), .4)
        if s_ > .025: put('stone' if s_ > .07 else 'pebble', px + math.cos(a) * d, pz + math.sin(a) * d, s_, rng.uniform(.15, .4))
# What belongs to the places: the fallen cliff's boulders, the largest rolled furthest; what the crater threw out; the river's gravel; rubble at every foot.
def strew(w, n, kind, size, sink=(.2, .45)):
    c = np.cumsum((w * (M > 66) * (M < 246)).ravel()); c /= c[-1]
    return sum(put(kind, X.ravel()[i] + rng.uniform(-.25, .25), Z.ravel()[i] + rng.uniform(-.25, .25), size(), rng.uniform(*sink)) > 0 for i in np.searchsorted(c, rng.random(n)))
ax, az, peak = spot['apex']; d_ = np.hypot(X - ax, Z - az); down = spot['scree'] * (Bn < peak + .5)
counts = [strew(np.exp(-((d_ - 15) / 8) ** 2) * (Bn < peak - 1.5), 26, 'boulder', lambda: .9 + 1.5 * rng.random() ** 2), strew(np.exp(-((d_ - 10) / 8) ** 2) * (Bn < peak), 80, 'boulder', lambda: .45 + .45 * rng.random()),
          strew(down, 1500, 'block', lambda: .18 + .4 * rng.random() ** 1.5), strew(down, 3600, 'stone', lambda: .06 + .13 * rng.random() ** 1.5),
          strew(np.exp(-((spot['rim'] - 1.25) / .3) ** 2), 80, 'boulder', lambda: .5 + 1.0 * rng.random() ** 2.5), strew(np.exp(-((spot['rim'] - 1.3) / .45) ** 2), 900, 'block', lambda: .16 + .35 * rng.random() ** 2)]
bed = land.distance(X, Z, land.curve(np.array(places.RIVER, float)))[0]; spot['few'] = np.where(bed < 9, 1., spot['few'])
counts += [strew((bed < 5.5) * (.15 + np.clip(fbm(X, Z, 7, 3, .55, 551), 0, 1)), 5200, 'pebble', lambda: .03 + .06 * rng.random()), strew((bed < 6) * (.1 + np.clip(fbm(X, Z, 9, 3, .55, 552), 0, 1)), 1500, 'stone', lambda: .08 + .14 * rng.random() ** 2), strew(np.exp(-((bed - 6) / 2.5) ** 2), 60, 'boulder', lambda: .5 + .9 * rng.random() ** 2)]
for name in ('rock arch', 'balanced rock', 'standing stones'):
    c_ = np.array(solids[name]); d_ = (cKDTree(c_[:, :2]).query(np.stack([X.ravel(), Z.ravel()], 1), workers=-1)[0]).reshape(X.shape); w_ = np.exp(-np.maximum(d_ - 1, 0) / 2.4)
    counts += [strew(w_, 420, 'block', lambda: .15 + .5 * rng.random() ** 2), strew(w_, 1500, 'stone', lambda: .05 + .12 * rng.random() ** 1.5), strew(w_, 26, 'boulder', lambda: .5 + 1.1 * rng.random() ** 2)]
log('stones of the places', counts)
# Rubble along the end of the land: in the gullies and under the steps.
t2 = np.arange(-250, 250, .5); x, z = np.meshgrid(t2, t2); e = outline(x, z) - 221 - 4.5 * (1 - rocky_end(x, z))      # in a gully it lies under the far bank
w = np.exp(-((e + 1) / 5.5) ** 2) * (.25 + smooth(-.1, .5, fbm(x, z, 14, 3, .55, 411))) * (np.maximum(np.abs(x), np.abs(z)) < 246); c = np.cumsum(w.ravel()); c /= c[-1]
for n, kind, f in ((420, 'boulder', lambda: .55 + 1.7 * rng.random() ** 2.2), (2600, 'block', lambda: .2 + .4 * rng.random() ** 1.5), (5200, 'stone', lambda: .07 + .16 * rng.random() ** 2)):
    for i in np.searchsorted(c, rng.random(n)): put(kind, x.ravel()[i] + rng.uniform(-.25, .25), z.ravel()[i] + rng.uniform(-.25, .25), f(), rng.uniform(.2, .45))
# `free` asks the circle whose middle is nearest, and a larger one beside it can reach further: what lies in such a one is left out here, at
# the end, so that every other stone keeps its place. (The land in public/world was baked before this: 660 of its 85330 stones still reach into
# the foot of a place, where they look like blocks that lean on it. The next bake leaves them out and moves no other.)
stones = np.array(stones)
reach_ = np.array([sizes[int(a) * 4 + int(b)][2] * SCALE[int(c_)] for a, b, c_ in stones[:, [2, 3, 5]]])
clear_ = np.array([(np.hypot(solid_all[:, 0] - a, solid_all[:, 1] - b) - solid_all[:, 2]).min() > r_ * .5 for a, b, r_ in zip(stones[:, 0], stones[:, 1], reach_)])
log('left out, inside of what stands there', int((~clear_).sum())); stones = stones[clear_]
cell = (np.floor(stones[:, 1] / 8 + 32) * PIECES + np.floor(stones[:, 0] / 8 + 32)).astype(int)
stones = stones[np.lexsort((-stones[:, 5], cell))]; cell = np.sort(cell)
sz, sx = np.divmod(cell, PIECES)
fx = np.round((stones[:, 0] + 256 - sx * 8) * 128).astype(int); fz = np.round((stones[:, 1] + 256 - sz * 8) * 128).astype(int)
assert fx.min() >= 0 and fx.max() < 1024 and fz.min() >= 0 and fz.max() < 1024
v = stones[:, 2:].astype(int)
record = np.stack([fx | v[:, 2] << 10, fz | v[:, 1] << 10 | v[:, 0] << 12, v[:, 3] | v[:, 4] << 8], -1).astype('<u2')
tall = np.array([(sizes[int(a) * 4 + int(b)][1] - sizes[int(a) * 4 + int(b)][0]) * SCALE[int(c_)] for a, b, c_ in stones[:, [2, 3, 5]]])
log('stones', len(stones), 'with the pieces', fitted, 'over .3 m', int((tall > .3).sum()), 'over 1 m', int((tall > 1).sum()))


# ---------- writing the heights ----------
blob2, info2 = b'', {'version': 2, 'half': HALF, 'grids': [], 'dip': info['dip']}
two = lambda p_: [[round(float(a), 2), round(float(b), 2)] for a, b in p_]
info2['places'] = [{'name': n_, 'x': x_, 'z': z_, 'r': r_} for n_, x_, z_, r_ in places.PLACES]
info2['solids'] = [list(c_) for v_ in solids.values() for c_ in v_]
info2['roads'] = [two(places.steps(p_, 4)) for p_ in spot['roads']]; info2['roam'] = two(places.steps(spot['roam'], 6, True))
def add(b):
    global blob2
    at = len(blob2); blob2 += b + bytes(-len(b) % 4); return at
for k, h in (('A', An), ('B', Bn), ('C', Cn), ('D', Dn)):
    b = top.pack(quant(k, h), h.shape[1])
    info2['grids'].append({'name': k, 'n': h.shape[0], 'cell': {'A': .0625, 'B': .5, 'C': 2.0, 'D': 8.0}[k], 'min': low[k], 'step': STEP[k], 'at': add(b), 'bytes': len(b)})
dq = np.round(delta / .001).astype(np.int32); nb = 256
used = dq.reshape(nb, 32, nb, 32).max((1, 3)) > 0
tiles = dq.reshape(nb, 32, nb, 32).transpose(0, 2, 1, 3).reshape(-1, 32, 32)[np.flatnonzero(used.ravel())]
info2['rocks'] = {'block': 32, 'cell': 1 / 64, 'n': 8192, 'step': .001, 'count': int(used.sum()), 'map': add(np.packbits(used.ravel(), bitorder='little').tobytes())}
b = top.pack(tiles.reshape(-1, 32), 32); info2['rocks'].update(at=add(b), bytes=len(b))
info2['pieces'] = {'n': PIECES, 'at': add(shift.astype('<i2').tobytes())}
b = [top.pack(v_, v_.shape[1]) for v_ in tables]
info2['stones'] = {'count': len(stones), 'cells': PIECES, 'per': add(np.bincount(cell, minlength=PIECES ** 2).astype('<u2').tobytes()), 'at': add(record.tobytes()), 'yaws': YAWS, 'size': [.015, 1.024], 'deep': [-1.3, 1.8],
                   'poses': [[round(c_, 6) for c_ in p] for p in POSES], 'wide': WIDE, 'step': .002, 'low': -.8,
                   'tops': [{'n': v_.shape[0], 'at': add(b_), 'bytes': len(b_), 'reach': round(s_[2], 4)} for v_, b_, s_ in zip(tables, b, sizes)]}
for k in ('path', 'starts', 'sun'): info2[k] = info[k]
(out / 'top.bin').write_bytes(blob2); json.dump(info2, open(out / 'top.json', 'w'))
old[kept].tofile(out / 'placed.bin')
for d in (1, 2): np.fromfile(first / f'day{d}_stones.bin', np.uint8).reshape(-1, 2)[kept].tofile(out / f'day{d}_stones.bin')
log('top.bin', len(blob2), 'was', len(blob), 'grids', [g['bytes'] for g in info2['grids']], 'rocks', info2['rocks']['bytes'], 'stones', record.nbytes, 'tops', sum(map(len, b)))


def picture(h, cell_, name, sun=(.7636, .3275, .5563), size=None):
    gz, gx = np.gradient(h, cell_); s_ = np.clip((-gx * sun[0] + sun[1] - gz * sun[2]) / np.sqrt(1 + gx ** 2 + gz ** 2), 0, 1)
    im = Image.fromarray((np.clip(s_ * 1.3 + .08, 0, 1) ** .7 * 255).astype('u1'))
    (im.resize((size, size), Image.LANCZOS) if size else im).save(shots / name, quality=88)


# ---------- the ground with its stones ----------
@njit(cache=True)
def cover_with(T, Y, xs, zs, S, c, s, tb, n, r):
    """Tops of one stone into the lattice."""
    i0 = int((xs - r + 256) * 16); i1 = int((xs + r + 256) * 16) + 1; j0 = int((zs - r + 256) * 16); j1 = int((zs + r + 256) * 16) + 1
    for j in range(max(j0, 0), min(j1, 8191) + 1):
        dz = j / 16 - 256 - zs
        for i in range(max(i0, 0), min(i1, 8191) + 1):
            dx = i / 16 - 256 - xs
            u = (dx * c - dz * s) / S / (2 * 1.45) * n + n // 2; v = (dx * s + dz * c) / S / (2 * 1.45) * n + n // 2
            if u < 0 or v < 0 or u >= n - 1 or v >= n - 1: continue
            a = int(u); b = int(v); u -= a; v -= b
            q = (tb[b, a] * (1 - u) + tb[b, a + 1] * u) * (1 - v) + (tb[b + 1, a] * (1 - u) + tb[b + 1, a + 1] * u) * v
            y = Y + S * (q * .002 - .8)
            if y > T[j, i]: T[j, i] = y


T = G.copy()
for st in stones:
    k, pose, yaw, n, deep = (int(v_) for v_ in st[2:]); S = SCALE[n]; tb = tables[k * 4 + pose]
    cover_with(T, tri_at(G, st[0], st[1]) + S * (deep / 255 * 1.8 - 1.3), st[0], st[1], S, turn[yaw][0], turn[yaw][1], tb.astype(np.float64), tb.shape[0], sizes[k * 4 + pose][2] * S)
T[3072:5120, 3072:5120] += delta[::4, ::4]
picture(T[::4, ::4], .25, 'far_land.jpg')
for name, x_, z_, r_ in places.PLACES: i, j = int((x_ + 256) * 16), int((z_ + 256) * 16); picture(T[max(j - 640, 0):j + 640, max(i - 640, 0):i + 640], 1 / 16, f"far_{name.replace(' ', '_')}.jpg")
plan = Image.open(shots / 'far_land.jpg').convert('RGB'); pen = ImageDraw.Draw(plan)
for p_, c_ in [(p_, (255, 80, 40)) for p_ in spot['roads']] + [(np.vstack([spot['roam'], spot['roam'][:1]]), (60, 160, 255))]: pen.line([((a + 256) * 4, (b + 256) * 4) for a, b in p_], fill=c_, width=5)
for v_ in solids.values():
    for x_, z_, r_ in v_: pen.ellipse([((x_ - r_) + 256) * 4, ((z_ - r_) + 256) * 4, ((x_ + r_) + 256) * 4, ((z_ + r_) + 256) * 4], outline=(255, 230, 0))
plan.save(shots / 'far_plan.jpg', quality=88)
for name, (cx, cz) in {'far_seam': (64, 10), 'far_out': (-150, -60), 'far_end': (215, 40), 'far_mid': (-20, 20)}.items():
    i, j = int((cx + 256) * 16), int((cz + 256) * 16); picture(T[max(j - 512, 0):j + 512, max(i - 512, 0):i + 512], 1 / 16, name + '.jpg')
log('stones laid into the land')
if quick: places.store(here / 'cache', objects, {k_: np.ones((len(o_[0]), 4)) for k_, o_ in objects.items()}); sys.exit()


# ---------- light ----------
hours = [json.load(open(out / n))['sun'] for n in ('sky.json', 'day1.json', 'day2.json')]
SUNS = [np.array([math.cos(h['elevation']) * math.cos(h['azimuth']), math.sin(h['elevation']), math.cos(h['elevation']) * math.sin(h['azimuth'])]) for h in hours]


@njit(cache=True, inline='always')
def tall_at(x, z, T, C, D):
    m = max(abs(x), abs(z))
    if m < 255.8: return bilinear(T, .0625, x, z)
    if m < 1000: return bilinear(C, 2., x, z)
    return bilinear(D, 8., x, z)


@njit(cache=True)
def sunlit(x, y, z, sx, sy, sz, T, C, D, first_, reach, soft):
    """1 in the sun, 0 in shade, soft where the sun's disc is half hidden and by `soft` metres of unevenness."""
    l = math.hypot(sx, sz); dx = sx / l; dz = sz / l; up = sy / l; d = first_; best = 1.0
    while d < reach:
        c = (y + up * d - tall_at(x + dx * d, z + dz * d, T, C, D)) / (d * .0085 + soft)
        if c < best:
            best = c
            if best < -1: return 0.0
        if y + up * d > 700: break
        d += max(first_ * .7, d * .012)
    return min(max(best * .5 + .5, 0.0), 1.0)


@njit(cache=True, parallel=True)
def sunny(n, cell_, S, T, C, D, first_, reach, own, soft, lo, hi):
    sun = np.ones((n, n), np.float32)
    for j in prange(n):
        for i in range(n):
            if not lo < max(abs(i - n // 2), abs(j - n // 2)) * cell_ < hi: continue
            s_ = 0.0
            for k in range(4):
                u = i + (-.125, .375, -.375, .125)[k]; v = j + (-.375, -.125, .125, .375)[k]; x = (u - n // 2) * cell_; z = (v - n // 2) * cell_
                s_ += sunlit(x, bilinear(own, cell_, x, z) + soft * .9, z, S[0], S[1], S[2], T, C, D, first_, reach, soft)
            sun[j, i] = s_ / 4
    return sun


@njit(cache=True, parallel=True)
def openness(n, cell_, T, C, D, first_, scale, own, lo, hi):
    open_ = np.full((n, n), .97, np.float32)
    for j in prange(n):
        for i in range(n):
            if not lo < max(abs(i - n // 2), abs(j - n // 2)) * cell_ < hi: continue
            x = (i - n // 2) * cell_; z = (j - n // 2) * cell_; y = own[j, i] + .004; s_ = 0.0
            for a in range(12):
                t_ = (a + .37 * ((i * 7 + j * 3) % 5)) * 0.5235988; ca = math.cos(t_); sa = math.sin(t_); d = first_; m = 0.0
                for _ in range(11):
                    g = (tall_at(x + ca * d, z + sa * d, T, C, D) - y) / d
                    if g > m: m = g
                    d *= scale
                s_ += 1 / (1 + m * m)
            open_[j, i] = s_ / 12
    return open_


gray = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
own = {'B': G[::8, ::8].copy(), 'C': Cn.astype(np.float32), 'D': Dn.astype(np.float32)}; Cf, Df = own['C'], own['D']
far_sun = [[], [], []]; far_open = []
for k, cell_, f, reach_, scale in (('B', .5, .5, 2600., 1.75), ('C', 2., 2., 5200., 1.75), ('D', 8., 8., 6000., 1.7)):
    ground_only = G if k == 'B' else T               # stones out there take their sun and sky from B alone, so B is baked without them: none stands in its own shade
    points = [v_.astype(np.float32) for v_ in (X, own['B'], Z)] if k == 'B' else None; less_ = lambda v_, S=None: v_ if k != 'B' else v_ * (1 - places.shadows(objects, points, S))
    for d, S in enumerate(SUNS): far_sun[d].append(gray(less_(sunny(1024, cell_, S, ground_only, Cf, Df, f, reach_ * (2 if d else 1), own[k], .012 + .3 * cell_, -1, 1e9), S)))
    far_open.append(gray(less_(openness(1024, cell_, ground_only, Cf, Df, f, scale, own[k], -1, 1e9)))); log('light', k)
Image.fromarray(np.vstack([v_ for p in zip(far_sun[0], far_open) for v_ in p])).save(out / 'light_far.webp', quality=86, method=5)
for d in (1, 2): Image.fromarray(np.vstack(far_sun[d])).save(out / f'day{d}_far.webp', quality=86, method=5)


# Every 12.5 cm, in 16 squares that load after the first picture. The edge of a shadow is stored wide and drawn sharp.
def squares(a, quality):
    parts = []
    for j in range(4):
        for i in range(4):
            b = BytesIO(); Image.fromarray(a[j * 1024:j * 1024 + 1024, i * 1024:i * 1024 + 1024]).save(b, 'webp', quality=quality, method=5); parts.append(b.getvalue())
    return np.array([len(p) for p in parts], '<u4').tobytes() + b''.join(parts)


fine_own = G[::2, ::2].copy(); n_ = (np.arange(4096, dtype=np.float32) - 2048) / 8; points = [np.broadcast_to(n_, (4096, 4096)), fine_own, np.broadcast_to(n_[:, None], (4096, 4096))]
for d, S in enumerate(SUNS):
    v_ = gray((1 - places.shadows(objects, points, S)) * sunny(4096, .125, S, T, Cf, Df, .1, 1800. * (2 if d else 1), fine_own, .05, 57, 251)); (out / f'land_sun{d}.bin').write_bytes(squares(v_, 80))
    if d == 0: Image.fromarray(v_[1536 + 512:1536 + 1536, 2560 - 256:2560 + 768]).save(shots / 'far_sun.jpg', quality=90)
    log('fine light', d, (out / f'land_sun{d}.bin').stat().st_size, 'mean', round(float(v_.mean()) / 255, 3))
v_ = gray((1 - places.shadows(objects, points)) * openness(4096, .125, T, Cf, Df, .1, 1.62, fine_own, 57, 251)); (out / 'land_open.bin').write_bytes(squares(v_, 80))
Image.fromarray(v_[1536 + 512:1536 + 1536, 2560 - 256:2560 + 768]).save(shots / 'far_open.jpg', quality=90)
log('fine open sky', (out / 'land_open.bin').stat().st_size)


@njit(cache=True, parallel=True)
def sun_at(x, y, z, S, T, C, D):
    out_ = np.empty(x.shape[0], np.float32)
    for n in prange(x.shape[0]): out_[n] = sunlit(x[n], y[n], z[n], S[0], S[1], S[2], T, C, D, 2.5, 3600., .15)
    return out_


# The shapes of the places take their light from the same sun, behind the same hills.
lights = {k_: places.lit(*o_, SUNS, lambda x, y, z, S: sun_at(x, y, z, S, G, Cf, Df)) for k_, o_ in objects.items()}
places.store(here / 'cache', objects, lights); log('light of the places')


# ---------- what lies on the ground, see bake.py ----------
def cover(k, h, cell_):
    x, z = np.meshgrid(*[(np.arange(1024) - 512) * cell_] * 2)
    slope = np.hypot(*np.gradient(h, cell_)); s1 = {'B': 3, 'C': 3, 'D': 2}[k]
    hollow = (gaussian_filter(h, s1 * 3) - gaussian_filter(h, s1 * .6)) / (cell_ * s1); patch = fbm(x, z, 17 if k == 'B' else 160, 4, .55, 301)
    sand = smooth(-.03, .16, hollow - .28 * slope + .10 * patch); ridge = (h - gaussian_filter(h, s1 * 2)) / (cell_ * s1)
    bare = np.maximum(smooth({'B': .36, 'C': .42, 'D': .45}[k], {'B': .75, 'C': .85, 'D': .9}[k], slope), smooth(.05, .22, ridge + .04 * patch) * .9)
    _, w_ = land.across(x, z)
    crust = smooth(.12, .5, fbm(x, z, 75, 3, .5, 302)) * smooth(-.1, .25, hollow * 3 + .3 * fbm(x, z, 9, 3, .5, 303)) * (1 - smooth(.12, .3, slope)) * (1 - smooth(200, 480, np.abs(w_)))
    if k != 'B': crust = land.blades(x, z)[1]; bare = np.maximum(bare, crust)
    if k == 'B':                                     # over .65 the page draws salt
        crust = np.maximum(np.minimum(crust, .58), spot['salt']); sand = np.maximum(sand * (1 - .8 * spot['salt']), .8 * (bed < 6) * smooth(-.25, .2, patch + .3 * fbm(x, z, 5, 3, .5, 304))); bare = bare * (1 - spot['salt'])
    return np.stack([gray(gaussian_filter(v_, .7)) for v_ in (sand, bare, crust)], -1)


Image.fromarray(np.vstack([cover('B', Bn, .5), cover('C', Cn, 2.), cover('D', Dn, 8.)])).save(out / 'cover_far.webp', quality=80, method=5)
Image.open(first / 'cover.webp').convert('RGB').crop((0, 0, 1024, 1024)).save(out / 'cover_near.webp', lossless=True, exact=True, method=6)
(out / 'cover.webp').unlink(missing_ok=True)
# Which ground this light belongs to: a test holds it against the files, so no old one lies among them.
mark_ = lambda b: hashlib.sha1(b).hexdigest()
json.dump({'top.bin': mark_(blob2), **{f.name: mark_(f.read_bytes()) for f in sorted(out.glob('land_*.bin')) + sorted(out.glob('*_far.webp')) if f.name != 'land_places.bin'}}, open(here / 'baked.json', 'w'), indent=1)
log('done')
for f in sorted(out.iterdir()): print(f.name, f.stat().st_size)
