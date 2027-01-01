# Where panels run through each other, the light map also holds what lies behind the joint, out in the daylight, and a thin white line shows inside.
# Finds those points and strips, pack.py leaves them out: uv run --with numpy --with trimesh --with embreex --with rtree tools/opening/seams.py
import os
import numpy as np, trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
WORK = os.path.expanduser('~/Dev/alien-valley-opening-work'); SIZE = 3072; DAY = ['window', 'hatch', 'sun']
PARTS = [np.load(f'{WORK}/out/{k}.npz') for k in ('cabin', 'ramp', 'panel')]; COUNT = [len(p['pos']) for p in PARTS]; START = np.cumsum([0] + COUNT[:-1])
P = np.concatenate([p['pos'] for p in PARTS]).astype(np.float64); U = np.concatenate([p['uvl'] for p in PARTS]).astype(np.float64) * SIZE - .5
I = np.concatenate([p['index'].reshape(-1, 3).astype(np.int64) + s for p, s in zip(PARTS, START)]); IN_CABIN = I[:, 0] < COUNT[0]
mesh = trimesh.Trimesh(P, I, process=False); rays = RayMeshIntersector(mesh)
cross = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); area = np.linalg.norm(cross, axis=1); N = cross / np.maximum(area, 1e-12)[:, None]
long = np.max([np.linalg.norm(P[I[:, i]] - P[I[:, i - 1]], axis=1) for i in range(3)], axis=0); THIN = area / np.maximum(long, 1e-9) < .012
day = [np.load(f'{WORK}/bake/{g}-calm.npy').astype(np.float64).reshape(SIZE, SIZE) for g in DAY]; sky = day[0] + day[1]
def points():                                                  # which place in the room each point of the map stands for
    place = np.zeros((SIZE, SIZE, 3), np.float32); owner = np.full((SIZE, SIZE), -1, np.int32); reach = np.full((SIZE, SIZE), -9., np.float32)
    for t in np.flatnonzero(IN_CABIN & (area > 1e-10)):
        a, b, c = U[I[t]]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, SIZE - 1), min(y1, SIZE - 1); det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9 or x1 < x0 or y1 < y0: continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det; w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det; u = 1 - v - w
        most = max(np.linalg.norm(b - a), np.linalg.norm(c - a), np.linalg.norm(c - b)); edge = np.minimum(np.minimum(u, v), w) * abs(det) / most      # how far inside of the triangle, in points of the map
        take = (edge > -1.1) & (edge > reach[y, x]); yy, xx = y[take], x[take]; k = np.clip(np.stack([u[take], v[take], w[take]], -1), 0, 1); k /= k.sum(1)[:, None]
        reach[yy, xx] = edge[take]; owner[yy, xx] = t; place[yy, xx] = k @ P[I[t]]
    return place, owner
place, owner = points(); y, x = np.nonzero(owner >= 0); t = owner[y, x]; at = place[y, x].astype(np.float64); n = N[t]
rng = np.random.default_rng(5); eyes = np.c_[rng.uniform(-1, 1.2, 400), rng.uniform(.15, 2, 400), rng.uniform(-2.5, 1.3, 400)]
first = rays.intersects_location(np.repeat(eyes, 64, 0), np.tile(trimesh.unitize(rng.normal(size=(64, 3))), (len(eyes), 1)), multiple_hits=False); hit = np.bincount(first[1] // 64, minlength=len(eyes)); eyes = eyes[hit > 40][:72]; print('places to look from', len(eyes), 'points', len(t))
seen = np.zeros(len(t), bool)
for eye in eyes:                                               # a point counts as inside when it is seen from anywhere in the room
    todo = np.flatnonzero(~seen); way = eye - at[todo]; far = np.linalg.norm(way, axis=1); way /= far[:, None]; ahead = np.einsum('ij,ij->i', way, n[todo]) > .02; todo, way, far = todo[ahead], way[ahead], far[ahead]
    o = at[todo] + n[todo] * .002; loc, ray, _ = rays.intersects_location(o, way, multiple_hits=False); d = np.full(len(todo), 1e9); d[ray] = np.linalg.norm(loc - o[ray], axis=1); seen[todo[d > far - .01]] = True
side = np.abs(n).argmax(1) * 2 + (np.take_along_axis(n, np.abs(n).argmax(1)[:, None], 1)[:, 0] > 0); cell = np.round(at / .12).astype(int); bright = sky[y, x]
key = lambda c, s: ((c[:, 0] + 64) * 128 + c[:, 1] + 64) * 128 * 8 + (c[:, 2] + 64) * 8 + s
gap = np.abs(at[:, 2] - .81); beside = (at[:, 0] > 1.5) & (n[:, 0] < -.9) & (gap > .42) & (gap < .645)                      # the strips of wall left and right of the hatch, half behind its ring
good = seen & ~THIN[t] & ~beside; order = np.argsort(key(cell[good], side[good]), kind='stable'); k = key(cell[good], side[good])[order]; b = bright[good][order]; keys, start = np.unique(k, return_index=True); mid = dict(zip(keys.tolist(), (float(np.median(b[i:j])) for i, j in zip(start, np.r_[start[1:], len(b)]))))
def around(i):                                                 # what the room's surfaces get near by, turned the same way
    c = cell[i]; found = [mid.get(int(q)) for q in key(c + np.array([(a, e, f) for a in (-1, 0, 1) for e in (-1, 0, 1) for f in (-1, 0, 1)]), side[i])]; found = [f for f in found if f is not None]
    return sorted(found)[int(.7 * (len(found) - 1))] if found else None
hidden = ~seen; out = np.zeros((SIZE, SIZE), bool); share = np.ones((SIZE, SIZE), np.float32); told = {}; floor = np.percentile(bright[good], 20)
def near(i):
    q = (*cell[i], side[i])
    if q not in told: told[q] = around(i)
    return told[q]
def mark(which, much):                                         # lit more than the room near by can explain
    for i in np.flatnonzero(which & (bright > floor)):
        e = near(i)
        if e is not None and bright[i] > e * much: out[y[i], x[i]] = True
mark(hidden | beside, 1.6); joint = int(out.sum()); strips = 0
for i in np.flatnonzero(THIN[t] & ~hidden & (bright > floor)):     # edges a point wide have no clean neighbour to take over from: they are dimmed instead
    e = near(i)
    if e is not None and bright[i] > e * 2.6: share[y[i], x[i]] = e / bright[i]; strips += 1
for _ in range(3):
    low = share.copy(); low[1:] = np.minimum(low[1:], share[:-1]); low[:-1] = np.minimum(low[:-1], share[1:]); low[:, 1:] = np.minimum(low[:, 1:], share[:, :-1]); low[:, :-1] = np.minimum(low[:, :-1], share[:, 1:]); share = np.where(owner < 0, low, share)
wide = out.copy()
for _ in range(3): wide[1:] |= wide[:-1]; wide[:-1] |= wide[1:]; wide[:, 1:] |= wide[:, :-1]; wide[:, :-1] |= wide[:, 1:]
mark(wide[y, x] & ~out[y, x], 1.35); lost = {'behind a joint': joint, 'thin strips': strips, 'along them': int(out.sum()) - joint}       # smoothing carried the daylight on for a point or two
rim = out.copy()
for _ in range(6): rim[1:] |= rim[:-1]; rim[:-1] |= rim[1:]; rim[:, 1:] |= rim[:, :-1]; rim[:, :-1] |= rim[:, 1:]
out |= rim & (owner < 0)                                       # the bake paints a margin round every island, here with the daylight
np.save(f'{WORK}/bake/outside.npy', out); np.save(f'{WORK}/bake/share.npy', share); print(dict(lost), 'hidden in all', int(hidden.sum()))
