"""The shapes of places.py on flat ground, in plain clay, to judge a form within a minute: $PY tools/world/preview.py [bones] [stones] [arch] [needle]"""
import sys, math, time
from pathlib import Path
import numpy as np
from numba import njit
from PIL import Image
import places
out = Path(__file__).parent / '../../shots'; out.mkdir(exist_ok=True); h = np.zeros((1024, 1024)); t0 = time.time(); sun = np.array([.7636, .3275, .5563])


@njit(cache=True)
def paint(p, t, n, w, hh, buf, dep):
    for k in range(t.shape[0]):
        a, b, c = t[k]
        if p[a, 2] < .3 or p[b, 2] < .3 or p[c, 2] < .3: continue
        x0, y0, x1, y1, x2, y2 = p[a, 0], p[a, 1], p[b, 0], p[b, 1], p[c, 0], p[c, 1]; e = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(e) < 1e-9: continue
        for j in range(max(0, int(min(y0, y1, y2))), min(hh - 1, int(max(y0, y1, y2)) + 1) + 1):
            for i in range(max(0, int(min(x0, x1, x2))), min(w - 1, int(max(x0, x1, x2)) + 1) + 1):
                u = ((i - x0) * (y2 - y0) - (x2 - x0) * (j - y0)) / e; v = ((x1 - x0) * (j - y0) - (i - x0) * (y1 - y0)) / e
                if u < -.01 or v < -.01 or u + v > 1.01: continue
                d = p[a, 2] + u * (p[b, 2] - p[a, 2]) + v * (p[c, 2] - p[a, 2])
                if d < dep[j, i]: dep[j, i] = d; buf[j, i] = n[a] + u * (n[b] - n[a]) + v * (n[c] - n[a])


def look(shape, eye, at, name, fov=50, w=1280, hh=720):
    v, n, t = shape; g = 60.; v = np.vstack([v, [[at[0] + a * g, 0, at[2] + b * g] for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]]); m = len(v) - 4; t = np.vstack([t, [[m, m + 1, m + 2], [m, m + 2, m + 3]]]).astype(np.int64)
    shade = np.maximum(n @ sun, 0) * .85 + .22 + .12 * n[:, 1]; low = v[:-4, 1] < 0; shade[low] *= .8; shade = np.r_[shade, [.42] * 4]
    f = np.array(at, float) - eye; f /= np.linalg.norm(f); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f); q = v - eye; z = q @ f; s = hh / 2 / math.tan(fov * math.pi / 360)
    p = np.stack([w / 2 + q @ r / np.maximum(z, .01) * s, hh / 2 - q @ u / np.maximum(z, .01) * s, z], 1); near = z > .3
    # The ground is cut by hand: rows below the horizon.
    buf, dep = np.full((hh, w), .95), np.full((hh, w), 1e9); jj, ii = np.mgrid[0:hh, 0:w]; ray = f[1] + (hh / 2 - jj) / s * u[1] + (ii - w / 2) / s * r[1]; hit = ray < -1e-4; dep[hit] = -eye[1] / ray[hit]; buf[hit] = .42
    paint(p, t[:-2], shade, w, hh, buf, dep); Image.fromarray((np.clip(buf, 0, 1) ** .8 * 255).astype(np.uint8)).save(out / f'see_{name}.jpg', quality=88); print(name, 'drawn', round(time.time() - t0, 1), flush=True)


say = lambda *a: print(*a, flush=True); want = sys.argv[1:] or ['bones', 'stones', 'arch', 'needle']; V = lambda *a: np.array(a, float)
if 'bones' in want:
    b = places.bones(h, say); say('bones', len(b[2])); a = math.radians(-32); e, n = V(math.cos(a), 0, math.sin(a)), V(-math.sin(a), 0, math.cos(a)); c = V(places.BONES[0], 0, places.BONES[1]); to = lambda s, y, o: c + e * s + n * o + V(0, y, 0)
    look(b, to(23.5, 1.65, 6.5), to(17.5, .9, 0), 'skull_side'); look(b, to(27, 1.65, 2.6), to(17, .9, .2), 'skull_front'); look(b, to(12, 4, -13), to(8, 1.5, 0), 'bones', 60)
if 'stones' in want:
    b = places.standing(h, say); say('stones', len(b[2])); x, z = places.STONES
    look(b, V(x + 34, 1.65, z - 4), V(x, 4, z), 'stones', 60); look(b, V(x + 5, 1.65, z - 26), V(x, 5, z), 'stones_near', 65)
if 'arch' in want: b = places.arch(h, say); say('arch', len(b[2])); x, z = places.ARCH; look(b, V(x - 10, 1.65, z + 26), V(x, 5, z), 'arch', 60)
if 'needle' in want: b = places.needle(h, say); say('needle', len(b[2])); x, z = places.NEEDLE; look(b, V(x - 22, 1.65, z + 7), V(x, 8, z), 'needle', 60)
