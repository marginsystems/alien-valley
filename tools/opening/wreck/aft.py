# Behind the cabin: the frame with tanks and engine, the two nacelles, the legs, and what the fire left of the left side.
from hull import *

class Round:                                                    # a body turned about an axis, R(z) wide, as a skin for plates
    def __init__(s, R): s.R = R
    def out(s, p): a = np.arctan2(p[:, 1], p[:, 0]); d = (s.R(p[:, 2] + .004) - s.R(p[:, 2] - .004)) / .008; n = np.stack([np.cos(a), np.sin(a), -d], 1); return n / np.linalg.norm(n, axis=1)[:, None]
    def sheet(s, z0, z1, step=.055, n=60):
        zs = np.linspace(z0, z1, max(2, round((z1 - z0) / step)) + 1); a = np.arange(n) * 2 * math.pi / n; r = s.R(zs); v = np.stack([np.outer(r, np.cos(a)), np.outer(r, np.sin(a)), np.repeat(zs[:, None], n, 1)], -1).reshape(-1, 3)
        return Sheet(v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(zs) - 1) for i in range(n)])
X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
ONZ = lambda x, y, z: Frame((x, y, z), X, Y)                     # lathe with its axis along the ship

def crumple(s, much, scale=5., seed=0, keep=None):             # bends a finished shape as if it had hit something
    k = 1 if keep is None else keep(s.v); d = np.stack([noise3(s.v, scale, seed), noise3(s.v, scale, seed + 11), noise3(s.v, scale, seed + 23)], 1) + .4 * np.stack([noise3(s.v, scale * 2.7, seed + 31), noise3(s.v, scale * 2.7, seed + 41), noise3(s.v, scale * 2.7, seed + 53)], 1)
    s.v = s.v + d * much * (k if np.isscalar(k) else k[:, None]); return s

def torn(w, h, seed, jag=.05, curl=.16, back=.012, holes=True, arch=0., step=.028, open_=(1, 1, 1, 1)):
    # A piece of the hull's skin, ripped: its outline in teeth, its rim curled up, thick enough to show its edge.
    r = random.Random(seed); nx, ny = max(6, int(w / step)), max(6, int(h / step)); X_, Y_ = np.meshgrid(np.linspace(-.5, .5, nx + 1), np.linspace(-.5, .5, ny + 1)); x, y = X_.ravel(), Y_.ravel()
    s1, s2 = seed * 1.7, seed * 2.9; teeth = lambda t, k: jag * (np.abs(noise2(t * 7 + s1, np.full_like(t, k * 3.1), seed)) * 1.1 + np.abs(noise2(t * 19 + s2, np.full_like(t, k * 5.3), seed + 1)) * .5)
    L, R, D, U = (teeth(y, 1) * open_[0], teeth(y, 2) * open_[1], teeth(x, 3) * open_[2], teeth(x, 4) * open_[3])
    px = (-.5 * w + L) + (x + .5) * (w - L - R); py = (-.5 * h + D) + (y + .5) * (h - D - U)
    dist = np.stack([np.where(open_[0], (x + .5) * w, 9), np.where(open_[1], (.5 - x) * w, 9), np.where(open_[2], (y + .5) * h, 9), np.where(open_[3], (.5 - y) * h, 9)]).min(0)
    lift = curl * np.exp(-dist / .045) * (.35 + .9 * np.abs(noise2(px * 6 + s2, py * 6, seed + 2))) * (np.sign(noise2(px * 2.1 + s1, py * 2.1, seed + 7) + .35)); pz = lift + arch * (1 - (2 * x) ** 2) + .035 * noise2(px * 2.3 + s1, py * 2.3, seed + 3) + .012 * noise2(px * 7, py * 7 + s2, seed + 4)
    shrink = 1 - .35 * np.clip(np.abs(lift) / .12, 0, 1); px, py = px * (.9 + .1 * shrink), py * (.9 + .1 * shrink); a = np.stack([px, py, pz], 1); n = nx + 1; f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(ny) for i in range(nx)]
    if holes:
        c = [(r.uniform(-.3, .3) * w, r.uniform(-.3, .3) * h, r.uniform(.02, .05) * min(w, h) * 2) for _ in range(r.randint(0, 2))]; mid = np.array([a[list(q)].mean(0) for q in f]); keep = np.ones(len(f), bool)
        for cx, cy, cr in c: keep &= np.hypot(mid[:, 0] - cx, mid[:, 1] - cy) > cr * (1 + .4 * noise2(mid[:, 0] * 30, mid[:, 1] * 30, seed))
        f = [q for q, k in zip(f, keep) if k]
    m = np.zeros_like(a)
    for q in f: g = np.cross(a[q[1]] - a[q[0]], a[q[3]] - a[q[0]]); m[list(q)] += g
    m /= np.maximum(1e-9, np.linalg.norm(m, axis=1))[:, None]; count = {}
    for q in f:
        for i in range(4): count[(q[i], q[(i + 1) % 4])] = 1
    rim = [(p, q) for p, q in count if (q, p) not in count]; k = len(a); edge = np.zeros(k); edge[[i for e in rim for i in e]] = 1
    front = Shape(np.vstack([a, a - m * back]), f + [(q, p, p + k, q + k) for p, q in rim], None, np.r_[np.maximum(edge, np.clip(1 - dist / .03, 0, 1) * .7), edge], 60); rear = Shape(a - m * back, [q[::-1] for q in f], None, edge, 60)
    return front, rear
def rag(out, f, w, h, seed, kind='white', **k): a, b = torn(w, h, seed, **k); out.add(a, kind, f); out.add(b, 'under', f)

def bulkhead(out, bolts, z, back):                              # the wall between cabin and frame, and its ring
    pass

def aft(out, bolts):
    st = [((0, .8, z), 0.) for z in np.r_[np.linspace(F0 + .005, F1, 11), np.arange(F1 - .07, -6.31, -.07)]][::-1]; base = grid(AFT, st, 132); burnt = lambda c: (c[:, 0] > .5) & (c[:, 2] < -3.72) & (c[:, 2] > -5.28) & (c[:, 1] > .10) & (c[:, 1] < 1.42)
    P = np.array(base.v); n = AFT.out(P); u = grid(AFT, [((0, .8, z), 0.) for z in (-6.30, -5.9, -5.5, -5.28, -4.9, -4.5, -4.1, -3.72, -3.42, -3.26, -3.1, -2.95, -2.81)], 72); P = np.array(u.v); u.v = [tuple(q) for q in P - AFT.out(P) * .026]; u.drop(burnt); out.add(Shape(np.array(u.v), u.f, None, None, 80), 'under')
    out.add(Shape(np.array(u.v) - AFT.out(np.array(u.v)) * .012, [q[::-1] for q in u.f], None, None, 80), 'char', soot=.55)    # the same wall from inside, seen through the hole
    s = base
    for z in (-3.42, -4.36, -5.32): s.cut((0, 0, z), (0, 0, 1))
    for y in (.10, 1.42): s.cut((0, y, 0), (0, 1, 0), lambda c: np.abs(c[:, 0]) > .8)
    for z in (-3.72, -5.28): s.cut((0, 0, z), (0, 0, 1), lambda c: (c[:, 0] > .8) & (c[:, 1] > .1) & (c[:, 1] < 1.42))
    for x in (-.52, .52): s.cut((x, 0, 0), (1, 0, 0), lambda c: c[:, 1] > 1.4)
    s.cut((0, .76, 0), (0, 1, 0), lambda c: (c[:, 0] < -.8) & (c[:, 2] < F1)); s.cut((0, 0, 0), (1, 0, 0), lambda c: (c[:, 1] < .1) & (c[:, 2] < F1))
    s.drop(burnt); s.name(lambda c: [(z > F1, sum(z > q for q in (-4.36, -5.32)), 'top' if y > 1.42 else 'low' if y < .1 else 'side', (x > -.52) + (x > .52) if y > 1.42 else x > 0, y > .76 and x < 0 and z < F1 and y < 1.42) for x, y, z in c]); g = {}
    for f, i in zip(s.f, s.id): g.setdefault(i, []).append(f)
    for k, (i, fs) in enumerate(sorted(g.items(), key=str)):
        kind = 'orange' if i[2] == 'side' and i[1] == 0 and not i[0] else 'graphite' if i[2] == 'low' else 'foil' if i[2] == 'top' and i[1] == 1 and not i[0] else 'white'; q = plate(s.v, fs, AFT, .001 + (k % 2) * .003, puff=.002, wave=.004 if kind != 'foil' else .02, seed=k + 50); out.add(q, kind); bolts.append(('rivet', rivets(q, .088), .0052))
    for z, w in ((F1 - .02, .035), (-5.34, .028)):
        t = grid(AFT, [((0, .8, q), 0.) for q in (z - w, z, z + w)], 132); t.drop(lambda c: burnt(c)); q = plate(t.v, t.f, AFT, .011, gap=0, edge=.004, deep=.02); out.add(q, 'graphite')
    # The radiator on top, louvres and lids on the good side.
    for z in (-4.84,): louvres(out, Frame((0, 2.035, z), X, -Z), .86, .80, 16, 'metal')
    for y, z, w, h in ((1.10, -4.0, .30, .36), (.42, -4.84, .44, .30)): hatch(out, bolts, Frame((-1.152, y, z), Z, Y), w, h)
    # The hole on the left, where the engine tore off: ribs, two tanks, pipes, everything burnt.
    for z in (-3.74, -4.24, -4.76, -5.26): out.add(crumple(sweep(corners([(1.10, .10, z), (1.10, .76, z + .02), (1.10, 1.42, z)], .05), [(-.022, -.045), (-.022, .045), (.022, .045), (.022, .036), (-.010, .036), (-.010, -.036), (.022, -.036), (.022, -.045)], up=X, sharp=30), .035 if z > -5 and z < -4 else .008, 3., int(-z * 10)), 'char', soot=1.)
    for y in (.10, .55, 1.42): out.add(crumple(tube([(1.08, y, q) for q in np.linspace(-3.70, -5.30, 16)], .022, 8), .03, 2.6, int(y * 9)), 'char', soot=.9)
    ball = lambda r, k=24: lathe([(max(1e-5, r * math.cos(a)), r * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 15)], k)
    out.add(crumple(ball(.40), .02, 4., 3), 'tank', ONZ(.52, .74, -4.10), soot=.8); out.add(crumple(ball(.40), .05, 3., 8), 'tank', ONZ(.50, .80, -4.92), soot=.9); [out.add(lathe([(.405, -.02), (.415, -.02), (.415, .02), (.405, .02)], 30), 'metal', Frame((.51, .77, z), X, Z), soot=.8) for z in (-4.10, -4.92)]
    out.add(Shape([(.02, .1, -3.6), (.02, 1.5, -3.6), (.02, 1.5, -5.4), (.02, .1, -5.4)], [(0, 1, 2, 3)][::1]), 'char', soot=1.); out.add(Shape([(.0, .11, -3.6), (1.1, .11, -3.6), (1.1, .11, -5.4), (.0, .11, -5.4)], [(0, 1, 2, 3)]), 'char', soot=1.)
    out.add(Shape([(0, .1, -3.58), (1.12, .1, -3.58), (1.12, 1.5, -3.58), (0, 1.5, -3.58)], [(3, 2, 1, 0)]), 'char', soot=1.); out.add(Shape([(0, .1, -5.40), (1.12, .1, -5.40), (1.12, 1.5, -5.40), (0, 1.5, -5.40)], [(0, 1, 2, 3)]), 'char', soot=1.); out.add(Shape([(0, 1.5, -3.58), (1.12, 1.5, -3.58), (1.12, 1.5, -5.4), (0, 1.5, -5.4)], [(3, 2, 1, 0)]), 'char', soot=1.)
    r = random.Random(4)
    for i in range(9): y, z = r.uniform(.3, 1.3), r.uniform(-5.1, -3.9); d = r.uniform(.25, .65); out.add(tube(curve([(.75, y, z + .1), (1.0, y + r.uniform(-.1, .1), z), (1.15 + d * .5, y - .02 - d * .1, z + r.uniform(-.2, .2)), (1.2 + d, y - d * .7, z + r.uniform(-.35, .35))], .035), r.choice((.007, .009, .014)), 8), 'rubber' if i % 3 else 'copper', soot=.7)
    for i, (y, z, d) in enumerate(((.50, -4.45, .34), (.94, -4.62, .26), (1.16, -4.18, .42))): p = corners([(.70, y, z), (1.16, y, z), (1.16 + d * .6, y + .06 * (i - 1), z + .05), (1.18 + d, y - .10, z + .12)], .06); out.add(tube(p, .034, 14, caps=False), 'metal', soot=.75, heat=.6); out.add(tube(p, .029, 12, caps=False), 'under'); out.add(lathe([(.034, -.02), (.052, -.018), (.052, .018), (.034, .02)], 14), 'metal', Frame((1.15, y, z), Y, Z), soot=.6)
    # The stump of the pylon and the skin around the hole, peeled outwards.
    for q, (y, z, w, h, a, l) in enumerate(((1.45, -4.40, 1.30, .42, 0, .95), (.08, -4.62, 1.10, .36, math.pi, .9), (.80, -3.66, .95, .34, -math.pi / 2, 1.0), (.62, -5.34, .80, .30, math.pi / 2, .8))): f = Frame((1.15, y, z), Z * -1, Y).on(0, 0, 0, a); rag(out, f.on(0, .02, .0, 0, -l).on(0, -h * .36, 0), w, h, 21 + q, 'white' if q != 1 else 'graphite', jag=.13, curl=.10, open_=(1, 1, 1, 0))
    for k, (z, y) in enumerate(((-4.05, .74), (-4.95, .74))): out.add(crumple(sweep([(1.02, y, z), (1.28, y - .01, z), (1.44, y - .05, z + .04), (1.58, y - .13, z + .09)], [(-.05, -.09), (-.05, .09), (.05, .09), (.05, .07), (-.03, .07), (-.03, -.07), (.05, -.07), (.05, -.09)], up=Y, sharp=30), .035, 5., k), 'char', soot=.85)
    # The end: a wall with a blanket, small tanks, and the big nozzle.
    a = np.linspace(0, 2 * math.pi, 72, endpoint=False); o = AFT.hit(np.tile(V(0, .8, -6.2), (72, 1)), np.stack([np.cos(a), np.sin(a), a * 0], 1)); o = [(-x * 1.012, (y - .8) * 1.012 + .8) for x, y, _ in o[::-1]]; out.add(prism(o, .05, .008, 2, .05), 'graphite', Frame((0, 0, -6.285), -X, Y)); bolts.append(('metal', [(V(-o[i][0] * .965, (o[i][1] - .8) * .965 + .8, -6.335), V(0, 0, -1)) for i in range(0, 72, 2)], .008))
    a, b = torn(1.70, 1.60, 77, jag=.0, curl=.0, holes=False, step=.035, arch=.03); a.v[:, 2] += .012 * noise3(a.v, 14., 2) + .006 * noise3(a.v, 31., 6); out.add(a, 'foil', Frame((0, .74, -6.365), -X, Y))
    q = Frame((0, .74, -6.30), X, Y, V(0, 0, -1)); q = Frame((0, .74, -6.30), -X, Y)
    R = [(.17, .0), (.17, .10), (.13, .16), (.12, .22), (.15, .30), (.24, .45), (.34, .62), (.43, .80), (.50, .98), (.535, 1.10)]; prof = [(np.interp(t, [h for _, h in R], [r_ for r_, _ in R]), t) for t in np.linspace(0, 1.10, 26)]
    bell = lathe(prof + [(.548, 1.112), (.548, 1.128), (.532, 1.130)] + [(r_ - .016, h) for r_, h in prof[:7:-1]], 56); bell.f = bell.f[:-1]; bell.v += 0; out.add(crumple(bell, .03, 1.6, 9, lambda v: smooth(.5, 1.1, v[:, 2])), 'metal', q, heat=1., soot=.35); out.add(lathe([(.12, .30), (.0001, .29)], 24), 'char', q)
    for h, r_ in ((.44, .245), (.72, .40), (.95, .495)): out.add(crumple(hoop([(r_ - .004, h - .016), (r_ + .014, h - .010), (r_ + .014, h + .010), (r_ - .004 + .012, h + .016)], 56), .03, 1.6, 9, lambda v: smooth(.5, 1.1, v[:, 2])), 'metal', q, heat=.8)
    for i in range(4): a = math.pi / 4 + i * math.pi / 2; p0, p1 = q.to((.52 * math.cos(a), .52 * math.sin(a), .02))[0], q.to((.26 * math.cos(a), .26 * math.sin(a), .46))[0]; out.add(tube([p0, p1], .017, 10), 'metal'); out.add(tube([p0, p0 + (p1 - p0) * .55], .026, 12), 'graphite'); out.add(lathe([(.045, 0), (.045, .03), (.03, .045)], 14), 'metal', Frame(p0, -X, Y))
    for i, (x, y) in enumerate(((.74, 1.42), (-.74, 1.42), (.74, .10), (-.74, .10))): out.add(ball(.19, 24), 'tank' if i % 2 else 'foil', q.on(x, y - .74, .12)); out.add(tube(corners([q.to((x, y - .74, .30))[0], q.to((x * .7, (y - .74) * .7, .34))[0], q.to((x * .3, (y - .74) * .3, .16))[0]], .06), .011, 8), 'metal')
    for s_ in (1, -1): quad(out, on_skin(AFT, (s_ * .96, 1.84, -5.86)), k=.9)
    out.add(crumple(tube(corners([(-.9, 2.06, -3.5), (-.9, 2.06, -6.1)], .1), .018, 8), .004, 3.), 'metal'); [out.add(box(.06, .02, .035, .004), 'metal', Frame((-.9, 2.02, z), X, -Z)) for z in np.arange(-3.7, -6.1, -.55)]

def nacelle(out, bolts, wreck=False):                            # an engine in its cowl, its nose at +z, its pylon at +x; origin in its middle
    R = lambda z: np.interp(z, [-1.30, -1.0, -.4, .4, 1.0, 1.25, 1.36], [.425, .475, .505, .51, .485, .435, .395]); c = Round(R); s = c.sheet(-1.18, 1.22); r = random.Random(5); lost = {(0, 3), (0, 2), (1, 3), (0, 1)} if wreck else set()
    if wreck: d = lambda p, n: -n * (.10 * np.exp(-((p - V(-.35, -.25, .9)) ** 2).sum(1) / .10) + .07 * np.exp(-((p - V(.2, -.45, -.2)) ** 2).sum(1) / .12) + .02 * noise3(p, 4., 2))[:, None]
    else: d = None
    for z in (-.42, .52): s.cut((0, 0, z), (0, 0, 1))
    A = [math.radians(a) for a in (28, 118, 208, 298)]
    for a in A[:2]: s.cut((0, 0, 0), (-math.sin(a), math.cos(a), 0))
    s.name(lambda q: [(int(z > -.42) + int(z > .52), int(((math.degrees(math.atan2(y, x)) - 28) % 360) // 90)) for x, y, z in q]); g = {}
    for f, i in zip(s.f, s.id): g.setdefault(i, []).append(f)
    u = c.sheet(-1.18, 1.22, .15, 40); p = np.array(u.v); u.v = [tuple(q) for q in p - c.out(p) * .022]
    if wreck: u.drop(lambda q: q[:, 2] < .3)
    out.add(Shape(np.array(u.v), u.f, None, None, 80), 'under')
    for k, (i, fs) in enumerate(sorted(g.items())):
        if i in lost: continue
        q = plate(s.v, fs, c, .001 + .003 * (k % 2), puff=.002, wave=.003, seed=k + 90, dent=d); out.add(q, 'orange' if i[0] == 2 else 'white', tone=.5, soot=(.95 if i[0] == 0 else .45 if i[0] == 1 else .1) if wreck else None); bolts.append(('rivet', rivets(q, .09), .005))
    lip = lathe([(R(1.22) - .012, 1.205), (R(1.22) + .004, 1.23), (R(1.27) + .006, 1.29), (.395, 1.365), (.365, 1.39), (.335, 1.375), (.318, 1.32), (.312, 1.20), (.30, .98)], 56); lip.f = lip.f[:-1]
    if wreck: crumple(lip, .09, 2.2, 5, lambda v: smooth(.1, -.4, v[:, 0] + v[:, 1] * .6))
    out.add(lip, 'metal', heat=.2); out.add(lathe([(.30, 1.0), (.0001, .99)], 40), 'char'); out.add(lathe([(.12, .98), (.115, 1.04), (.085, 1.12), (.04, 1.18), (0, 1.195)], 28), 'graphite')
    for i in range(18): a = i * 2 * math.pi / 18; out.add(crumple(sweep([V(math.cos(a), math.sin(a), 0) * q + V(0, 0, 1.05) for q in (.10, .20, .308)], [(-.028, -.012), (0, .001), (.028, .016), (0, .004)], up=Z, sharp=50, caps=False), .02 if wreck else 0, 6., i), 'metal', heat=.3)
    q = Frame((0, 0, -1.16), -X, Y); R2 = [(.40, 0), (.405, .10), (.375, .20), (.345, .30), (.33, .40), (.335, .44)]; prof = [(np.interp(t, [h for _, h in R2], [r_ for r_, _ in R2]), t) for t in np.linspace(0, .44, 12)]; b = lathe(prof + [(.328, .445)] + [(r_ - .014, h) for r_, h in prof[::-1]], 48); b.f = b.f[:-1]
    if wreck: crumple(b, .12, 1.8, 15, lambda v: smooth(.0, .4, v[:, 2]))
    out.add(b, 'metal', q, heat=1., soot=.5); out.add(lathe([(.39, .02), (.0001, .01)], 32), 'char', q); out.add(lathe([(.17, .0), (.165, .16), (.12, .34), (.05, .47), (0, .49)], 28), 'metal', q, heat=1., soot=.4)
    for i in range(12): a = i * math.pi / 6; out.add(box(.012, .20, .05, .003), 'metal', q.on(math.cos(a) * .392, math.sin(a) * .392, .02, a + math.pi / 2, 0) if False else Frame(q.to((math.cos(a) * .40, math.sin(a) * .40, .10))[0], q.way((-math.sin(a), math.cos(a), 0)), q.way((0, 0, 1))), heat=.7)
    for y in (.30, -.30): out.add(ring(.34, .16, .05, .016, .006, .002, 5, 2), 'graphite', on_round(c, math.radians(90 if y > 0 else -90) + .35, .05)); out.add(box(.33, .15, .006, .002, 1, r=.045), 'white', on_round(c, math.radians(90 if y > 0 else -90) + .35, .05))
    if not wreck:
        w = [(.60 * math.cos(a) * (1 if math.cos(a) > 0 else 1.25), .115 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)]; out.add(sweep([(.40, .0, -.05), (.52, .0, -.05), (.64, .0, -.05)], [(b_, a_) for a_, b_ in w[::-1]], up=Y, caps=False, sharp=50), 'graphite', tone=.4)
        return
    # Inside: the engine itself, its pipes, what is left of its mounting, all of it black.
    core = lathe([(.18, -1.0), (.24, -.92), (.26, -.6), (.24, -.55), (.24, -.30), (.29, -.26), (.29, -.12), (.25, -.08), (.25, .25), (.30, .30), (.30, .42), (.20, .5)], 40); out.add(core, 'char', tone=.6, soot=.8, heat=.5)
    for z in (-.86, -.58, -.28, -.10, .30): out.add(lathe([(.25, z - .012), (.315, z - .012), (.315, z + .012), (.25, z + .012)], 40), 'metal', soot=.75, heat=.7)
    for i in range(20):
        a = r.uniform(0, 2 * math.pi); a2 = a + r.uniform(-.9, .9); z0, z1 = r.uniform(-.95, -.4), r.uniform(-.2, .4); m = [V(math.cos(q_) * r_, math.sin(q_) * r_, z_) for q_, r_, z_ in ((a, .27, z0), (a, .345, z0 + .05), (a2, .35, z1 - .05), (a2, .28, z1))]; out.add(tube(corners(m, .05), r.choice((.008, .011, .017)), 8), r.choice(('metal', 'copper', 'rubber', 'metal')), soot=.7, heat=.5)
    for i in range(12): a = r.uniform(-.7, .9); z = r.uniform(-.7, .3); p = V(math.cos(a) * .3, math.sin(a) * .3, z); e = p + V(r.uniform(.25, .6), r.uniform(-.25, .3), r.uniform(-.3, .3)); out.add(tube(curve([p, p + V(.12, .02, 0), (p + e) / 2 + V(0, .08, 0), e], .035), r.choice((.007, .009, .012)), 7), 'rubber' if i % 4 else 'copper', soot=.6)
    for q_, (a, z, w, h, l) in enumerate(((2.0, -.55, .55, .34, .7), (4.9, -.62, .60, .30, .8), (5.9, -.30, .42, .30, 1.0), (.95, .10, .50, .28, .6))): f = on_round(c, a, z); rag(out, f.on(0, 0, .02, .3 * q_, -l), w, h, 41 + q_, jag=.12, curl=.11)
    for k, z in enumerate((-.38, .30)): out.add(crumple(sweep([(.28, 0, z), (.50, .01, z), (.66, .05, z - .03), (.80, .13, z - .08)], [(-.05, -.09), (-.05, .09), (.05, .09), (.05, .07), (-.03, .07), (-.03, -.07), (.05, -.07), (.05, -.09)], up=Y, sharp=30), .04, 5., k + 3), 'char', soot=.8)
def on_round(c, a, z): r = float(c.R(np.array([z]))[0]); p = V(r * math.cos(a), r * math.sin(a), z); n = c.out(p[None])[0]; u = V(-math.sin(a), math.cos(a), 0); return Frame(p, u, np.cross(n, u))

def foot(out, f, k=1.):                                          # the pad of a leg, its middle on the ground, n away from it
    out.add(lathe([(.05, .02), (.24, .0), (.262, .014), (.262, .030), (.235, .046), (.13, .075), (.075, .11), (.062, .10), (0, .09)], 32), 'metal', f, tone=.4, soot=.1); out.add(lathe([(max(1e-5, .058 * math.cos(a)), .13 + .058 * math.sin(a)) for a in np.linspace(-1.2, math.pi / 2, 9)], 18), 'metal', f); [out.add(box(.012, .15, .055, .004), 'metal', f.on(.14 * math.cos(a), .14 * math.sin(a), .038, a + math.pi / 2)) for a in np.arange(6) * math.pi / 3]
def strut(out, a, b, r=.045, share=.55, kind='graphite'):       # a sleeve with a polished rod in it
    a, b = V(*a), V(*b); m = a + (b - a) * share; w = unit(b - a); out.add(tube([a, m], r, 18), kind, tone=.5); out.add(tube([a + (b - a) * .1, b], r * .62, 16), 'metal', tone=.9); q = Frame(m, unit(np.cross(w, Y + V(.1, 0, .05))), np.cross(w, unit(np.cross(w, Y + V(.1, 0, .05))))); out.add(lathe([(r * 1.22, -.05), (r * 1.22, .0), (r * .8, .015)], 18), 'metal', q); q.at = a + (b - a) * .04; out.add(lathe([(r * 1.25, -.02), (r * 1.25, .03), (r, .04)], 18), 'metal', q)
def legs(out, bolts, soil):
    # The right one behind still carries the tail, bent; the right one in front was swept aside; the left ones are a stump and gone.
    p = V(-1.62, 0, -5.55); p[1] = soil(p[0], p[2]) - .03; k = p + V(.0, .13, 0); knee = V(-1.36, -.42, -5.30); strut(out, (-1.02, -.18, -5.05), knee, .055, .7); strut(out, knee, k, .045, .3); out.add(lathe([(max(1e-5, .075 * math.cos(a)), .075 * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 11)], 18), 'metal', ONZ(*knee)); strut(out, (-.95, -.50, -4.45), knee, .026, .6); strut(out, (-.95, -.50, -5.95), knee, .026, .5); foot(out, Frame(p, unit(V(1, .05, .12)), unit(V(.05, .16, -1))))
    a, b = V(-1.62, -.36, 1.05), V(-2.35, 0, .35); b[1] = soil(b[0], b[2]) + .10; c = V(-3.02, 0, .10); c[1] = soil(c[0], c[2]) + .05; strut(out, a, b, .05, .75); out.add(crumple(tube(curve([b, (b + c) / 2 + V(.02, .05, .05), c], .04), .030, 14), .01, 8.), 'metal'); foot(out, Frame(c + V(-.10, .10, 0), unit(V(.2, .85, .3)), unit(V(.1, -.25, .95))))
    a = V(1.02, -.20, -5.05); strut(out, a, a + V(.22, -.18, -.18), .055, .8); out.add(box(.20, .20, .10, .015), 'metal', Frame((1.02, -.18, -5.05), Z * -1, Y)); out.add(box(.20, .20, .10, .015), 'metal', Frame((-1.02, -.18, -5.05), Z, Y))
