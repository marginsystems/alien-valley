# The ship WREN from outside, as shapes. Read by make.py. Measures come from src/opening/plan.ts.
import json, subprocess
from kit import *

PLAN = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import('%s').then(p => console.log(JSON.stringify(p)))" % os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../src/opening/plan.ts'))], capture_output=True, text=True, check=True).stdout)
PANES = {k: v for k, v in PLAN['PANES'].items() if k != 'side'}; WINDOWS = PLAN['PANES']['side']; DOOR, ROOM, SHIP = PLAN['DOOR'], PLAN['ROOM'], PLAN['SHIP']

side = lambda x, y, z, d: [((x, y, z), d), ((-x, y, z), d)]
BODY = Skin(side(1, 0, 0, 2.0) + side(.092, -.996, 0, .797) + side(.651, -.759, 0, 1.362) + side(.735, .678, 0, 2.600) + side(.112, .9937, 0, 2.600)
            + [((0, .5767, .8170), 2.805), ((0, -.35, .937), 3.02), ((0, -.80, .60), 2.11)] + side(.697, .447, .5595, 2.592) + side(.6, -.12, .79, 3.03) + side(.45, -.72, .53, 2.42), .075)
F0, F1 = -2.80, -3.42
both = lambda x, y, d: [((x, y), d), ((-x, y), d)]
AFT = Loft(both(1, 0, 2.0) + both(.092, -.996, .797) + both(.651, -.759, 1.362) + both(.735, .678, 2.600) + both(.112, .9937, 2.600), both(1, 0, 1.15) + both(.02, -1, .62) + both(.7071, -.7071, .98) + both(.7071, .7071, 1.92) + both(.02, 1, 2.02), F0, F1, .06)

def grid(skin, stations, n):                                   # stations: (origin, tilt to the front) from back to front
    a = np.arange(n) * 2 * math.pi / n + .5 * math.pi / n; v = []
    for o, t in stations: d = np.stack([np.cos(a) * math.cos(t), np.sin(a) * math.cos(t), np.full(n, math.sin(t))], 1); v.append(skin.hit(np.tile(V(*o), (n, 1)), d))
    f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(stations) - 1) for i in range(n)]
    return Sheet(np.vstack(v), [x[::-1] if False else x for x in f])
smooth = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))

# Where it was bent when it came down: metres the skin goes in, and which way.
def dent(p, n):
    x, y, z = p.T; out = np.zeros_like(p)
    for c, r, d in (((.55, -.10, 3.2), .55, .11), ((-.75, .30, 2.95), .34, .05), ((-1.98, .10, -1.35), .38, .05), ((1.98, .28, -2.2), .30, .035), ((-1.6, 2.1, -1.9), .30, .03), ((-1.98, .35, 1.75), .30, .04), ((1.4, -.45, 1.9), .6, .06)):
        q = np.exp(-(((p - V(*c)) ** 2).sum(1)) / (r * r) * 2.2); out -= n * (q * d * (1 + .5 * noise3(p, 7., 3)))[:, None]
        out += n * (d * .16 * np.exp(-((np.linalg.norm(p - V(*c), axis=1) - r * 1.05) / (r * .22)) ** 2))[:, None]    # a rim stands up around it
    room = sum(h * np.exp(-((p - V(s_ * x0, y0, z0)) ** 2).sum(1) / r ** 2) for s_ in (-1, 1) for x0, y0, z0, r, h in ((1.57, 1.53, 1.50, .17, .066), (1.60, .92, 1.97, .11, .045)))
    return out + n * room[:, None]                              # the cabin's wall comes this far out beside the panes
bent = lambda s: s                                              # small parts stay as they are

def polyframe(points, out, wide=.045, low=-.004, high=.088, b=.006):   # a frame round a pane: its inner edge is the pane's
    p = [V(*q) for q in points]; m = sum(p) / len(p); n = unit(sum(np.cross(p[i] - m, p[(i + 1) % len(p)] - m) for i in range(len(p))))
    if np.dot(n, out) < 0: p = p[::-1]; n = -n
    k = len(p); w = []
    for i in range(k): e, g = unit(p[i] - p[i - 1]), unit(p[(i + 1) % k] - p[i]); a, c = np.cross(e, n), np.cross(g, n); s = unit(a + c); w.append(s / max(.3, np.dot(s, a)))
    prof = [(0, low, .5), (0, high - b, 1), (b * .3, high - b * .3, 1), (b, high, .7), (wide - b, high, .7), (wide - b * .3, high - b * .3, 1), (wide, high - b, 1), (wide + .004, low - .03, 0)]
    v = [q + s * t + n * h for t, h, _ in prof for q, s in zip(p, w)]; wear = [c for _, _, c in prof for _ in p]
    f = [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i) for j in range(len(prof) - 1) for i in range(k)]
    return faced(Shape(np.array(v), f, None, wear, 40), n), p, w, n

def body(out, bolts):
    st = [((0, .85 - .70 * smooth(-.9, 1.0, z), z), 0.) for z in np.arange(F0, 1.001, .0633)] + [((0, .15, 1.0), t) for t in np.linspace(0, math.radians(86), 58)[1:]]
    base = grid(BODY, st, 176)
    # Holes for the panes, the hatch and the windows: straight cuts just under their frames, in the skin and in the coarser shell under it.
    frames = {k: polyframe(q, V(0, .5, .8) if k == 'front' else V(.7 if k == 'left' else -.7, .45, .56)) for k, q in PANES.items()}; sheet = base
    shell = grid(BODY, st[::2] + [st[-1]] if len(st) % 2 == 0 else st[::2], 80)
    for k, (s, p, w, nn) in frames.items():
        q = [a + b * .034 for a, b in zip(p, w)]; m = sum(q) / 4; near = lambda c, m=m: ((c - m) ** 2).sum(1) < 1.7
        edges = [(q[i], np.cross(q[(i + 1) % 4] - q[i], nn)) for i in range(4)]
        for t in (sheet, shell):
            for a, e in edges: t.cut(a, e, near)
            t.drop(lambda c: near(c) & np.all([((c - a) @ unit(e)) < 0 for a, e in edges], axis=0) & (np.abs((c - m) @ nn) < .5))
        out.add(s, 'graphite', tone=.3)
        for i in range(4):                                     # screws along the frame, on its broad side
            a, b = p[i] + w[i] * .024, p[(i + 1) % 4] + w[(i + 1) % 4] * .024; c = max(2, round(np.linalg.norm(b - a) / .085)); bolts.append(('metal', [(a + (b - a) * (j + .5) / c + nn * .088, nn) for j in range(c)], .0062))
    for sx, z0, z1, y0, y1, slant in [(1, .81 - .60, .81 + .60, -.10, 2.06, 9)] + [(w['side'], w['z'] - .282, w['z'] + .282, w['y'] - .222, w['y'] + .222, .415) for w in WINDOWS]:    # slant: the round frame does not cover a square corner
        only = lambda c: (c[:, 0] * sx > 1.15) & (c[:, 2] > z0 - .4) & (c[:, 2] < z1 + .4); mz, my = (z0 + z1) / 2, (y0 + y1) / 2
        for t in (sheet, shell):
            for a, e in (((0, 0, z0), (0, 0, 1)), ((0, 0, z1), (0, 0, 1)), ((0, y0, 0), (0, 1, 0)), ((0, y1, 0), (0, 1, 0))): t.cut(a, e, only)
            if slant < 1: [t.cut((0, my + a * slant, mz), (0, a, b), lambda c: only(c) & (c[:, 2] > z0) & (c[:, 2] < z1) & (c[:, 1] > y0) & (c[:, 1] < y1)) for a in (-1, 1) for b in (-1, 1)]
            t.drop(lambda c: only(c) & (c[:, 2] > z0) & (c[:, 2] < z1) & (c[:, 1] > y0) & (c[:, 1] < y1) & (np.abs(c[:, 2] - mz) + np.abs(c[:, 1] - my) < slant))
    P = np.array(shell.v); n = BODY.out(P); out.add(Shape(P - n * .024 + dent(P, n) * 1.15, list(shell.f), None, None, 80), 'under')
    # Where the plates meet.
    CH, SH, NB = -.02, 1.63, .735
    Zs = {1: [-1.86, -.93, .13, 1.47], -1: [-1.86, -.93, .33, 1.29]}; ZR = [-2.06, -.93, .20, 1.22]
    lower = lambda c: c[:, 1] < CH; nose = lambda c: c[:, 2] > np.where(c[:, 0] > 0, 1.47, 1.29); wall = lambda c, s=0: (c[:, 1] >= CH) & (c[:, 1] < SH) & ((c[:, 0] * s > 0) if s else True); roof = lambda c: c[:, 1] >= SH
    sheet.cut((0, CH, 0), (0, 1, 0)); sheet.cut((0, SH, 0), (0, 1, 0), lambda c: c[:, 2] < 2.2)
    for s in (1, -1):
        for z in Zs[s]: sheet.cut((0, 0, z), (0, 0, 1), lambda c: wall(c, s))
    for z in ZR: sheet.cut((0, 0, z), (0, 0, 1), roof)
    for x in (-1.24, -.42, .42, 1.24): sheet.cut((x, 0, 0), (1, 0, 0), lambda c: roof(c) & (c[:, 2] < 1.6))
    sheet.cut((0, .60, 0), (0, 1, 0), lambda c: wall(c) & (c[:, 2] < -.93)); sheet.cut((0, .74, 0), (0, 1, 0), lambda c: wall(c, 1) & (c[:, 2] > -.93) & (c[:, 2] < .13)); sheet.cut((0, .88, 0), (0, 1, 0), lambda c: wall(c, -1) & (c[:, 2] > -.93) & (c[:, 2] < 1.29))
    sheet.cut((0, NB, 0), (0, 1, 0), nose); sheet.cut((0, .36, 0), (0, 1, 0), lambda c: nose(c) & (np.abs(c[:, 0]) < 1.05))
    for x in (-1.05, 1.05): sheet.cut((x, 0, 0), (1, 0, 0), lambda c: nose(c) & (c[:, 1] < NB) & (c[:, 1] > CH))
    for x in (0,): sheet.cut((x, 0, 0), (1, 0, 0), lambda c: nose(c) & (c[:, 1] < .36) & (c[:, 1] > CH))
    whole = sheet.copy()
    def ids(c):
        r = []
        for x, y, z in c:
            s = 1 if x > 0 else -1; front = z > (1.47 if x > 0 else 1.29)
            if y < CH: r.append(('belly',))
            elif y >= SH and z < 1.6 or y >= 1.95: r.append(('roof', sum(z > q for q in ZR), sum(x > q for q in (-1.24, -.42, .42, 1.24))))
            elif not front: b = sum(z > q for q in Zs[s]); r.append(('wall', s, b, y > (.60 if z < -.93 else .74 if s > 0 else .88)))
            elif y > NB: r.append(('pillar', s if abs(x) > .86 or y > 1.5 and abs(x) > .74 else 0))
            else: r.append(('nose', y > .36 if abs(x) < 1.05 else 'side', 0 if abs(x) < 1.05 and y > .36 else s))
        return r
    sheet.name(ids); groups = {}
    for f, i in zip(sheet.f, sheet.id): groups.setdefault(i, []).append(f)
    for k, (i, fs) in enumerate(sorted(groups.items(), key=str)):
        if i[0] == 'belly': continue
        kind = 'graphite' if i[0] == 'pillar' or i == ('nose', True, 0) else 'white'; lift = {'wall': .0, 'roof': .0, 'pillar': .004, 'nose': .001}[i[0]] + (.0032 if k % 3 == 1 else 0) + luck.random() * .0008
        s = plate(sheet.v, fs, BODY, lift, puff=luck.uniform(-.001, .003), wave=.0032, seed=k, dent=dent); out.add(s, kind); bolts.append(('rivet', rivets(s, .104), .0052))
    # The belly and the chin: ablative tiles, some gone. Only where somebody can see them.
    T = .21; b = Sheet(whole.v, [f for f, i in zip(sheet.f, sheet.id) if i[0] == 'belly']); b.v = sheet.v; b.id = [0] * len(b.f); seen = lambda c: (np.abs(c[:, 0]) > 1.02) | (c[:, 2] > 2.2) | (c[:, 2] < -1.2)
    b.drop(lambda c: ~seen(c))
    for z in np.arange(-2.80 + T, 3.4, T): b.cut((0, 0, z), (0, 0, 1))
    row = lambda c: np.floor((c[:, 2] + 2.80) / T).astype(int)
    for q in range(2):
        for x in np.arange(-2.1 + q * T / 2, 2.1, T): b.cut((x, 0, 0), (1, 0, 0), lambda c: row(c) % 2 == q)
    # On the steep chine and chin the tiles are told apart by height as well.
    for y in np.arange(-.22, -.8, -T * .8): b.cut((0, y, 0), (0, 1, 0), lambda c: BODY.out(c)[:, 1] > -.86)
    b.name(lambda c: [(int(r), int(math.floor((x + 2.1 - (r % 2) * T / 2) / T)), int(math.floor((y + .02) / (-T * .8))) if o > -.86 else 0) for r, (x, y, z), o in zip(row(c), c, BODY.out(c)[:, 1])]); tiles = {}
    for f, i in zip(b.f, b.id): tiles.setdefault(i, []).append(f)
    for k, (i, fs) in enumerate(sorted(tiles.items())):
        m = np.mean([V(*b.v[a]) for f in fs for a in f], axis=0)
        if luck.random() < (.30 if m[2] > 2.0 and m[0] > 0 else .07): continue
        s = plate(b.v, fs, BODY, .012 + luck.uniform(-.002, .002), gap=.0028, edge=.006, deep=.032, seed=k, dent=dent, round_=0); s.wear *= luck.uniform(.5, 1); out.add(s, 'tile', tone=luck.random())
    # Straps where the frames of the ship run under its skin.
    for z, w in ((-2.755, .05), (-.93, .036)):
        t = whole.copy(); t.cut((0, 0, z - w), (0, 0, 1)); t.cut((0, 0, z + w), (0, 0, 1)); t.drop(lambda c: (c[:, 2] < z - w) | (c[:, 2] > z + w) | (c[:, 1] < CH)); s = plate(t.v, t.f, BODY, .0095, gap=0, edge=.004, deep=.016, dent=dent); out.add(s, 'graphite'); bolts.append(('metal', rivets(s, .10, .014), .0055))
    # A rail along each chine, dented and scraped bare.
    for s in (1, -1):
        zs = np.arange(-2.72, 2.35, .07); p = BODY.onto(np.stack([np.full(len(zs), s * 1.995), np.full(len(zs), -.045), zs], 1))
        if s > 0: p, zs = p[(zs < .16) | (zs > 1.46)], zs[(zs < .16) | (zs > 1.46)]
        for run in np.split(p, np.where(np.diff(zs) > .1)[0] + 1): run = run + dent(run, BODY.out(run)) + V(s * .010, 0, 0); out.add(sweep(run, [(-.034, -.016), (-.024, .016), (.024, .016), (.034, -.016)], up=V(0, 1, 0), wear=[.6, 1, 1, .6], sharp=30), 'metal', tone=.4)
    door(out, bolts); [window(out, bolts, w) for w in WINDOWS]; roof_(out, bolts); front(out, bolts)

def door(out, bolts):
    f = Frame((1.915, .98, .81), (0, 0, -1), (0, 1, 0)); out.add(ring(1.04, 1.96, .16, .105, .115, b=.008, n=8, seg=3), 'graphite', f, tone=.5)
    a, b = rounded(1.04 + .20, 1.96 + .20, .255, 8), [(max(x, -.60), y) for x, y in rounded(1.04 + .42, 1.96 + .34, .36, 8, 0, .04)]; k = len(a); v = [(x, y, .085) for x, y in a] + [(x, y, .075) for x, y in rounded(1.25, 2.17, .26, 8)] + [(x * .6 + q * .4, y * .6 + r * .4, -.25) for (x, y), (q, r) in zip(a, b)] + [(x, y, -.72) for x, y in b]
    out.add(Shape(v, [(j * k + i, (j + 1) * k + i, (j + 1) * k + (i + 1) % k, j * k + (i + 1) % k) for j in range(3) for i in range(k)], None, [.8] * (2 * k) + [0] * (2 * k), 40), 'white', f, tone=.2)
    o = rounded(1.04 + .105, 1.96 + .105, .21, 8); far = np.r_[0, np.cumsum([math.dist(o[i], o[(i + 1) % len(o)]) for i in range(len(o))])]; oo = np.array(o + o[:1]); bolts.append(('metal', [(f.to((np.interp(t, far, oo[:, 0]), np.interp(t, far, oo[:, 1]), .115))[0], V(1, 0, 0)) for t in np.linspace(0, far[-1], 62, endpoint=False)], .0075))
    out.add(sweep([(1.95, 2.13, 1.52), (2.045, 2.115, 1.44), (2.06, 2.105, .81), (2.045, 2.115, .18), (1.95, 2.13, .10)], [(-.022, 0), (-.022, .018), (-.016, .018), (-.016, .005), (.018, .003), (.018, 0)], up=V(0, 1, 0), sharp=30), 'graphite')   # a gutter over the hatch
    for z in (.81 - .40, .81 - .28, .81 + .28, .81 + .40): out.add(box(.018, .10, .075, .004), 'metal', Frame((1.94, -.075, z), (0, 0, -1), (0, 1, 0)))      # lugs of the hinge
    out.add(tube(corners([(1.99, .62, 1.60), (2.065, .62, 1.60), (2.065, 1.30, 1.58), (1.985, 1.30, 1.57)], .035), .0125), 'orange'); [out.add(lathe([(.026, 0), (.026, .006), (.018, .010)], 12), 'metal', Frame((x, y, z), (0, 0, -1), (0, 1, 0))) for x, y, z in ((1.99, .62, 1.60), (1.985, 1.30, 1.57))]
def window(out, bolts, w):
    s = w['side']; f = Frame((s * 1.972, w['y'], w['z']), (0, 0, -s), (0, 1, 0)); out.add(ring(.52, .40, .10, .072, .046, b=.006, n=7, seg=3), 'graphite', f, tone=.6)
    o = rounded(.52 + .072, .40 + .072, .136, 7); far = np.r_[0, np.cumsum([math.dist(o[i], o[(i + 1) % len(o)]) for i in range(len(o))])]; oo = np.array(o + o[:1]); bolts.append(('metal', [(f.to((np.interp(t, far, oo[:, 0]), np.interp(t, far, oo[:, 1]), .046))[0], V(s, 0, 0)) for t in np.linspace(0, far[-1], 22, endpoint=False)], .0075))

def on_skin(skin, p, up=(0, 0, 1)): q = skin.onto([p])[0]; n = skin.out(q[None])[0]; u = unit(np.cross(V(*up), n)); return Frame(q, u, np.cross(n, u))
def quad(out, f, kinds=('white', 'nozzle'), k=1.):              # four little thrusters on a block
    out.add(box(.20 * k, .26 * k, .10 * k, .02, 3, r=.04), 'white', f, tone=.3); bell = lathe([(.012, 0), (.012, .012), (.020, .030), (.031, .062), (.036, .085), (.033, .085), (.027, .060), (.014, .030), (.004, .018)], 16)
    for x, y, t, l in ((0, .09, 0, -1.25), (0, -.09, 0, 1.25), (.07, 0, 0, 0), (-.07, 0, 0, 0)): out.add(bell, 'metal', f.on(x * k, y * k, .07 * k, 0, l, (.9 if x > 0 else -.9) if x else 0), heat=.8, soot=.5)
def hatch(out, bolts, f, w, h, r=.03, kind='white', catch=2):  # a small lid in the skin, flush, with its catches
    out.add(box(w, h, .007, .002, 1, r=r), kind, f.on(0, 0, .004)); out.add(ring(w, h, r, .010, .003, .001, 4, 1), 'under', f.on(0, 0, .001))
    for i in range(catch): out.add(lathe([(.013, 0), (.013, .002), (.010, .0035)], 10), 'metal', f.on((i - (catch - 1) / 2) * w * .55, -h * .36, .0105)); out.add(box(.016, .003, .0015, 0), 'under', f.on((i - (catch - 1) / 2) * w * .55, -h * .36, .0138, luck.uniform(0, 3)))
    bolts.append(('rivet', [(f.to((x, y, .0105))[0], f.n) for x in np.linspace(-w / 2 + .016, w / 2 - .016, max(2, round(w / .07))) for y in (-h / 2 + .016, h / 2 - .016)] + [(f.to((x, y, .0105))[0], f.n) for y in np.linspace(-h / 2 + .016, h / 2 - .016, max(2, round(h / .07)))[1:-1] for x in (-w / 2 + .016, w / 2 - .016)], .0042))
def louvres(out, f, w, h, n, kind='graphite'):
    out.add(ring(w, h, .012, .022, .012, .003, 3, 2), kind, f)
    for i in range(n): q = box(w, h / n * 1.15, .003, .001, 0); q.wear = q.wear * .25; out.add(q, kind, f.on(0, (i + .5 - n / 2) * h / n, .004, 0, -.55), tone=.4)
def rail(out, a, b, up, high=.075, posts=2, r=.012):            # a handrail that stands off the skin
    a, b, up = V(*a), V(*b), V(*up); out.add(tube(corners([a, a + up * high, b + up * high, b], .03), r, 10), 'orange', tone=.4)
    for i in range(posts + 2):
        t = i / (posts + 1); p = a + (b - a) * t
        if 0 < i <= posts: out.add(tube([p, p + up * high], r * .8, 8), 'orange', tone=.4)
        out.add(lathe([(.024, -.004), (.024, .005), (.015, .009)], 12), 'metal', Frame(p, unit(b - a), np.cross(up, unit(b - a))))

def roof_(out, bolts):
    top = lambda x, z: BODY.onto([(x, 2.55, z)])[0]
    # A spine for the ducts, with louvres; the round hatch; rails to hold on to.
    f = Frame((0, 2.545, -1.75), (0, 0, -1), (-1, 0, 0)) if False else Frame((0, 2.555, -1.86), (1, 0, 0), (0, 0, -1)); out.add(box(.50, 1.50, .115, .035, 4, r=.10), 'white', f, tone=.7); louvres(out, f.on(0, .42, .115), .32, .30, 7); hatch(out, bolts, f.on(0, -.18, .112), .34, .42)
    q = Frame((0, 2.545, -.32), (1, 0, 0), (0, 0, -1)); out.add(lathe([(.42, 0), (.42, .050), (.405, .062), (.36, .062), (.355, .050), (.352, .036), (.33, .034), (.32, .052), (.24, .078), (.10, .092), (0, .094)], 48), 'graphite', q); bolts.append(('metal', [(q.to((.385 * math.cos(a), .385 * math.sin(a), .062))[0], q.n) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)], .009))
    out.add(tube(corners([(-.14, 0, .07), (-.14, 0, .125), (.14, 0, .125), (.14, 0, .07)], .03), .012), 'orange', q); out.add(ring(.70, .70, .35, .012, .004, .001, 10, 1), 'orange', q.on(0, 0, .058))
    for s in (1, -1): rail(out, top(s * .98, -2.35), top(s * .98, -.98), BODY.out(top(s * .98, -1.7)[None])[0], posts=3); rail(out, top(s * .98, -.75), top(s * .98, .75), BODY.out(top(s * .98, 0)[None])[0], posts=3)
    # Aerials: a blade, a whip bent by the fall, the foot of the dish that is gone. A lamp that used to flash.
    p = top(.52, .62); out.add(prism([(.10, 0), (.05, .24), (-.03, .25), (-.12, 0)], .014, .005, 2, 0, True), 'white', Frame(p + V(-.007, -.01, 0), (0, 0, -1), (0, 1, 0))); out.add(box(.05, .30, .008, .003), 'metal', Frame(p, (1, 0, 0), (0, 0, -1)))
    p = top(-.62, -.55); out.add(lathe([(.045, -.01), (.045, .012), (.028, .02), (.020, .06), (.012, .07)], 16), 'rubber', Frame(p, (1, 0, 0), (0, 0, -1))); out.add(tube(curve([p + V(0, .06, 0), p + V(.01, .42, -.02), p + V(-.03, .78, -.10), p + V(-.16, 1.02, -.30), p + V(-.36, 1.08, -.52)], .06), .0052, 7), 'graphite')
    p = top(-.60, .72); out.add(lathe([(.085, -.01), (.085, .016), (.055, .03), (.045, .13), (.05, .14)], 20), 'graphite', Frame(p, (1, 0, 0), (0, 0, -1))); out.add(lathe([(.030, 0), (.030, .10), (.024, .115)], 12), 'metal', Frame(p + V(0, .13, 0), (1, 0, .2), (.1, .25, -1))); [out.add(tube(curve([p + V(.01 * i, .20, 0), p + V(.04 + .05 * i, .27, .03 * i), p + V(.10 + .06 * i, .21, .08 - .05 * i)], .02), .004, 6), 'rubber') for i in (-1, 0, 1)]
    p = top(0, .62); q = Frame(p, (1, 0, 0), (0, 0, -1)); out.add(lathe([(.062, -.01), (.062, .02), (.052, .03)], 24), 'graphite', q); out.add(lathe([(.046, .028), (.046, .07), (.036, .092), (0, .10)], 24), 'lamp', q, tone=.1)
    for s in (1, -1): quad(out, on_skin(BODY, (s * 1.52, 2.0, -2.28)))
    for x, z, w, h in ((.82, -1.48, .30, .40), (-.82, -.18, .34, .26), (-.80, -1.62, .22, .22), (.84, .55, .24, .20)): hatch(out, bolts, on_skin(BODY, (x, 2.5, z)), w, h)
    louvres(out, on_skin(BODY, (-1.62, 1.95, -.42), (0, 0, 1)), .46, .30, 7)

def front(out, bolts):
    # Lamps for landing, a camera in its ball, the tube that feels the air, lids.
    for s in (1, -1):
        f = on_skin(BODY, (s * .62, .08, 3.2), (0, 1, 0)); f = Frame(f.at + dent(f.at[None], f.n[None])[0], f.u, f.v)
        out.add(lathe([(.128, -.02), (.128, .012), (.118, .020), (.104, .020), (.098, .006), (.094, -.03)], 36), 'graphite', f); out.add(lathe([(.094, -.028), (.060, -.020), (0, -.016)], 28), 'lamp', f, tone=.6); bolts.append(('metal', [(f.to((.113 * math.cos(a), .113 * math.sin(a), .020))[0], f.n) for a in np.linspace(0, 2 * math.pi, 10, endpoint=False)], .006))
    f = on_skin(BODY, (0, .06, 3.3), (0, 1, 0)); out.add(lathe([(.13, -.03), (.13, .015), (.115, .025)], 32), 'graphite', f); out.add(lathe([(.10, .0), (.102, .03), (.09, .07), (.06, .096), (0, .105)], 28), 'graphite', f, tone=.2); out.add(lathe([(.034, .085), (.034, .108), (.028, .108), (.027, .100), (0, .100)], 20), 'lamp', f.on(.02, .015), tone=.3)
    a = on_skin(BODY, (-.98, .56, 2.8), (0, 1, 0)); out.add(tube(corners([a.at, a.at + a.n * .10, a.at + a.n * .12 + V(-.02, .01, .32)], .05), .010, 10), 'metal'); out.add(tube([a.at + a.n * .12 + V(-.02, .01, .32), a.at + a.n * .12 + V(-.021, .011, .37)], .006, 8), 'metal', heat=.9); out.add(lathe([(.034, 0), (.034, .006), (.022, .010)], 14), 'metal', a)
    for x, y, z, w, h in ((1.45, .42, 2.3, .28, .24), (-1.42, .40, 2.35, .34, .30), (-1.72, .22, 1.75, .22, .16)): hatch(out, bolts, on_skin(BODY, (x, y, z), (0, 1, 0)), w, h)
    for x, y, z, w, h, s in ((1.98, .30, -.40, .42, .28, 1), (1.98, .28, -1.42, .30, .34, 1), (1.98, 1.36, -2.30, .30, .26, 1), (-1.98, .33, -.30, .46, .34, -1), (-1.98, 1.28, -1.36, .34, .34, -1), (-1.98, .28, -2.35, .28, .24, -1)): hatch(out, bolts, on_skin(BODY, (x, y, z), (0, 1, 0)), w, h, catch=3 if w > .4 else 2)
    louvres(out, on_skin(BODY, (-1.98, .30, -1.62), (0, 1, 0)), .40, .26, 8); louvres(out, on_skin(BODY, (1.98, .30, -2.36), (0, 1, 0)), .40, .26, 8)
    # The valve for the tanks, open, with its cap on a chain.
    f = on_skin(BODY, (1.98, 1.02, -2.36), (0, 1, 0)); out.add(lathe([(.075, 0), (.075, .014), (.066, .020), (.050, .020), (.046, .004), (.046, -.03), (0, -.03)], 28), 'metal', f); out.add(lathe([(.024, -.03), (.024, .012), (.018, .016), (.012, .016), (.011, 0), (0, 0)], 18), 'copper', f)
