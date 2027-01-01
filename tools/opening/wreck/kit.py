# What the wreck's scripts share: the skin of the ship as one smooth surface, plates cut out of it with real gaps and rounded edges, and
# the list everything is gathered in. In the game's axes: +X is the ship's left, +Y up, +Z to the nose, metres.
import math, os, random, sys
import numpy as np
sys.path[:0] = [os.path.dirname(__file__), os.path.join(os.path.dirname(__file__), '..')]
from shapes import V, unit, Frame, Shape, face_normal, prism, rounded, box, ring, lathe, curve, corners, sweep, tube, hose, noise2

KIND = {k: i for i, k in enumerate('white orange graphite metal rubber tile foil lamp char under tank copper'.split())}
luck = random.Random(20)

def noise3(p, scale, seed=0):                                 # smooth, about -1..1, three slices of a flat one
    q = np.asarray(p) * scale; return (noise2(q[:, 0] + q[:, 1] * .37, q[:, 2] + q[:, 1] * .61, seed) + noise2(q[:, 1] - q[:, 0] * .43, q[:, 2] - q[:, 0] * .29, seed + 5)) * .7

class Skin:                                                   # what lies inside all planes, their edges rounded: how far out a point is, and which way out
    def __init__(s, planes, k=.085): s.n = np.array([unit(p[0]) for p in planes]); s.d = np.array([p[1] / np.linalg.norm(p[0]) for p in planes]); s.k = k
    def far(s, p): a = (p @ s.n.T - s.d) / s.k; m = a.max(1); return s.k * (m + np.log(np.exp(a - m[:, None]).sum(1)))
    def out(s, p): a = (p @ s.n.T - s.d) / s.k; w = np.exp(a - a.max(1)[:, None]); n = w @ s.n; return n / np.linalg.norm(n, axis=1)[:, None]
    def hit(s, o, d):                                         # where rays from inside leave it
        lo, hi = np.zeros(len(o)), np.full(len(o), 9.)
        for _ in range(44): m = (lo + hi) / 2; f = s.far(o + d * m[:, None]) < 0; lo = np.where(f, m, lo); hi = np.where(f, hi, m)
        return o + d * lo[:, None]
    def onto(s, p):                                           # the nearest place on it, nearly
        p = np.array(p, float)
        for _ in range(5): p -= s.out(p) * s.far(p)[:, None]
        return p

class Loft(Skin):                                              # one outline that turns into another along z: a[i] = ((nx, ny), d) at z0 becomes b[i] at z1 and stays so
    def __init__(s, a, b, z0, z1, k=.06): f = lambda l: (np.array([[*unit((*n, 0))[:2]] for n, _ in l]), np.array([d / np.hypot(*n) for n, d in l])); (s.na, s.da), (s.nb, s.db), s.z0, s.z1, s.k = f(a), f(b), z0, z1, k
    def at(s, z): t = np.clip((s.z0 - z) / (s.z0 - s.z1), 0, 1); return (t * t * (3 - 2 * t))[:, None]
    def parts(s, p): t = s.at(p[:, 2]); n = s.na[None] * (1 - t)[..., None] + s.nb[None] * t[..., None]; l = np.linalg.norm(n, axis=2); return (n[..., 0] * p[:, :1] + n[..., 1] * p[:, 1:2]) / l - (s.da * (1 - t) + s.db * t), n / l[..., None]
    def far(s, p): a = s.parts(p)[0] / s.k; m = a.max(1); return s.k * (m + np.log(np.exp(a - m[:, None]).sum(1)))
    def out(s, p): a, n = s.parts(p); a = a / s.k; w = np.exp(a - a.max(1)[:, None]); w /= w.sum(1)[:, None]; m = (n * w[..., None]).sum(1); e = np.zeros_like(p); e[:, 2] = .004; dz = (s.far(p + e) - s.far(p - e)) / .008; r = np.c_[m, dz]; return r / np.linalg.norm(r, axis=1)[:, None]

class Sheet:                                                  # a mesh of the skin that can be cut by planes; each face knows its plate
    def __init__(s, v, f): s.v = [tuple(x) for x in v]; s.f = [tuple(x) for x in f]; s.id = [0] * len(s.f)
    def middles(s): a = np.array(s.v); return np.array([a[list(f)].mean(0) for f in s.f])
    def cut(s, at, n, only=None):                             # splits the faces that `only` takes along a plane
        n = unit(n); a = np.array(s.v); h = (a - V(*at)) @ n; mid = s.middles(); take = np.ones(len(s.f), bool) if only is None else only(mid); new = {}; fs, ids = [], []
        h[np.abs(h) < .004] = 0                               # what lies nearly on it is taken as on it
        for f, i, t in zip(s.f, s.id, take):
            hs = [h[k] for k in f]
            if not t or min(hs) >= 0 or max(hs) <= 0: fs.append(f); ids.append(i); continue
            one, two = [], []
            for a0, b0 in zip(f, f[1:] + f[:1]):
                p, q = h[a0], h[b0]
                if p >= 0: one.append(a0)
                if p <= 0: two.append(a0)
                if p * q < 0:
                    e = (min(a0, b0), max(a0, b0))
                    if e not in new: t0 = p / (p - q); new[e] = len(s.v); s.v.append(tuple((1 - t0) * V(*s.v[a0]) + t0 * V(*s.v[b0])))
                    one.append(new[e]); two.append(new[e])
            for g in (one, two):
                if len(g) > 2: fs.append(tuple(g)); ids.append(i)
        # a neighbour that was not cut takes the new point into its edge
        if new:
            for j, f in enumerate(fs):
                if any((min(a0, b0), max(a0, b0)) in new for a0, b0 in zip(f, f[1:] + f[:1])):
                    g = []
                    for a0, b0 in zip(f, f[1:] + f[:1]): g.append(a0); e = (min(a0, b0), max(a0, b0)); g += [new[e]] if e in new else []
                    fs[j] = tuple(g)
        s.f, s.id = fs, ids; return s
    def drop(s, f): keep = ~f(s.middles()); s.f = [x for x, k in zip(s.f, keep) if k]; s.id = [x for x, k in zip(s.id, keep) if k]; return s
    def name(s, f): s.id = list(f(s.middles())); return s
    def copy(s): c = Sheet(s.v, s.f); c.id = list(s.id); return c

def plate(v, faces, skin, lift=0., gap=.0015, edge=.0035, deep=.013, puff=0., wave=0., seed=0, dent=None, back=False, round_=2):
    # Faces of the skin as a plate of its own: a little smaller than its place, rounded at its edges, not quite flat.
    used = sorted({i for f in faces for i in f}); at = {k: i for i, k in enumerate(used)}; p = np.array([v[k] for k in used]); fs = [tuple(at[i] for i in f) for f in faces]
    def rims():
        count = {}
        for f in fs:
            for a, b in zip(f, f[1:] + f[:1]): count[(a, b)] = 1
        return {a: b for a, b in count if (b, a) not in count}
    # Points that stand too close to the rim would fold over: they join it.
    nxt = rims(); rim = set(nxt); to = {}
    for f in fs:
        for a, b in zip(f, f[1:] + f[:1]):
            if (a in rim) != (b in rim) and np.linalg.norm(p[a] - p[b]) < gap + edge * 2.6 + .003: i, r = (b, a) if a in rim else (a, b); to[i] = r
    for a, b in list(nxt.items()):
        if np.linalg.norm(p[a] - p[b]) < .007 and a not in to and b not in to:
            c = nxt.get(b)
            if c is not None and np.dot(unit(p[b] - p[a]), unit(p[c] - p[b])) > .8: to[b] = a
            else: to[a] = b if a not in to.values() else to.get(a, a)
    if to:
        def end(i):
            n = 0
            while i in to and to[i] != i and n < 9: i = to[i]; n += 1
            return i
        out = []
        for f in fs:
            g = []
            for i in map(end, f):
                if not g or g[-1] != i: g.append(i)
            if len(g) > 1 and g[0] == g[-1]: g.pop()
            if len(set(g)) > 2 and len(set(g)) == len(g): out.append(tuple(g))
        fs = out; nxt = rims()
    n = skin.out(p); prev = {b: a for a, b in nxt.items()}; k = len(p)
    # Way inwards at each point of the rim, longer in a corner so that the gap stays even.
    in_ = np.zeros_like(p); rimlist = [a for a in nxt if a in prev]
    for a in rimlist:
        e, g = unit(p[a] - p[prev[a]]), unit(p[nxt[a]] - p[a]); m, q = np.cross(n[a], e), np.cross(n[a], g); w = m + q; l = np.linalg.norm(w)
        in_[a] = w / l / max(.45, np.dot(w / l, m)) if l > 1e-6 else m
    far = np.full(k, 9.); r = p[rimlist] if rimlist else p[:1]
    for i in range(k): far[i] = np.sqrt(((r - p[i]) ** 2).sum(1).min())
    q = p.copy(); soft = np.clip(far / .10, 0, 1); soft = soft * soft * (3 - 2 * soft)
    q += n * (lift + puff * soft + (wave * noise3(p, 3.1, seed) * soft if wave else 0))[:, None]
    if dent is not None: q += dent(p, n)
    steps = [(gap + edge, 0.)] + [(gap + edge * (1 - math.sin(t)), edge * (1 - math.cos(t))) for t in [math.pi / 2 * (i + 1) / (round_ + 0) for i in range(round_)]] + [(gap, deep)]
    top = q.copy()
    for a in rimlist: top[a] = q[a] + in_[a] * steps[0][0]
    vs, wear, f2 = [top], [np.where(far < 1e-9, 1., 0.)], list(fs); base = {a: a for a in rimlist}; total = k
    for s_, d in steps[1:]:
        ringv = np.array([q[a] + in_[a] * s_ - n[a] * d for a in rimlist]).reshape(-1, 3); now = {a: total + i for i, a in enumerate(rimlist)}; vs.append(ringv); wear.append(np.full(len(rimlist), 1. if d < deep else 0.)); total += len(rimlist)
        for a in rimlist:
            b = nxt[a]
            if b in now: f2.append((base[b], base[a], now[a], now[b]))
        base = now
    if back: f2 += [tuple(base.get(i, i) for i in f[::-1]) for f in fs if all(i in base for i in f)]
    s = Shape(np.vstack(vs), f2, None, np.concatenate(wear), 40); s.rim = (q, in_, n, nxt, rimlist); return s

def rivets(pl, every=.06, inset=.017, r=.0052, high=.0022):    # heads along the rim of a plate, evenly
    q, in_, n, nxt, rim = pl.rim; seen, out = set(), []
    for a0 in rim:
        if a0 in seen: continue
        loop = [a0]; seen.add(a0)
        while nxt[loop[-1]] in nxt and nxt[loop[-1]] not in seen: loop.append(nxt[loop[-1]]); seen.add(loop[-1])
        p = q[loop] + in_[loop] * inset; m = n[loop]; p = np.vstack([p, p[:1]]); m = np.vstack([m, m[:1]]); far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        if far[-1] < every * 3: continue
        for t in np.arange(0, far[-1] - every * .4, far[-1] / round(far[-1] / every)): out.append((np.array([np.interp(t, far, p[:, i]) for i in range(3)]), unit([np.interp(t, far, m[:, i]) for i in range(3)])))
    return out
def heads(list_, r=.0052, high=.0022, n=6):                    # rivets as one shape: low cones, which smooth normals turn into domes
    v, f = [], []
    for p, m in list_:
        x = unit(np.cross(m, V(0, 1, 0) if abs(m[1]) < .9 else V(1, 0, 0))); y = np.cross(m, x); b = len(v)
        v += [p + (x * math.cos(2 * math.pi * i / n) + y * math.sin(2 * math.pi * i / n)) * r - m * .0005 for i in range(n)] + [p + m * high * 1.25]
        f += [(b + i, b + (i + 1) % n, b + n) for i in range(n)]
    return Shape(np.array(v).reshape(-1, 3), f, None, np.full(len(v), .6), 80)

def faced(s, up):                                              # the widest faces along `up` have to look that way, or the whole shape is turned
    v = np.array(s.v); n = np.array([np.cross(v[f[1]] - v[f[0]], v[f[2]] - v[f[0]]) for f in s.f]) @ np.asarray(up, float)
    if n.sum() < 0: s.f = [tuple(f[::-1]) for f in s.f]
    return s
plain_ring = ring
def ring(*a, **k): return faced(plain_ring(*a, **k), (0, 0, 1))
def hoop(profile, n=40): s = lathe(profile, n); s.f = s.f[:-1]; return s   # a ring, open in the middle

class Pile:                                                    # everything of one part, by what it is made of
    def __init__(s, name): s.name = name; s.all = []
    def add(s, shape, kind, frame=None, fine=False, tone=None, soot=None, heat=None, turn=None):
        v = shape.v if frame is None else frame.to(shape.v); s.all.append(dict(v=np.asarray(v, float), f=shape.f, wear=shape.wear, sharp=shape.sharp, kind=KIND[kind], fine=fine, tone=luck.random() if tone is None else tone, soot=soot, heat=heat, uv=shape.uv)); return s
    def moved(s, m, t=(0, 0, 0)):
        for a in s.all: a['v'] = a['v'] @ np.array(m).T + V(*t)
        return s
