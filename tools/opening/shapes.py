# Shapes for the ship, in the game's axes: +X is left, +Y up, +Z forward, metres.
# Every shape is made lying on a wall: x to the right, y up, z out of the wall, and then set into place with a Frame.
import math, random
import bmesh, bpy, numpy as np
from mathutils import Matrix, Vector

V = lambda *a: np.array(a, float)
unit = lambda a: np.asarray(a, float) / max(1e-9, np.linalg.norm(a))
luck = random.Random(7)

class Frame:
    def __init__(s, at, u, v, n=None):
        s.at, s.u = V(*at), unit(u); s.v = unit(np.asarray(v, float) - s.u * np.dot(s.u, v)); s.n = unit(np.cross(s.u, s.v)) if n is None else unit(n)
    def to(s, p): p = np.atleast_2d(np.asarray(p, float)); return s.at + p[:, :1] * s.u + p[:, 1:2] * s.v + p[:, 2:3] * s.n
    def way(s, d): return d[0] * s.u + d[1] * s.v + d[2] * s.n
    def on(s, x=0, y=0, z=0, turn=0, lean=0, tip=0):          # a frame on this one: turned in its plane, leaning about x, tipped about y
        r = Matrix.Rotation(turn, 3, 'Z') @ Matrix.Rotation(tip, 3, 'Y') @ Matrix.Rotation(lean, 3, 'X')
        return Frame(s.to((x, y, z))[0], s.way(r @ Vector((1, 0, 0))), s.way(r @ Vector((0, 1, 0))))

class Shape:                                                  # points, faces, the scan's place per corner in metres, and what is rubbed per point
    def __init__(s, v, f, uv=None, wear=None, sharp=50): s.v = np.asarray(v, float).reshape(-1, 3); s.f = [tuple(x) for x in f]; s.uv = uv; s.wear = np.zeros(len(s.v)) if wear is None else np.asarray(wear, float); s.sharp = sharp
    def moved(s, x=0, y=0, z=0): return Shape(s.v + V(x, y, z), s.f, s.uv, s.wear, s.sharp)
    def turned(s, m): return Shape(s.v @ np.array(m).T, s.f, s.uv, s.wear, s.sharp)
    def __add__(s, o): n = len(s.v); return Shape(np.vstack([s.v, o.v]), s.f + [tuple(i + n for i in f) for f in o.f], None if s.uv is None or o.uv is None else s.uv + o.uv, np.r_[s.wear, o.wear], min(s.sharp, o.sharp))

def face_normal(p):
    n = np.zeros(3)
    for i in range(len(p)): n += np.cross(p[i], p[(i + 1) % len(p)])
    return n
def boxed(s, scale=1.):                                       # lays the scan along the axis each face looks along most
    if s.uv is not None: return s.uv
    at = (luck.random() * 3, luck.random() * 3); out = []
    for f in s.f:
        p = s.v[list(f)]; n = np.abs(face_normal(p - p[0])); a = int(np.argmax(n))
        q = p[:, [2, 1]] if a == 0 else p[:, [0, 2]] if a == 1 else p[:, [0, 1]]
        out.append(q * scale + at)
    return out

def bm_shape(bm, wear=None, sharp=50):
    bm.verts.index_update(); v = [tuple(x.co) for x in bm.verts]; f = [tuple(x.index for x in y.verts) for y in bm.faces]; w = None
    if wear is not None: w = [x[wear] for x in bm.verts]
    bm.free(); return Shape(v, f, None, w, sharp)

def prism(outline, d, b=.004, seg=2, rim=.014, back=False):   # any outline (x, y), d thick, its front edge rounded and rubbed
    bm = bmesh.new(); w = bm.verts.layers.float.new('wear'); lo = [bm.verts.new((x, y, 0)) for x, y in outline]; hi = [bm.verts.new((x, y, d)) for x, y in outline]; n = len(outline)
    top = bm.faces.new(hi); [bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i])) for i in range(n)]
    if back: bm.faces.new(lo[::-1])
    if b:
        edges = [e for e in bm.edges if all(abs(v.co.z - d) < 1e-7 for v in e.verts)] + ([e for e in bm.edges if back and all(abs(v.co.z) < 1e-7 for v in e.verts)] if back else [])
        for x in bm.verts: x[w] = 1
        bmesh.ops.bevel(bm, geom=edges, offset=b, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        for x in bm.verts: x[w] = 1
        if rim:
            for t in [f for f in bm.faces if len(f.verts) >= min(n, 4) and abs(f.normal.z) > .999 and f.calc_area() > rim * rim * 6]:
                got = bmesh.ops.inset_region(bm, faces=[t], thickness=rim, use_boundary=True, use_even_offset=True)
                for x in t.verts: x[w] = 0
            for x in bm.verts:
                if abs(x.co.z) < 1e-7 and not back: x[w] = 0
    return bm_shape(bm, w)
def rounded(w, h, r, n=4, x=0, y=0):                          # outline of a rectangle with round corners, from the right, against the clock
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4); out = []
    if r <= 1e-5: return [(x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2), (x - w / 2, y - h / 2)]
    for cx, cy, a in ((w / 2 - r, -h / 2 + r, -90), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180)):
        for i in range(n + 1): t = math.radians(a + 90 * i / n); out.append((x + cx + r * math.cos(t), y + cy + r * math.sin(t)))
    return out
def box(w, h, d, b=.004, seg=2, r=0, rim=.014, back=False, n=4):
    if r: rim = min(rim, r * .7)                              # the rubbed rim may not be wider than the round corner
    return prism(rounded(w, h, r, n), d, min(b, w * .3, h * .3, d * .9), seg, rim if min(w, h) > rim * 5 else 0, back)

def ring(w, h, r, wide, d, b=.004, n=6, seg=2, out=0):        # a frame round an opening of w x h, wide out from it, d high
    b = min(b, .43 * wide)
    inner, outer = rounded(w, h, r, n), rounded(w + 2 * wide, h + 2 * wide, r + wide, n)
    prof = [(0, 0)] + [(b - b * math.cos(t), d - b + b * math.sin(t)) for t in np.linspace(0, math.pi / 2, seg + 1)] + [(1 - 0, 0)]
    # across: 0 at the opening, 1 at the outside
    pts = [(0., 0., 1), (0., d - b, 1)] + [((b - b * math.cos(t)) / wide, d - b + b * math.sin(t), 1) for t in np.linspace(0, math.pi / 2, seg + 1)[1:]]
    m = min(.4, .012 / wide, .48 - b / wide); pts += [((b / wide) + m, d, 0), (1 - (b / wide) - m, d, 0)] + [(1 - (b - b * math.sin(t)) / wide, d - b + b * math.cos(t), 1) for t in np.linspace(0, math.pi / 2, seg + 1)] + [(1., -out, 0)]
    k = len(inner); v, wear, f = [], [], []
    for a, z, q in pts:
        for i in range(k): v.append((inner[i][0] * (1 - a) + outer[i][0] * a, inner[i][1] * (1 - a) + outer[i][1] * a, z)); wear.append(q)
    for j in range(len(pts) - 1):
        for i in range(k): a, c = j * k + i, j * k + (i + 1) % k; f.append((a, a + k, c + k, c))
    return Shape(v, [x[::-1] for x in f], None, wear, 40)

def lathe(profile, n=16, turn=0, sharp=40, squash=None):      # (radius, height) from below to above, about z
    v, f = [], []
    for r, z in profile:
        for i in range(n):
            a = turn + 2 * math.pi * i / n; q = 1 if squash is None else squash(a, r, z); v.append((r * q * math.cos(a), r * q * math.sin(a), z))
    for j in range(len(profile) - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; f.append((a, b, b + n, a + n))
    if profile[-1][0] > 1e-6: f.append(tuple((len(profile) - 1) * n + i for i in range(n)))
    return Shape(v, f, None, None, sharp)

def curve(points, step=.03):                                  # a soft line through points (Catmull-Rom)
    p = [V(*x) for x in points]; p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]; out = []
    for i in range(1, len(p) - 2):
        n = max(2, int(np.linalg.norm(p[i + 1] - p[i]) / step))
        for k in range(n): t = k / n; out.append(.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return np.array(out + [p[-2]])
def corners(points, r=.04, n=5):                              # straight runs with bent corners
    p = [V(*x) for x in points]; out = [p[0]]
    for i in range(1, len(p) - 1):
        a, b = p[i - 1] - p[i], p[i + 1] - p[i]; k = min(r, np.linalg.norm(a) * .49, np.linalg.norm(b) * .49); s, e = p[i] + unit(a) * k, p[i] + unit(b) * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * p[i] + t * t * e)
    return np.array(out + [p[-1]])
def sweep(path, section, closed=False, up=None, caps=True, sharp=40, wear=None, scale=None, along=1.):  # a section (x, y) drawn along a line; x stays along `up` cross the way
    path = np.asarray(path, float); n, k = len(path), len(section); v, f, uv = [], [], []
    way = np.gradient(path, axis=0) if not closed else np.roll(path, -1, 0) - np.roll(path, 1, 0); way /= np.maximum(1e-9, np.linalg.norm(way, axis=1))[:, None]
    side = None; far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    round_ = np.r_[0, np.cumsum([math.dist(section[i], section[(i + 1) % k]) for i in range(k)])]
    for i in range(n):
        t = way[i]
        if up is not None: x = unit(np.cross(up, t))
        elif side is None: x = unit(np.cross(t, V(0, 1, 0) if abs(t[1]) < .9 else V(1, 0, 0)))
        else: x = unit(side - t * np.dot(side, t))
        side = x; y = np.cross(t, x); g = 1 if scale is None else scale(i / (n - 1))
        # a corner is cut on the slant, so that the section keeps its width
        for a, b in section: v.append(path[i] + x * a * g + y * b * g)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for a in range(k):
            b = (a + 1) % k; f.append((i * k + a, i * k + b, j * k + b, j * k + a)); d = far[i] if i < n else 0; e = far[j] if j else far[-1] + np.linalg.norm(path[0] - path[-1])
            uv.append(np.array([(d * along, round_[a]), (d * along, round_[a + 1]), (e * along, round_[a + 1]), (e * along, round_[a])]))
    if caps and not closed:
        for r in (range(k - 1, -1, -1), range((n - 1) * k, n * k)): f.append(tuple(r)); uv.append(np.array([section[q % k] for q in r], float))
    return Shape(v, f, uv, None if wear is None else np.tile(wear, n), sharp)
def tube(path, r, n=10, **k): return sweep(path, [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)], sharp=60, **k)
def hose(path, r, n=12, pitch=.012, deep=.12):                # ribbed
    p = np.asarray(path); far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; m = int(far[-1] / pitch * 4); q = np.array([[np.interp(t, far, p[:, i]) for i in range(3)] for t in np.linspace(0, far[-1], m)])
    s = sweep(q, [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n)], sharp=80)
    k = np.repeat(r * (1 + deep * np.cos(np.arange(m) * math.pi / 2)), n)[:, None]; c = np.repeat(q, n, 0); s.v = c + (s.v - c) * k; return s

def noise2(x, y, seed=0):                                     # smooth, about -1..1
    def h(i, j): a = np.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return (a - np.floor(a)) * 2 - 1
    i, j = np.floor(x), np.floor(y); a, b = x - i, y - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b
def pad(w, h, d, nx=3, ny=2, step=.016, seam=.010, edge=.035, seed=0, wrinkle=1., diamond=False, puff=1.):  # a quilted pad with stitched seams
    m, k = max(8, int(w / step)), max(8, int(h / step)); X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, m + 1), np.linspace(-h / 2, h / 2, k + 1))
    def far(t, span, n):                                      # distance to the nearest seam
        q = (t / span + .5) * n; return np.abs(q - np.round(q)) * span / n
    if diamond: a, b = (X + Y) / 1.4142, (X - Y) / 1.4142; s = np.minimum(np.abs((a / diamond + .5) % 1 - .5), np.abs((b / diamond + .5) % 1 - .5)) * diamond
    else: s = np.minimum(far(X, w, nx) if nx > 1 else 9, far(Y, h, ny) if ny > 1 else 9)
    rim = np.minimum(w / 2 - np.abs(X), h / 2 - np.abs(Y)); round_ = np.sqrt(np.clip(1 - (1 - np.clip(rim / edge, 0, 1)) ** 2, 0, 1))
    puffed = 1 - np.exp(-np.clip(s, 0, None) / .022); z = d * round_ * (.55 + .45 * puffed * puff)
    pull = np.exp(-s / .03); fold = noise2(X * 34, Y * 34, seed) * .5 + noise2(X * 80, Y * 80, seed + 3) * .25; z += wrinkle * .0035 * (fold * (.35 + pull)) * round_; z -= seam * .35 * np.exp(-(s / .0035) ** 2) * (rim > .004)
    v = np.stack([X, Y, z], -1).reshape(-1, 3); f, uv = [], []; at = V(luck.random(), luck.random())
    for j in range(k):
        for i in range(m): a = j * (m + 1) + i; q = (a, a + 1, a + m + 2, a + m + 1); f.append(q); uv.append(v[list(q)][:, :2] + at)
    wear = np.clip(1 - rim / .02, 0, 1).reshape(-1) * .3
    return Shape(v, f, uv, wear, 80)
def cushion(w, h, d, r=.05, puff=.02, step=.018, seed=0, dent=0., bend=None, panels=1):  # upholstery: fat, round at its edges, with a seat worn into it
    m, k = max(6, int(w / step)), max(6, int(h / step)); X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, m + 1), np.linspace(-h / 2, h / 2, k + 1))
    c = np.maximum(0, np.maximum(np.abs(X) - (w / 2 - r), 0)) ** 2 + np.maximum(0, np.abs(Y) - (h / 2 - r)) ** 2; q = np.clip(np.sqrt(c) / r, 0, 1)
    # pull the grid's corners into a round outline
    k_ = np.where(q > 0, 1, 1); z = d * np.sqrt(np.clip(1 - q ** 2.4, 0, 1)) + puff * np.cos(X / w * math.pi) * np.cos(Y / h * math.pi)
    if panels > 1: t = (Y / h + .5) * panels; s = np.abs(t - np.round(t)) * h / panels; inside = (np.round(t) > 0) & (np.round(t) < panels); z -= np.where(inside, .012 * np.exp(-(s / .010) ** 2) + .004 * np.exp(-(s / .03)), 0)
    z -= dent * np.exp(-((X / (w * .28)) ** 2 + (Y / (h * .3)) ** 2)); z += .0016 * noise2(X * 40, Y * 40, seed) + .0010 * noise2(X * 95, Y * 95, seed + 1)
    ex = np.maximum(np.abs(X) - (w / 2 - r), 0); ey = np.maximum(np.abs(Y) - (h / 2 - r), 0); l = np.sqrt(ex ** 2 + ey ** 2) + 1e-9; over = np.clip(r / l, None, 1)
    X = np.sign(X) * (np.minimum(np.abs(X), w / 2 - r) + ex * over); Y = np.sign(Y) * (np.minimum(np.abs(Y), h / 2 - r) + ey * over); z = np.maximum(z, 0)
    v = np.stack([X, Y, z], -1); uvs = np.stack([X, Y], -1).reshape(-1, 2) + V(luck.random(), luck.random())
    if bend: v = bend(v)
    v = v.reshape(-1, 3); f, uv = [], []
    for j in range(k):
        for i in range(m): a = j * (m + 1) + i; t = (a, a + 1, a + m + 2, a + m + 1); f.append(t); uv.append(uvs[list(t)])
    return Shape(v, f, uv, np.clip(q.reshape(-1) * 1.2 - .5, 0, 1) * .5, 80)
