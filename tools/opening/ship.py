# The inside of the ship, every part of it. bake.py and look.py load this file; it only fills the list `parts`.
import json, math, os, sys
import bpy, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import *
WORK = os.path.expanduser('~/Dev/alien-valley-opening-work'); SCANS = WORK + '/scans'
LABELS = json.load(open(WORK + '/decals.json'))

KINDS = ['paint', 'metal', 'rubber', 'cloth', 'leather', 'web', 'plastic', 'prop', 'lamp', 'screen', 'pitted', 'tread', 'glass', 'decal']
WHITE, CREAM, GREY, DARK, BLACK, ORANGE, KHAKI, PADS, STRAP, STEEL, OLIVE, RED = (.60, .575, .52), (.50, .465, .39), (.30, .295, .275), (.056, .054, .051), (.018, .018, .019), (.46, .125, .040), (.150, .122, .074), (.50, .475, .415), (.42, .125, .030), (.50, .48, .45), (.125, .130, .085), (.33, .035, .022)
# Lamps: which light each one belongs to.
LAMPS = ['main', 'accent', 'screens', 'alarm front', 'alarm rear', 'floor', 'led amber', 'led green', 'led red', 'door lamp', 'bench']
parts = []
def add(shape, frame=None, kind='paint', tint=WHITE, gloss=1., fine=False, wear=1., group='cabin', lamp='', layer=0, up=True, scale=1., res=1.):
    if up and shape.f and frame is not None:                 # what lies on a wall looks out of it
        s = 0
        for f in shape.f[:4000]: s += face_normal(shape.v[list(f)] - shape.v[f[0]])[2]
        if s < 0: shape = Shape(shape.v, [f[::-1] for f in shape.f], None if shape.uv is None else [u[::-1] for u in shape.uv], shape.wear, shape.sharp)
    parts.append(dict(v=shape.v if frame is None else frame.to(shape.v), f=shape.f, uv=boxed(shape, scale), wear=shape.wear * wear, sharp=shape.sharp, kind=KINDS.index(kind), tint=tint, gloss=gloss, fine=fine, res=.3 if len(shape.f) < 5 and tint in (BLACK, DARK) and kind in ('plastic', 'metal') else res, group=group, lamp=LAMPS.index(lamp) if lamp else (layer if kind == 'prop' else 0)))
def quad(w, h, nx=1, ny=1): X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-h / 2, h / 2, ny + 1)); v = np.stack([X, Y, X * 0], -1).reshape(-1, 3); m = nx + 1; return Shape(v, [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(ny) for i in range(nx)])
def label(f, name, high=None, x=0, y=0, turn=0, group='cabin', tint=(1, 1, 1), lift=.0009):
    X, Y, W, H, w, h = LABELS['at'][name]; k = 1 if high is None else high / h; w, h = w * k, h * k; S = LABELS['size']; q = quad(w, h, max(1, round(w / .06)), max(1, round(h / .06))); uv = [np.stack([(X + (q.v[list(t)][:, 0] / w + .5) * W) / S, 1 - (Y + (.5 - q.v[list(t)][:, 1] / h) * H) / S], -1) for t in q.f]
    q.uv = uv; add(q, f.on(x, y, lift, turn), 'decal', tint, fine=True, group=group)
def bolts(f, at, r=.0055, group='cabin', tint=STEEL):
    for x, y in at: add(lathe([(r * 1.5, 0), (r * 1.45, .0010), (r, .0013), (r * .94, r), (r * .52, r * 1.02), (r * .46, r * .5)], 10 if r > .0065 else 8, luck.random()), f.on(x, y), 'metal', tint, .8, True, .5, group)
def around(w, h, inset, step):                                # places for screws along the edge of a plate
    a, b = w / 2 - inset, h / 2 - inset; nx, ny = max(1, round(2 * a / step)), max(1, round(2 * b / step)); return [(-a + 2 * a * i / nx, s * b) for i in range(nx + 1) for s in (-1, 1)] + [(s * a, -b + 2 * b * i / ny) for i in range(1, ny) for s in (-1, 1)]

P = [(1.16, 0), (1.55, .40), (1.55, 1.46), (.98, 2.06), (0, 2.16)]; LONG = [math.dist(P[i], P[i + 1]) for i in range(4)]
RIBS = [1.50, .12, -.82, -1.76]; BAYS = [(.81, 1.28), (-.35, .84), (-1.29, .84), (-2.235, .84)]; BACK = -2.70
def wall(side, seg, z, at=.5, out=0.):                        # a frame on the room's outline; `at` 0..1 along the piece from below
    a, b = P[seg], P[seg + 1]; x, y = a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at; f = Frame((side * x, y, z), (0, 0, side), (side * (b[0] - a[0]), b[1] - a[1], 0)); f.at = f.at + f.n * out; return f
REAR = Frame((0, 0, BACK), (1, 0, 0), (0, 1, 0)); FLOOR = Frame((0, 0, 0), (0, 0, 1), (1, 0, 0))

# ---- pieces that come up again and again
def plate(f, w, h, tint=WHITE, kind='paint', d=.010, r=.012, screws=.16, gloss=1., b=.0025, group='cabin', scale=1.):
    add(box(w, h, d, b, 2, r), f, kind, tint, gloss, group=group, scale=scale)
    if screws: bolts(f.on(0, 0, d), around(w, h, .016, screws), .0042, group)
def pressed(f, w, h, tint=WHITE, rim=.030, deep=.009, d=.020, r=.018, group='cabin', gloss=1.):  # a door of sheet metal with a sunk field
    add(ring(w - 2 * rim, h - 2 * rim, max(.006, r - .004), rim, d, .003, 4), f, 'paint', tint, gloss, group=group); add(box(w - 2 * rim + .004, h - 2 * rim + .004, d - deep, 0, 1, max(.006, r - .004)), f, 'paint', tint, gloss, group=group)
def latch(f, group='cabin', tint=DARK):
    add(ring(.066, .040, .008, .007, .006, .002, 3), f, 'metal', STEEL, .8, True, group=group); add(quad(.066, .040), f.on(0, 0, .0006), 'plastic', BLACK, 1, True, group=group); add(box(.058, .030, .005, .0016, 2, .005), f.on(0, .001, .002, lean=.16), 'plastic', tint, 1, True, 1, group)
def locker(f, w, h, name='', mark='', tint=WHITE, side=1, vents=0, group='cabin'):
    add(quad(w + .012, h + .012), f.on(0, 0, .001), 'plastic', BLACK, 1, group=group); g = f.on(0, 0, .006); pressed(g, w, h, tint, group=group); t = g.on(0, 0, .011); latch(t.on(side * (w / 2 - .085), 0, 0, math.pi / 2 if h > w * 1.3 else 0), group)
    for y in (-h * .32, h * .32): add(lathe([(.006, -.028), (.006, .028)], 10).turned(Matrix.Rotation(math.pi / 2, 3, 'X')), g.on(-side * (w / 2 + .002), y, .018), 'metal', STEEL, .8, True, group=group)
    if name: label(t, name, .024, -side * .02 if w < .3 else -side * w * .14, h * .5 - .075 if h > .2 else 0, group=group)
    if mark: label(t, 'n ' + mark, .046, -side * (w / 2 - .075), -h * .5 + .072 if h > .2 else 0, group=group)
    for i in range(vents): add(box(w * .42, .006, .004, .0014, 1), t.on(0, -h * .5 + .060 + i * .014, .0005, lean=-.5), 'paint', tint, 1, True, group=group)
def handrail(points, tint=ORANGE, r=.0125, feet=None, group='cabin'):
    p = corners(points, .035, 6); add(tube(p, r, 14), None, 'paint', tint, .9, up=False, group=group, wear=0)
    for q in (points[0], points[-1]) if feet is None else feet:
        i = int(np.argmin(np.linalg.norm(p - V(*q), axis=1))); t = unit(p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]); add(sweep([V(*q) - t * .009, V(*q) + t * .009], [(.018 * math.cos(a), .018 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 15)[:-1]]), None, 'metal', DARK, 1, True, up=False, group=group)
def toggle(f, on=True, guard=False, group='cabin'):
    add(lathe([(.0078, 0), (.0078, .0025), (.0062, .003), (.0062, .0045), (.0045, .006), (.003, .0065)], 6, .3), f, 'metal', STEEL, .7, True, group=group); a = (.38 if on else -.38)
    add(lathe([(.0021, 0), (.0024, .010), (.0034, .0185), (.0034, .0205), (.0022, .0225), (.0001, .0228)], 8), f.on(0, 0, .004, lean=-a), 'metal', STEEL, .55, True, group=group)
    if guard: [add(box(.0022, .034, .017, .0008, 1), f.on(s * .0115, 0, 0), 'paint', RED, 1, True, group=group) for s in (-1, 1)]; add(box(.025, .020, .0022, .0008, 1), f.on(0, -.018, .018, lean=1.15), 'paint', RED, 1, True, group=group)
def knob(f, r=.013, turn=.4, scale=True, tint=BLACK, group='cabin'):
    if scale: label(f, 'knob', r * 4.1, group=group)
    add(lathe([(r * 1.12, 0), (r * 1.12, .002), (r, .003), (r * .96, r * 1.25), (r * .86, r * 1.36), (r * .74, r * 1.36), (0.0001, r * 1.30)], 28, 0, 40, lambda a, q, z: 1 - .045 * (.003 < z < r * 1.3) * (math.cos(a * 14) > 0)), f, 'plastic', tint, 1, True, group=group); add(box(r * .16, r * .72, .0012, .0003, 1), f.on(0, 0, r * 1.30, turn).on(0, r * .45), 'plastic', (.7, .68, .6), 1, True, group=group)
def button(f, w=.018, h=.014, lamp='', tint=GREY, group='cabin'):
    add(ring(w + .001, h + .001, .002, .0022, .004, .0008, 2, 1), f, 'plastic', BLACK, 1, True, group=group); add(box(w, h, .0062, .0014, 2, .0018, n=2), f, 'lamp' if lamp else 'plastic', tint, 1, True, group=group, lamp=lamp)
def led(f, lamp='led green', r=.0032, group='cabin'):
    c = {'led green': (.30, .62, .34), 'led amber': (.85, .42, .10), 'led red': (.80, .08, .04)}[lamp]; add(lathe([(r * 1.5, 0), (r * 1.5, .0012), (r * 1.1, .002)], 10), f, 'metal', STEEL, .7, True, group=group); add(lathe([(r, .001), (r * .9, r * .8), (r * .5, r * 1.25), (.0001, r * 1.4)], 10), f, 'lamp', c, 1, True, lamp=lamp, group=group)
def gauge(f, i=0, r=.040, turn=-2.0, group='cabin'):
    add(lathe([(r * 1.16, 0), (r * 1.16, .008), (r * 1.10, .012), (r * 1.0, .0125), (r * .97, .006)], 32), f, 'metal', DARK, 1, True, group=group); label(f, 'gauge %d' % i, r * 1.98, lift=.0058, group=group); add(box(r * .035, r * .78, .0008, .0003, 1), f.on(0, 0, .0075, turn).on(0, r * .28), 'plastic', (.55, .07, .03) if i < 2 else (.75, .70, .6), 1, True, group=group); add(lathe([(r * .10, .006), (r * .10, .0095), (.0001, .0098)], 12), f, 'plastic', BLACK, 1, True, group=group)
def screen(f, w, h, at, group='cabin', bezel=.014, d=.012):   # at: its rectangle in the picture that the game draws (x, y, w, h of 1)
    add(ring(w, h, .010, bezel, d, .003, 5), f, 'plastic', DARK, 1, group=group); q = quad(w + .004, h + .004, 8, 6); x, y = q.v[:, 0] / w, q.v[:, 1] / h; q.v[:, 2] = .0028 * (1 - (2 * x) ** 2) * (1 - (2 * y) ** 2) + .0016
    q.uv = [np.stack([at[0] + (q.v[list(t)][:, 0] / w + .5) * at[2], at[1] + (q.v[list(t)][:, 1] / h + .5) * at[3]], -1) for t in q.f]; add(q, f, 'screen', (1, 1, 1), 1, group=group, lamp='screens')
def louvres(f, w, h, step=.013, tint=DARK, group='cabin'):
    add(ring(w, h, .006, .010, .010, .002, 3), f, 'paint', tint, 1, True, group=group); add(quad(w, h), f.on(0, 0, .0008), 'plastic', BLACK, 1, True, group=group)
    for i in range(int(h / step)): add(box(w, .0095, .0016, .0006, 1), f.on(0, -h / 2 + step * (i + .5), .004, lean=-.75), 'paint', tint, 1, True, .25, group)
def cable(points, r=.0045, tint=BLACK, clamps=(), kind='plastic', n=7, step=.035, group='cabin'):
    c = curve(points, step); add(tube(c, r, n), None, kind, tint, 1, True, up=False, group=group, wear=0)
    for k in clamps: i = int(k * (len(c) - 1)); t = unit(c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]); add(sweep([c[i] - t * .006, c[i] + t * .006], [(r * 1.5 * math.cos(a), r * 1.5 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 11)[:-1]]), None, 'metal', STEEL, .8, True, up=False, group=group)
def connector(f, r=.012, long=.03, group='cabin'): add(lathe([(r * 1.35, 0), (r * 1.35, .004), (r, .005), (r, long * .4), (r * 1.12, long * .42), (r * 1.12, long * .8), (r * .8, long)], 18, 0, 40, lambda a, q, z: 1 + .03 * (z > long * .42) * (z < long * .8) * (math.cos(a * 12) > 0)), f, 'metal', STEEL, .8, True, group=group)
def webbing(points, wide=.045, thick=.0028, tint=STRAP, up=None, step=.02, group='cabin', soft=True):
    c = curve(points, step) if soft else corners(points, .02, 4); w, t = wide / 2, thick / 2
    add(sweep(c, [(-w, -t), (-w * .5, -t * 1.3), (w * .5, -t * 1.3), (w, -t), (w, t), (w * .5, t * 1.3), (-w * .5, t * 1.3), (-w, t)], up=up, sharp=70), None, 'web', tint, 1, True, up=False, group=group, wear=.3); parts[-1]['uv'] = [u * 4 for u in parts[-1]['uv']]
def buckle(f, w=.05, h=.042, group='cabin'): add(ring(w, h * .45, .004, .007, .006, .002, 4), f, 'metal', STEEL, .7, True, group=group); add(box(w + .010, h * .5, .007, .002, 2, .005), f.on(0, h * .55, 0), 'metal', STEEL, .7, True, group=group); add(box(w * .4, h * .22, .009, .002, 2, .003), f.on(0, h * .55, 0), 'paint', RED, 1, True, group=group)
def pipe(points, r=.016, tint=GREY, kind='paint', rings=(), bend=.05, group='cabin'):
    p = corners(points, bend, 7); add(tube(p, r, 16), None, kind, tint, 1, up=False, group=group, wear=0)
    for q, t in rings: t = unit(t); add(sweep([V(*q) - t * .010, V(*q) - t * .008, V(*q) + t * .008, V(*q) + t * .010], [(r * 1.42 * math.cos(a), r * 1.42 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 7)[:-1]]), None, 'metal', STEEL, .8, True, up=False, group=group)
def valve(f, r=.034, tint=RED, group='cabin'):
    add(lathe([(.006, 0), (.006, .040), (.010, .041), (.010, .050), (.0001, .051)], 12), f, 'metal', STEEL, .7, True, group=group); a = np.linspace(0, 2 * math.pi, 29)[:-1]; g = f.on(0, 0, .044); c = [V(*g.to((r * math.cos(t), r * math.sin(t), 0))[0]) for t in a]
    add(sweep(c, [(.0045 * math.cos(t), .0045 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]], closed=True, sharp=80), None, 'paint', tint, 1, True, up=False, group=group)
    for t in (0, 2.094, 4.189): add(tube([g.to((0, 0, 0))[0], g.to((r * math.cos(t), r * math.sin(t), 0))[0]], .0034, 6), None, 'paint', tint, 1, True, up=False, group=group)
def tunnel(w, h, r, a, b, n=6):                               # the inner side of an opening from z = a to b
    o = rounded(w, h, r, n); k = len(o); v = [(x, y, z) for z in (a, b) for x, y in o]; return Shape(v, [(i, i + k, (i + 1) % k + k, (i + 1) % k) for i in range(k)], None, None, 40)

# ---- props, scanned things from Poly Haven
PROPS = []; _loaded = {}
def prop(name, pieces, f, scale=1., keep=.5, turn=None, group='cabin', layer=None, skip=()):
    path = f'{SCANS}/m_{name}/model.glb'
    if name not in _loaded:
        old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); _loaded[name] = {o.name.split('.')[0]: o for o in bpy.data.objects if o not in old and o.type == 'MESH'}
        for o in _loaded[name].values(): o.hide_render = True
        PROPS.append(name)
    for key, o in _loaded[name].items():
        if pieces and key not in pieces: continue
        for m in [m for m in o.modifiers]: o.modifiers.remove(m)
        if keep < 1: d = o.modifiers.new('less', 'DECIMATE'); d.ratio = keep; d.use_collapse_triangulate = True
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); w = o.matrix_world
        v = np.array([w @ x.co for x in m.vertices]); v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], -1) * scale   # back to x right, y up, z towards the one who looks at it
        if turn is not None: v = v @ np.array(turn).T
        uv = m.uv_layers.active.data; faces = [tuple(p.vertices) for p in m.polygons if m.materials[p.material_index].name.split('.')[0] not in skip]; uvs = [np.array([uv[i].uv[:] for i in p.loop_indices]) for p in m.polygons if m.materials[p.material_index].name.split('.')[0] not in skip]
        parts.append(dict(v=f.to(v), f=faces, uv=uvs, wear=np.zeros(len(v)), sharp=45, kind=KINDS.index('prop'), tint=(1, 1, 1), gloss=1., fine=True, group=group, lamp=PROPS.index(name) if layer is None else layer)); e.to_mesh_clear()

# ==== the room
def shell():
    for s in (1, -1):                                         # dark sheet behind everything, so that no light gets in where it should not
        for b, (z, w) in enumerate(BAYS):
            for g in range(4):
                if b == 0 and s == 1 and g < 3: continue
                f = wall(s, g, z - (.10 if b == 3 else 0), .5, -.034); h = LONG[g] + .06; w = BAYS[b][1] + (.2 if b == 3 else 0)
                if g == 1 and ((s == 1 and b == 1) or (s == -1 and b == 0)):
                    wy, wz = (1.12, -.32) if s == 1 else (1.28, .81); x, y = (wz - z) * s, wy - .93; o, q = .29, .23
                    for cx, cy, a, c in ((0, (y - q - h / 2) / 2, w + .1, y - q + h / 2), (0, (y + q + h / 2) / 2, w + .1, h / 2 - y - q), ((x - o - w / 2 - .05) / 2, y, x - o + w / 2 + .05, 2 * q), ((x + o + w / 2 + .05) / 2, y, w / 2 + .05 - x - o, 2 * q)): add(quad(a, c), f.on(cx, cy), 'metal', DARK, 1)
                else: add(quad(w + .1, h), f, 'metal', DARK, 1)
    # ribs: a pressed frame with a raised spine, all round
    sec = [(-.05, -.050), (.034, -.050), (.042, -.043), (.042, -.022), (.056, -.014), (.056, .014), (.042, .022), (.042, .043), (.034, .050), (-.05, .050)]; wear = [0, 1, 1, 0, 1, 1, 0, 1, 1, 0]
    for z in RIBS:
        path = corners([(P[0][0] - .03, -.05, z)] + [(x, y, z) for x, y in P[:4]] + [(-x, y, z) for x, y in P[3::-1]] + [(-P[0][0] + .03, -.05, z)], .10, 8); path[:, 1] = np.where((np.abs(path[:, 0]) < .98) & (path[:, 1] > 2), 2.06 + .10 * (1 - np.abs(path[:, 0]) / .98), path[:, 1])
        far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; fine_ = np.linspace(0, far[-1], 150); path = np.array([[np.interp(t, far, path[:, i]) for i in range(3)] for t in fine_])
        add(sweep(path, sec, up=V(0, 0, 1), wear=wear), None, 'paint', GREY, 1, up=False)
        for s in (1, -1):
            for g, n in ((1, 6), (2, 5), (3, 5)):
                for i in range(n):
                    for e in (-.033, .033): bolts(wall(s, g, z, (i + .5) / n, .042).on(e, 0), [(0, 0)], .0050)
    # floor: plates with a rubber skin, metal strips between them, screws
    for b, (z, w) in enumerate(BAYS + [(1.80, .50)]):
        z0, z1 = z - w / 2 - .05, z + w / 2 + .05; add(quad(z1 - z0 + .02, 3.3), FLOOR.on(z, 0, -.012), 'plastic', BLACK, 1)
        for x, wide in ((0, .74), (.77, .76), (-.77, .76)):
            q = FLOOR.on(z, x, -.010); add(box(z1 - z0 - .008, wide - .008, .010, .002, 1, .010), q, 'rubber', DARK, 1); bolts(q.on(0, 0, .0095), around(z1 - z0 - .008, wide - .008, .022, .42), .0055)
    for x in (-.385, .385): add(box(4.72, .020, .0035, .0012, 1), FLOOR.on(-.31, x, -.001), 'metal', STEEL, 1)
    # what carries the seat
    for x in (-.20, .20): add(prism([(1.1, -.022), (1.1, .022), (-1.1, .022), (-1.1, -.022)], .014, .003, 2), FLOOR.on(-.05, x, 0), 'metal', STEEL, 1); [add(lathe([(.009, 0), (.009, .001), (.0001, .0011)], 12), FLOOR.on(-1.05 + i * .10, x, .0135), 'plastic', BLACK, 1, True) for i in range(22)]
    # a hatch in the floor behind the seat
    q = FLOOR.on(-1.55, 0, 0); add(ring(.50, .46, .03, .022, .004, .001, 6), q, 'metal', STEEL, 1); add(box(.488, .448, .003, .001, 1, .028), q, 'tread', STEEL, 1); label(q.on(0, 0, .003, math.pi / 2), 'caution', .05, 0, .15); [add(ring(.09, .028, .012, .006, .004, .0015, 5), q.on(e, 0, .002, math.pi / 2), 'metal', STEEL, .8, True) for e in (-.19, .19)]
    # strips of light along the floor, and the dark kick plate above
    for s in (1, -1):
        for b, (z, w) in enumerate(BAYS):
            if s == 1 and b == 0: continue
            f = wall(s, 0, z, .0); add(box(w - .02, .044, .010, .003, 2, .006), f.on(0, .034, 0), 'metal', DARK, 1); add(box(w - .10, .014, .004, .0015, 1, .006), f.on(0, .034, .009), 'lamp', (1, .72, .42), 1, lamp='floor')

def ceiling():
    for b, (z, w) in enumerate(BAYS):
        for s in (1, -1):
            if b == 0 and s == 1: continue
            # a long lamp in a tray, frosted
            f = wall(s, 3, z, .56); add(quad(w, .30), f.on(0, 0, -.010), 'paint', CREAM, 1); add(ring(w - .15, .115, .020, .030, .022, .004, 5), f, 'paint', WHITE, 1); q = quad(w - .14, .12, 10, 3); q.v[:, 2] = .010 + .006 * np.cos(q.v[:, 1] / .12 * math.pi); add(q, f, 'lamp', (1, .90, .76), 1, lamp='main'); [add(box(.010, .118, .004, .0012, 1), f.on(x, 0, .0145), 'metal', STEEL, 1, True) for x in (-(w - .15) / 4, 0, (w - .15) / 4)]
            bolts(f.on(0, 0, .021), [(x, y) for x in (-w / 2 + .10, 0, w / 2 - .10) for y in (-.074, .074)], .004)
            # inner and outer cover
            plate(f.on(0, .275, 0), w - .004, .195, CREAM, d=.008, screws=.24); plate(f.on(0, -.375, 0), w - .004, .41, WHITE, d=.012, screws=.24)
            if b: louvres(f.on((-1) ** b * .14, -.265, .012), .26, .10)
        if b == 0:                                            # over the hatch the roof goes on level to the outside
            f = wall(1, 3, z, .56); add(quad(w, .30), f.on(0, 0, -.010), 'paint', CREAM, 1); add(ring(w - .15, .115, .020, .030, .022, .004, 5), f, 'paint', WHITE, 1); q = quad(w - .14, .12, 14, 3); q.v[:, 2] = .010 + .006 * np.cos(q.v[:, 1] / .12 * math.pi); add(q, f, 'lamp', (1, .90, .76), 1, lamp='main'); plate(f.on(0, .275, 0), w - .004, .195, CREAM, d=.008, screws=.24); plate(f.on(0, -.375, 0), w - .004, .41, WHITE, d=.012, screws=.24); [add(box(.010, .118, .004, .0012, 1), f.on(x, 0, .0145), 'metal', STEEL, 1, True) for x in (-.28, 0, .28)]
    # rails for the hands on both sides of the lamps
    for s in (1, -1): y = 2.035; handrail([(s * .70, 2.10, .02), (s * .70, y - .02, -.02), (s * .70, y - .02, -2.55), (s * .70, 2.10, -2.59)], ORANGE, feet=[(s * .70, y - .02, z) for z in (-.62, -1.29, -2.0)])
    # a soft duct down the middle and cables beside it
    c = curve([(.035, 2.085, .40), (.03, 2.075, -.2), (-.02, 2.07, -.8), (.03, 2.075, -1.5), (.0, 2.07, -2.1), (.0, 2.085, -2.72)], .02); add(hose(c, .050, 16, .024, .06), None, 'cloth', (.42, .40, .36), 1, up=False)
    for z in (-.12, -.62, -1.05, -1.52, -2.02, -2.45): webbing([(-.075, 2.150, z), (-.068, 2.05, z), (.005, 2.008, z), (.075, 2.05, z), (.085, 2.150, z)], .026, .002, STRAP, V(0, 0, 1) * 1.)
    for i, (x, r, t) in enumerate([(.115, .0075, BLACK), (.132, .006, (.30, .06, .03)), (.148, .0065, BLACK), (-.105, .0065, BLACK), (-.122, .0085, (.11, .11, .12)), (-.142, .005, (.35, .30, .20)), (-.155, .0055, BLACK)]):
        cable([(x, 2.128, .42), (x + .006 * math.sin(i * 3), 2.124 - .010 * ((i * 7) % 3), -.34), (x - .005, 2.128, -.82), (x + .01 * math.cos(i * 2), 2.116, -1.3), (x, 2.128, -1.76), (x, 2.120, -2.2), (x, 2.13, -2.74)], r, t, (.13, .40, .60, .86))

def side_window(s, z, y, w=.52, h=.40, r=.10):
    f = Frame((s * 1.55, y, z), (0, 0, s), (0, 1, 0)); b = min(BAYS, key=lambda b: abs(b[0] - z)); lo, hi, l, q = .40 - y, 1.46 - y, (b[0] - b[1] / 2 - z) * s, (b[0] + b[1] / 2 - z) * s; l, q = min(l, q), max(l, q)
    for x0, x1, y0, y1 in ((l, q, lo, -h / 2 - .02), (l, q, h / 2 + .02, hi), (l, -w / 2 - .02, -h / 2 - .02, h / 2 + .02), (w / 2 + .02, q, -h / 2 - .02, h / 2 + .02)): add(quad(x1 - x0, y1 - y0), f.on((x0 + x1) / 2, (y0 + y1) / 2, -.004), 'paint', GREY, 1)
    add(tunnel(w, h, r, -.43, .006, 8), f, 'paint', DARK, 1, up=False); fix_tunnel(); add(ring(w, h, r, .062, .030, .007, 8, 3), f, 'metal', STEEL, 1); bolts(f.on(0, 0, .030), [((w / 2 + .033) * math.cos(t) * (1 - .06 * abs(math.sin(2 * t))) if False else a, b) for a, b in around(w + .10, h + .10, .019, .115) for t in (0,)], .0062)
    gasket(f, w - .004, h - .004, r, -.020); gasket(f, w - .004, h - .004, r, -.36, .010); pane(f, w, h, r, -.045); pane(f, w, h, r, -.37)
def gasket(f, w, h, r, z, t=.007): o = rounded(w, h, r, 8); add(sweep([f.to((x, y, z))[0] for x, y in o], [(t * math.cos(a), t * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 9)[:-1]], closed=True, sharp=80), None, 'plastic', BLACK, 1, True, up=False)
def pane(f, w, h, r, z, group='glass'): o = rounded(w + .01, h + .01, r, 8); add(Shape([(x, y, z) for x, y in o], [tuple(range(len(o)))]), f, 'glass', (1, 1, 1), group=group)
def fix_tunnel():                                             # an opening is seen from inside it
    p = parts[-1]; c = p['v'].mean(0); f = p['f'][0]; n = face_normal(p['v'][list(f)] - p['v'][f[0]])
    if np.dot(n, c - p['v'][list(f)].mean(0)) < 0: p['f'] = [t[::-1] for t in p['f']]; p['uv'] = [u[::-1] for u in p['uv']]

def hatch_bay():
    z, w = BAYS[0]; f = Frame((1.55, 1.02, z), (0, 0, 1), (0, 1, 0)); o = f.on(0, -.04)
    # level floor and roof out to the wall, cheeks to the ribs
    add(quad(w + .02, .44), FLOOR.on(z, 1.36, -.0015), 'tread', STEEL, 1); add(quad(w, .62), Frame((1.27, 2.055, z), (0, 0, 1), (-1, 0, 0)), 'paint', CREAM, 1)
    for e, d in ((z - w / 2 + .002, 1), (z + w / 2 - .002, -1)):
        for tri in ([(1.13, 0), (1.58, 0), (1.58, .46)], [(1.58, 1.40), (1.58, 2.07), (.94, 2.07)]):
            q = np.array([(x, y, e) for x, y in tri]); n = face_normal(q - q[0]); add(Shape(q, [(0, 1, 2) if n[2] * d > 0 else (2, 1, 0)]), None, 'paint', GREY, 1, up=False)
    # the wall round the opening, then the heavy frame
    for cx, cy, a, b in ((-(w + 1.04) / 4 - .02, 0, (w - 1.04) / 2 + .06, 2.10), ((w + 1.04) / 4 + .02, 0, (w - 1.04) / 2 + .06, 2.10), (0, 1.02, 1.1, .16)): add(quad(a, b), f.on(cx, cy, .002), 'paint', CREAM, 1)
    add(ring(1.04, 1.96, .16, .088, .115, .012, 9, 3), o, 'paint', GREY, 1); add(ring(1.04, 1.96, .16, .030, .128, .006, 9, 2), o, 'metal', STEEL, 1); add(tunnel(1.04, 1.96, .16, -.45, .125, 9), o, 'paint', CREAM, 1, up=False); fix_tunnel(); gasket(o, 1.036, 1.956, .16, -.32, .014); gasket(o, 1.036, 1.956, .16, -.36, .014)
    bolts(o.on(0, 0, .114), [(x, y) for x, y in around(1.04 + .13, 1.96 + .13, .006, .17) if y > -.95], .0075)
    label(o, 'stripes', .036, 0, 1.013, lift=.1165); label(FLOOR.on(z, 1.24, 0, math.pi / 2 * 0), 'stripes', .05, 0, 0); label(Frame((1.35, 1.99, z), (0, 0, 1), (-.35, .9, 0)), 'door', .05, 0, .0, lift=-.02)
    # dogs that hold the leaf, and the arms that let it down
    for y in (-.62, 0, .62):
        for e in (-1, 1): q = o.on(e * .500, y, -.27, tip=-e * math.pi / 2); add(box(.075, .055, .020, .004, 2, .010), q, 'metal', STEEL, 1, True); add(lathe([(.014, 0), (.014, .034), (.009, .038), (.0001, .038)], 14), q.on(.01, 0, .016), 'metal', STEEL, .6, True)
    # the panel beside the hatch: lever, lamp, two buttons
    q = Frame((1.50, 1.16, .235), (0, 0, 1), (0, 1, 0)); add(box(.082, .36, .052, .006, 2, .012), q, 'paint', DARK, 1); q = q.on(0, 0, .052); add(box(.060, .110, .004, .001, 1, .006), q.on(0, -.10), 'metal', STEEL, 1, True); label(q, 'stripes2', .012, 0, -.165, lift=.0012); add(lathe([(.012, 0), (.012, .016), (.008, .018), (.008, .030)], 14), q.on(0, -.10, .004), 'metal', STEEL, .7, True); add(tube(corners([q.to((0, -.10, .030))[0], q.to((0, -.055, .046))[0], q.to((0, .0, .046))[0]], .02), .0075, 10), None, 'paint', RED, 1, True, up=False)
    add(lathe([(.017, 0), (.017, .005), (.015, .008)], 20), q.on(0, .125), 'metal', STEEL, .7, True); add(lathe([(.0145, .004), (.013, .012), (.007, .016), (.0001, .017)], 18), q.on(0, .125), 'lamp', (.80, .10, .05), 1, True, lamp='door lamp'); button(q.on(-.016, .075)); button(q.on(.016, .075), lamp='led green', tint=(.30, .62, .34)); label(q, 'row 2', .0088, 0, .098)
    handrail([(1.545, .55, 1.405), (1.44, .58, 1.405), (1.44, 1.50, 1.405), (1.545, 1.53, 1.405)]); label(Frame((1.546, 1.72, .215), (0, 0, 1), (0, 1, 0)), 'warn', .055); label(o, 'door 2', .030, 0, .62, lift=-.249) if False else None

def ramp():                                                   # the leaf, closed: its inner face looks into the cabin; z = 0 at that face
    f = Frame((1.90, .98, .81), (0, 0, 1), (0, 1, 0)); g = 'ramp'; w, h = 1.030, 1.952
    add(ring(.27, .27, .134, .055, .022, .005, 12), f.on(0, .50), 'metal', STEEL, 1, group=g); bolts(f.on(0, .50, .022), [(.162 * math.cos(t), .162 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]], .006, g); add(tunnel(.27, .27, .134, -.10, .004, 12), f.on(0, .50), 'metal', DARK, 1, up=False, group=g); fix_tunnel(); pane(f.on(0, .50), .27, .27, .134, -.03, 'ramp glass')
    # the leaf with a hole for its round window: a plate in eight pieces round it, then a tread below
    o, hole = rounded(w, h, .155, 9), rounded(.34, .34, .169, 9, 0, .50); k = len(o); a0 = [math.atan2(y - .50, x) for x, y in o]
    def edge(t):                                              # where a ray from the window meets the outline
        c, s = math.cos(t), math.sin(t); best = 9
        for i in range(k):
            (x1, y1), (x2, y2) = o[i], o[(i + 1) % k]; y1 -= .50; y2 -= .50; d = c * (y2 - y1) - s * (x2 - x1)
            if abs(d) > 1e-9: r = (x1 * (y2 - y1) - y1 * (x2 - x1)) / d; q = (x1 * s - y1 * c) / d; best = min(best, r) if r > 0 and -1e-6 <= q <= 1 + 1e-6 else best
        return c * best, s * best + .50
    ts = np.linspace(0, 2 * math.pi, 73)[:-1]; inner = [(.17 * math.cos(t), .17 * math.sin(t) + .50) for t in ts]; outer = [edge(t) for t in ts]; n = len(ts); v = [(x, y, 0) for x, y in inner] + [(x, y, 0) for x, y in outer]; add(Shape(v, [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]), f, 'paint', CREAM, 1, group=g)
    add(sweep([f.to((x, y, -.05))[0] for x, y in o], [(-.05, -.0), (.05, -.0)], closed=True, up=None), None, 'metal', DARK, 1, up=False, group=g) if False else None
    v = [(x, y, z) for z in (0, -.10) for x, y in o]; add(Shape(v, [(i, i + k, (i + 1) % k + k, (i + 1) % k) for i in range(k)], None, None, 40), f, 'metal', DARK, 1, up=False, group=g)
    v = [(x, y, -.10) for x, y in inner] + [(x, y, -.10) for x, y in outer]; add(Shape(v, [((i + 1) % n, (i + 1) % n + n, i + n, i) for i in range(n)]), f, 'paint', WHITE, 1, up=False, group=g)
    for x in (-.40, .40): add(box(.055, h - .30, .024, .005, 2, .012), f.on(x, -.04), 'paint', GREY, 1, group=g); bolts(f.on(x, -.04, .024), [(0, y) for y in np.linspace(-.76, .76, 9)], .006, g)
    for i in range(9): add(box(.70, .030, .020, .005, 2, .006), f.on(0, -.90 + i * .118), 'tread' if False else 'rubber', DARK, 1, group=g); bolts(f.on(0, -.90 + i * .118, .020), [(-.32, 0), (.32, 0)], .0045, g)
    label(f, 'door', .060, 0, .262, group=g); label(f, 'door 2', .042, 0, .200, group=g); label(f, 'stripes', .042, 0, .80, group=g)
    handrail([f.to((-.16, .885, 0))[0], f.to((-.16, .885, .055))[0], f.to((.16, .885, .055))[0], f.to((.16, .885, 0))[0]], ORANGE, .011, group=g)

def bench():                                                  # the right side in front: a place to work, a window over it, and the panel that will not hold
    z, w = BAYS[0]; s = -1; side_window(s, .81, 1.28); f = Frame((-1.55, 0, z), (0, 0, -1), (0, 1, 0))
    for cx, cy, a, b in ((0, .965, w, .19), (-.46, 1.27, .34, .40), (.46, 1.27, .34, .40)): plate(f.on(cx, cy, 0), a - .006, b - .006, CREAM, d=.008, screws=.16)
    top = .86; add(box(w - .02, .52, .030, .006, 3, .02), Frame((-1.29, top - .03, z), (0, 0, -1), (1, 0, 0)).on(0, 0, 0) if False else Frame((-1.29, top - .03, z), (0, 0, 1), (1, 0, 0)), 'plastic', GREY, .8); add(box(w - .02, .014, .034, .004, 2, .004), Frame((-1.035, top - .032, z), (0, 0, 1), (1, 0, 0)), 'metal', STEEL, 1)
    # drawers under it
    d = Frame((-1.115, 0, z), (0, 0, -1), (0, 1, 0)); add(box(w - .06, .76, .02, .004, 1), d.on(0, .43, -.03), 'paint', DARK, 1)
    for (x, y, a, b, name, mark) in ((-.31, .66, .56, .20, 'samples', 'A1'), (.31, .66, .56, .20, 'notebooks', 'A2'), (-.31, .42, .56, .24, 'tools', 'B1'), (.31, .30, .56, .48, 'spares', 'B2'), (-.31, .17, .56, .22, 'batteries', 'B3')): locker(d.on(x, y, -.010), a, b, name, mark, WHITE, 1)
    add(quad(w, .5), Frame((-1.30, .012, z), (0, 0, 1), (1, 0, 0)), 'plastic', BLACK, 1); [plate(Frame((-1.325, .43, z + e * (w / 2 - .022)), (-e, 0, 0), (0, 1, 0)), .42, .80, GREY, d=.012, screws=.2) for e in (-1, 1)]
    # what stands on it
    up = Matrix.Rotation(0, 3, 'X'); T = lambda x, z_, a=0: Frame((x, top, z_), (math.cos(a), 0, -math.sin(a)), (0, 1, 0))
    prop('industrial_microscope', ('industrial_microscope',), T(-1.30, .62, 1.25), .92, .55); prop('clipboard', (), Frame((-1.20, top + .002, 1.02), (.30, 0, -.954), (0, 1, 0)), .82, .5); prop('signal_flashlight', (), Frame((-1.13, top, .30), (.5, 0, -.87), (0, 1, 0)), 1., .4)
    [webbing([(-1.50, top + .003, .62 + e * .15), (-1.44, top + .010, .62 + e * .13), (-1.36, top + .060, .62 + e * .055), (-1.30, top + .062, .62 + e * .045), (-1.22, top + .060, .62 + e * .055), (-1.12, top + .010, .62 + e * .13), (-1.07, top + .003, .62 + e * .15)], .022, up=V(0, 0, 1)) for e in (-1, 1)]; buckle(Frame((-1.10, top + .008, .755), (0, 0, -1), (-1, 0, 0)), .024, .022)
    r = Frame((-1.46, top, 1.12), (0, 0, -1), (1, 0, 0)) if False else Frame((-1.45, top, 1.13), (0, 0, 1), (1, 0, 0)); add(box(.30, .085, .012, .002, 1, .006), r, 'metal', STEEL, 1, True); add(box(.30, .085, .008, .002, 1, .006), r.on(0, 0, .055), 'metal', STEEL, 1, True); [add(tube([r.to((a, b, 0))[0], r.to((a, b, .062))[0]], .0035, 8), None, 'metal', STEEL, .7, True, up=False) for a in (-.14, .14) for b in (-.035, .035)]
    for i in range(6): c = [(.42, .22, .07), (.16, .24, .10), (.50, .36, .20), (.20, .15, .08), (.36, .30, .24), (.10, .16, .13)][i]; q = r.on(-.115 + i * .046, 0, .012); add(lathe([(.0145, 0), (.0155, .003), (.0155, .030 + .012 * (i % 3)), (.0001, .031 + .012 * (i % 3))], 16), q, 'plastic', c, .5, True); add(lathe([(.0165, .001), (.0165, .083), (.013, .090)], 16), q, 'glass', (1, 1, 1), group='glass small', fine=True); add(lathe([(.0160, .088), (.0160, .108), (.0145, .111), (.0001, .111)], 18, 0, 40, lambda a, _, z_: 1 + .03 * (math.cos(a * 18) > 0)), q, 'plastic', BLACK if i % 2 else ORANGE, 1, True)
    # a small lamp on a bent neck
    c = curve([(-1.50, top, 1.36), (-1.50, top + .16, 1.36), (-1.44, top + .30, 1.33), (-1.33, top + .34, 1.27)], .012); add(hose(c, .0065, 10, .006, .10), None, 'metal', DARK, 1, True, up=False); q = Frame((-1.31, top + .335, 1.258), (.9, .2, -.4), (.35, .1, .93)); q = Frame(q.at, q.u, q.v); a = Frame((-1.315, top + .345, 1.262), (.9, 0, -.45), (0, .35, .95) if False else (.40, .30, .86)); down = Frame(a.at, unit(np.cross(V(0, 1, 0), V(.45, -.85, -.3))), np.cross(V(.45, -.85, -.3), unit(np.cross(V(0, 1, 0), V(.45, -.85, -.3))))); add(lathe([(.010, -.035), (.016, -.03), (.022, 0), (.040, .035), (.041, .037), (.038, .034), (.020, .004)], 22), down, 'paint', ORANGE, 1, True, up=False); add(lathe([(.022, .010), (.018, .020), (.0001, .024)], 16), down, 'lamp', (1, .82, .60), 1, True, up=False, lamp='bench')
    add(lathe([(.035, 0), (.035, .008), (.028, .012), (.010, .014)], 20), Frame((-1.50, top, 1.36), (0, 0, 1), (1, 0, 0)), 'metal', DARK, 1, True)
    label(f, 'photo', .115, .47, 1.31, .05, lift=.0095); label(f, 'note', .075, -.47, 1.37, -.07, lift=.0095)
    # above: a frame, circuits behind it, and the cover on two hinges
    g = wall(-1, 2, z, .5); a, b = .62, .44; add(box(w - .01, LONG[2] - .02, .004, .001, 1), g.on(0, 0, -.030), 'metal', DARK, 1); 
    for cx, cy, p, q_ in ((-.485, 0, .28, .80), (.485, 0, .28, .80), (0, .325, .68, .15), (0, -.325, .68, .15)): plate(g.on(cx, cy, 0), p - .004, q_ - .004, WHITE, d=.012, screws=.15)
    add(ring(a, b, .02, .022, .016, .003, 5), g, 'metal', STEEL, 1); add(tunnel(a, b, .02, -.16, .004, 5), g, 'metal', DARK, 1, up=False); fix_tunnel(); add(quad(a, b), g.on(0, 0, -.158), 'metal', DARK, 1)
    lay = Matrix.Rotation(0, 3, 'X'); prop('circuit_board', (), Frame(g.on(-.10, .01, -.150).at, g.u, g.v), .92, .30, Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))), skip=('circuit_board_alpha',))
    for i in range(9): x = .13 + .018 * i; cable([g.to((x, -.21, -.15))[0], g.to((x + .01 * math.sin(i), -.08, -.10 - .008 * (i % 3)))[0], g.to((x - .012, .06, -.115))[0], g.to((x, .21, -.15))[0]], .0042 + .001 * (i % 3), [BLACK, (.32, .05, .03), (.40, .33, .20), (.10, .11, .13)][i % 4], (.3, .72))
    for x, y in ((.17, -.17), (.25, .16)): connector(g.on(x, y, -.158), .014, .04)
def loose_panel():                                            # its own frame: origin on the hinge, y up along the wall, z into the room
    z, w = BAYS[0]; g = wall(-1, 2, z, .5).on(0, .235, .018); f = g.on(0, -.235, 0); a, b = .64, .455; add(box(a, b, .014, .003, 2, .018), f, 'paint', WHITE, 1, group='panel'); add(box(a - .02, b - .02, .003, .001, 1, .014), f.on(0, 0, -.003), 'metal', DARK, 1, group='panel'); [latch(f.on(x, -.185, .014), 'panel') for x in (-.2, .2)]; label(f, 'warn', .06, -.23, .12, lift=.015, group='panel'); label(f, 'placard', .05, .16, .13, lift=.015, group='panel'); label(f, 'n D4', .06, .24, -.10, lift=.015, group='panel'); bolts(f.on(0, 0, .014), [(-.30, .2), (.30, .2), (0, .2)], .0055, 'panel')
    for x in (-.22, .22): add(lathe([(.007, -.04), (.007, .04)], 12).turned(Matrix.Rotation(math.pi / 2, 3, 'Y')), g.on(x, 0, .004), 'metal', STEEL, .8, True, group='panel', up=False)
    return g

def left_mid():                                               # window for the one who looks out sideways, lockers, a soft wall
    z, w = BAYS[1]; side_window(1, -.32, 1.12); f = Frame((1.55, 0, z), (0, 0, 1), (0, 1, 0))
    for cx, cy, a, b, t in ((0, .60, w, .38, 0), (0, 1.405, w, .10, 0)): plate(f.on(cx, cy, 0), a - .006, b - .006, WHITE, d=.010, screws=.19)
    for cx, a in ((-.315, .20), (.375, .08)): plate(f.on(cx, 1.12, 0), a - .004, .64, WHITE, d=.010, screws=.20)
    label(f, 'ship', .16, -.02, .60, lift=.011); q = wall(1, 0, z); locker(q.on(-.21, .03, 0), .405, .44, 'water', 'C1'); locker(q.on(.21, .03, 0), .405, .44, 'rations', 'C2'); s = wall(1, 2, z); add(quad(w, LONG[2]), s.on(0, 0, -.012), 'cloth', PADS, 1)
    add(pad(w - .01, .40, .050, 4, 2, seed=2), s.on(0, .19, -.012), 'cloth', PADS); add(pad(w - .01, .36, .050, 4, 2, seed=5), s.on(0, -.205, -.012), 'cloth', PADS); handrail([(1.545, 1.40, -.70), (1.475, 1.40, -.70), (1.475, 1.40, -.02), (1.545, 1.40, -.02)])
    add(box(.60, .018, .020, .004, 2, .006), s.on(0, -.402, .012), 'metal', DARK, 1); add(box(.56, .009, .003, .001, 1, .004), s.on(0, -.402, .031), 'lamp', (1, .74, .46), 1, lamp='accent')
def right_mid():                                              # strapped cargo on a low bench
    z, w = BAYS[1]; s = -1; f = Frame((-1.55, 0, z), (0, 0, -1), (0, 1, 0)); add(quad(w, 1.06), f.on(0, .93, -.012), 'cloth', PADS, 1); add(pad(w - .01, .52, .052, 4, 3, seed=11), f.on(0, .745, -.012), 'cloth', PADS); add(pad(w - .01, .40, .052, 4, 2, seed=12), f.on(0, 1.215, -.012), 'cloth', PADS); label(f, 'notice', .20, .22, 1.23, .02, lift=.045); add(box(.215, .215, .004, .001, 1, .004), f.on(.22, 1.23, .040, .02), 'metal', STEEL, 1, True)
    q = Frame((-1.16, 0, z), (0, 0, -1), (0, 1, 0)); add(box(w - .02, .40, .03, .005, 2, .01), q.on(0, .205, -.03), 'paint', GREY, 1); locker(q.on(-.205, .21, 0), .39, .33, 'suit care', 'A3'); locker(q.on(.205, .21, 0), .39, .33, 'air filter', '07', vents=6); add(box(w - .02, .44, .022, .005, 2, .015), Frame((-1.36, .405, z), (0, 0, 1), (1, 0, 0)), 'metal', STEEL, 1)
    T = lambda x, y, z_, a: Frame((x, y, z_), (math.cos(a), 0, -math.sin(a)), (0, 1, 0)); prop('metal_toolbox', ('metal_toolbox', 'metal_toolbox_lid', 'metal_toolbox_handle', 'metal_toolbox_handle_latch_l', 'metal_toolbox_handle_latch_r', 'metal_toolbox_tray'), T(-1.36, .427, -.57, -math.pi / 2), .9, .5); prop('medical_box', (), T(-1.37, .427, -.14, -math.pi / 2 + .05), .78, 1)
    for zz, hi, a, b in ((-.64, .614, -1.475, -1.245), (-.50, .614, -1.475, -1.245), (-.24, .5145, -1.515, -1.225), (-.04, .5145, -1.515, -1.225)): webbing([(a - .022, .430, zz), (a - .003, hi - .012, zz), (a + .012, hi, zz), ((a + b) / 2, hi + .003, zz), (b - .012, hi, zz), (b + .003, hi - .012, zz), (b + .018, .430, zz)], .030, up=V(0, 0, 1), soft=False); buckle(Frame((b + .012, hi - .06, zz), (0, 0, -1), (0, 1, 0)), .032, .028)
    g = wall(-1, 2, z); add(quad(w, LONG[2]), g.on(0, 0, -.004), 'plastic', BLACK, 1); [locker(g.on(x, y, 0), .405, .375, n, m, WHITE, sd) for x, y, n, m, sd in ((-.208, .195, 'first aid', '', 1), (.208, .195, 'tools', 'C1', -1), (-.208, -.195, 'samples', 'C2', 1), (.208, -.195, 'spares', 'B1', -1))]; label(g.on(-.29, .13, .017), 'cross', .06)
    add(box(.60, .018, .020, .004, 2, .006), g.on(0, -.402, .012), 'metal', DARK, 1); add(box(.56, .009, .003, .001, 1, .004), g.on(0, -.402, .031), 'lamp', (1, .74, .46), 1, lamp='accent')
def rack():                                                   # left behind: the electronics
    z, w = BAYS[2]; f = Frame((1.55, 0, z), (0, 0, 1), (0, 1, 0)); add(quad(w, 1.08), f.on(0, .93, -.03), 'plastic', BLACK, 1)
    for x in (-.405, .405): add(box(.026, 1.06, .030, .003, 1), f.on(x, .93, -.004), 'metal', STEEL, 1); bolts(f.on(x, .93, .026), [(0, y) for y in np.arange(-.50, .51, .0445)], .0034)
    def unit_(y, h, tint=DARK):
        q = f.on(0, y, .010); add(box(.775, h - .006, .012, .002, 1, .004), q, 'paint', tint, 1); q = q.on(0, 0, .012); bolts(q, [(sx * .376, sy * (h / 2 - .016)) for sx in (-1, 1) for sy in (-1, 1)], .0040)
        for sx in (-1, 1): add(tube(corners([q.to((sx * .345, -h * .28, 0))[0], q.to((sx * .345, -h * .28, .032))[0], q.to((sx * .345, h * .28, .032))[0], q.to((sx * .345, h * .28, 0))[0]], .010, 4), .0048, 9), None, 'metal', STEEL, .7, True, up=False)
        return q
    q = unit_(1.36, .18); screen(q.on(-.18, 0), .22, .12, (0, 0, .25, .25)); [knob(q.on(.02 + i * .062, .032), .0125, i * 1.3) for i in range(4)]; [toggle(q.on(.0 + i * .036, -.045), i % 3 != 1) for i in range(8)]; label(q, 'row 0', .010, .126, -.018)
    q = unit_(1.205, .125, GREY); louvres(q.on(-.14, 0), .34, .075); [led(q.on(.09 + i * .022, .022), ['led green', 'led green', 'led amber'][i % 3]) for i in range(9)]; [button(q.on(.10 + i * .03, -.022), tint=GREY) for i in range(6)]
    q = f.on(0, .985, -.02); add(box(.775, .305, .004, .001, 1), q, 'metal', DARK, 1); add(box(.775, .20, .012, .003, 2, .006), Frame(q.to((0, -.142, .09))[0], q.u, -q.n), 'metal', STEEL, 1); prop('vintage_radio_transceiver', ('vintage_radio_transceiver', 'vintage_radio_transceiver_dial'), Frame(q.to((-.17, -.130, .105))[0], q.u, q.v), 1.08, .5); [webbing([q.to((x, -.128, .02))[0], q.to((x, .02, .02))[0], q.to((x, .030, .05))[0], q.to((x, .030, .185))[0], q.to((x, .02, .205))[0], q.to((x, -.12, .205))[0]], .022, tint=DARK, up=V(0, 0, 1), soft=False) for x in (-.27, -.07)]; prop('power_box_01', ('power_box_01_box',), Frame(q.to((.17, -.15, .012))[0], q.u, q.v) if False else Frame(q.to((.17, -.105, .055))[0], q.u, q.v), .46, .25); label(f, 'placard', .038, .17, 1.105, lift=.016)
    q = unit_(.745, .17); [gauge(q.on(-.26 + i * .115, .0), i, .044, -2 + i * 1.4) for i in range(3)]; [toggle(q.on(.075 + i * .04, .035), i % 2 == 0, i > 3) for i in range(6)]; [button(q.on(.075 + i * .04, -.040), lamp=['led amber', '', 'led green'][i % 3], tint=[(.85, .42, .10), GREY, (.30, .62, .34)][i % 3]) for i in range(6)]; label(q, 'row 3', .0105, .175, -.004)
    q = unit_(.555, .19, WHITE); louvres(q.on(.12, 0), .36, .13); label(q, 'batteries', .024, -.20, .045); [connector(q.on(-.28 + i * .055, -.035), .014, .034) for i in range(4)]
    for i in range(4): a = q.to((-.28 + i * .055, -.035, .034))[0]; b = q.to((-.30 + i * .02, -.16, .045))[0]; cable([a, (a + b) / 2 + V(-.045, -.012, 0), b, q.to((-.31 + i * .02, -.26, .0))[0]], .0060, [BLACK, (.30, .05, .03), BLACK, (.11, .11, .12)][i])
    g = wall(1, 0, z); locker(g.on(-.21, .03, 0), .405, .44, 'batteries', 'B1', WHITE, 1, 5); locker(g.on(.21, .03, 0), .405, .44, 'notebooks', 'B2'); s = wall(1, 2, z); add(quad(w, LONG[2]), s.on(0, 0, -.012), 'cloth', PADS, 1); add(pad(w - .01, .40, .050, 4, 2, seed=21), s.on(0, .19, -.012), 'cloth', PADS); add(pad(w - .01, .36, .050, 4, 2, seed=22), s.on(0, -.205, -.012), 'cloth', PADS); add(box(.60, .018, .020, .004, 2, .006), s.on(0, -.402, .012), 'metal', DARK, 1); add(box(.56, .009, .003, .001, 1, .004), s.on(0, -.402, .031), 'lamp', (1, .74, .46), 1, lamp='accent')
def pipes():                                                  # right behind: air, water, the extinguisher, a mask
    z, w = BAYS[2]; f = Frame((-1.55, 0, z), (0, 0, -1), (0, 1, 0)); plate(f.on(0, .93, -.010), w - .006, 1.05, CREAM, d=.010, screws=.21)
    for i, (x, r, t, k) in enumerate(((-.36, .022, WHITE, 'paint'), (-.295, .016, ORANGE, 'paint'), (-.24, .016, STEEL, 'metal'), (-.19, .011, STEEL, 'metal'))):
        o = .045 + r; pipe([f.to((x, .36, o - .06))[0], f.to((x, .42, o))[0], f.to((x, 1.42, o))[0], f.to((x + .05, 1.50, o - .03))[0]], r, t, k, [(f.to((x, y, o))[0], V(0, 1, 0)) for y in ((.52, 1.30) if i % 2 else (.62, 1.18))]); [add(box(.030 + 2 * r, .018, .012 + o + r * .3, .002, 1), f.on(x, y), 'metal', DARK, 1, True) for y in (.47, 1.36)]
        if i < 3: label(f.on(x, .80 + .13 * i, o + r + .0006, math.pi / 2), 'pipe %d' % i, .022)
    valve(f.on(-.36, 1.02, .085)); valve(f.on(-.24, .72, .070), .028, (.10, .16, .20)); gauge(f.on(-.295, 1.13, .090), 0, .034); add(lathe([(.010, 0), (.010, .03)], 10), f.on(-.295, 1.13, .062), 'metal', STEEL, .7, True)
    prop('korean_fire_extinguisher_01', (), Frame(f.to((.20, .43, .135))[0], f.u, f.v), .84, .5, skip=('korean_fire_extinguisher_01_glass',)); [webbing([f.to((.05, y, .01))[0], f.to((.075, y, .12))[0], f.to((.20, y, .205))[0], f.to((.325, y, .12))[0], f.to((.35, y, .01))[0]], .024, tint=DARK, up=V(0, 1, 0)) for y in (.62, .83)]
    prop('old_gas_mask', (), Frame(f.to((.17, .50, .085))[0], f.u, f.v), .74, .35); add(lathe([(.012, 0), (.012, .012), (.005, .014), (.005, .055), (.009, .056), (.009, .062), (.0001, .063)], 12), f.on(.17, 1.33), 'metal', STEEL, .7, True); label(f, 'danger', .034, -.05, .60, lift=.001)
    g = wall(-1, 0, z); locker(g.on(0, .03, 0), .82, .44, 'water', '07', GREY, 1, 7); s = wall(-1, 2, z); add(quad(w, LONG[2]), s.on(0, 0, -.004), 'plastic', BLACK, 1); [locker(s.on(x, .20, 0), .405, .37, n, m, WHITE, q) for x, n, m, q in ((-.208, 'air filter', 'A1', 1), (.208, 'rations', 'A2', -1))]; add(pad(w - .01, .38, .050, 4, 2, seed=31), s.on(0, -.20, -.012), 'cloth', PADS); add(box(.60, .018, .020, .004, 2, .006), s.on(0, -.402, .012), 'metal', DARK, 1); add(box(.56, .009, .003, .001, 1, .004), s.on(0, -.402, .031), 'lamp', (1, .74, .46), 1, lamp='accent')
def lockers():                                                # left rear: a wall of lockers and a net with bags
    z, w = BAYS[3]; f = Frame((1.55, 0, z), (0, 0, 1), (0, 1, 0)); add(quad(w, 1.08), f.on(0, .93, -.004), 'plastic', BLACK, 1)
    for i, (n, m) in enumerate((('tools', 'A1'), ('samples', 'A2'), ('spares', 'B1'), ('suit care', 'B2'))): locker(f.on(-.208 + .416 * (i % 2), 1.20 - .52 * (i // 2)), .405, .505, n, m, WHITE if i != 2 else ORANGE, 1 - 2 * (i % 2), 5 if i == 3 else 0)
    g = wall(1, 0, z); locker(g.on(0, .03, 0), .82, .44, 'rations', 'D4'); s = wall(1, 2, z); add(quad(w, LONG[2]), s.on(0, 0, -.012), 'cloth', PADS, 1); add(pad(w - .01, .40, .050, 4, 2, seed=41), s.on(0, .19, -.012), 'cloth', PADS); add(pad(w - .01, .36, .050, 4, 2, seed=42), s.on(0, -.205, -.012), 'cloth', PADS); add(box(.60, .018, .020, .004, 2, .006), s.on(0, -.402, .012), 'metal', DARK, 1); add(box(.56, .009, .003, .001, 1, .004), s.on(0, -.402, .031), 'lamp', (1, .74, .46), 1, lamp='accent')
def berth():                                                  # right rear: where one slept for eleven years
    z, w = BAYS[3]; f = Frame((-1.55, .93, z), (0, 0, -1), (0, 1, 0)); add(quad(w, 1.08), f.on(0, 0, -.02), 'paint', GREY, 1); add(ring(.60, .84, .20, .095, .050, .012, 10, 3), f, 'paint', WHITE, 1); bolts(f.on(0, 0, .049), [(x, y) for x, y in around(.74, .98, .010, .19) if abs(x) + abs(y) < .76], .006); gasket(f, .600, .84, .20, .040, .010)
    add(tunnel(.60, .84, .20, -.16, .03, 10), f, 'cloth', PADS, 1, up=False); fix_tunnel(); add(pad(.62, .86, .06, 3, 4, seed=51), f.on(0, 0, -.18), 'cloth', PADS); add(cushion(.36, .20, .05, .06, .02, seed=3), f.on(0, .25, -.125), 'cloth', (.55, .53, .48)); 
    for y in (-.05, -.25): webbing([f.to((-.31, y, -.06))[0], f.to((-.15, y - .01, -.09))[0], f.to((.0, y - .015, -.085))[0], f.to((.15, y - .01, -.09))[0], f.to((.31, y, -.06))[0]], .045, up=V(0, 1, 0))
    add(box(.34, .016, .010, .003, 1, .006), f.on(0, .395, -.09, lean=.9), 'lamp', (1, .74, .46), 1, lamp='accent')
    label(f, 'sleep', .045, -.0, .475, lift=.051); label(f, 'sleep 2', .024, .0, -.472, lift=.051); q = f.on(.355, .05, .05); add(box(.052, .15, .010, .002, 1, .008), q, 'plastic', DARK, 1, True); [led(q.on(0, .045 - i * .025, .010), 'led green') for i in range(3)]; button(q.on(0, -.045, .010))
    g = wall(-1, 0, z); locker(g.on(0, .03, 0), .82, .44, 'suit care', 'C1'); s = wall(-1, 2, z); add(quad(w, LONG[2]), s.on(0, 0, -.012), 'cloth', PADS, 1); add(pad(w - .01, .40, .050, 4, 2, seed=61), s.on(0, .19, -.012), 'cloth', PADS); add(pad(w - .01, .36, .050, 4, 2, seed=62), s.on(0, -.205, -.012), 'cloth', PADS); add(box(.60, .018, .020, .004, 2, .006), s.on(0, -.402, .012), 'metal', DARK, 1); add(box(.56, .009, .003, .001, 1, .004), s.on(0, -.402, .031), 'lamp', (1, .74, .46), 1, lamp='accent')

def beacon(f, lamp):
    add(lathe([(.062, 0), (.062, .012), (.055, .020), (.050, .022)], 32), f, 'metal', DARK, 1, True); add(lathe([(.046, .018), (.046, .060), (.040, .078), (.024, .088), (.0001, .091)], 32), f, 'lamp', (.75, .055, .025), 1, True, lamp=lamp)
    for i in range(4): t = i * math.pi / 2 + .4; add(tube(corners([f.to((.054 * math.cos(t), .054 * math.sin(t), .02))[0], f.to((.054 * math.cos(t), .054 * math.sin(t), .088))[0], f.to((.0, .0, .102))[0]], .03, 5), .0026, 7), None, 'metal', STEEL, .8, True, up=False)
def bulkhead():
    f = REAR; o = [(x, y) for x, y in P[:4]] + [(0, 2.16)] + [(-x, y) for x, y in P[3::-1]]; add(Shape([(x * 1.06, (y - 1.08) * 1.08 + 1.08, -.03) for x, y in o], [tuple(range(len(o)))]), f, 'plastic', BLACK, 1)
    h = f.on(0, .98); w, hh, r = .74, 1.62, .24; add(ring(w, hh, r, .075, .060, .012, 10, 3), h, 'paint', GREY, 1); bolts(h.on(0, 0, .058), [(x, y) for x, y in around(w + .10, hh + .10, .012, .17)if abs(x) / (w / 2 + .05) + abs(y) / (hh / 2 + .05) < 1.78], .0075); gasket(h, w, hh, r, .036, .012)
    add(box(w - .012, hh - .012, .030, .010, 3, r - .006, n=10), h, 'paint', WHITE, 1); add(ring(w - .26, .50, .10, .024, .012, .004, 8), h.on(0, .40, .030), 'paint', WHITE, 1); add(ring(w - .26, .50, .10, .024, .012, .004, 8), h.on(0, -.42, .030), 'paint', WHITE, 1)
    q = h.on(0, -.02, .030); add(lathe([(.085, 0), (.085, .010), (.070, .016), (.040, .018), (.030, .040), (.026, .055)], 32), q, 'metal', STEEL, 1); a = np.linspace(0, 2 * math.pi, 41)[:-1]; g = q.on(0, 0, .058); add(sweep([g.to((.135 * math.cos(t), .135 * math.sin(t), .012))[0] for t in a], [(.012 * math.cos(t), .012 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]], closed=True, sharp=80), None, 'paint', ORANGE, 1, up=False); [add(tube([g.to((.02 * math.cos(t), .02 * math.sin(t), .0))[0], g.to((.135 * math.cos(t), .135 * math.sin(t), .012))[0]], .009, 10), None, 'metal', STEEL, 1, True, up=False) for t in (.5, 2.594, 4.689)]
    label(h, 'n 07', .16, -.0, .42, lift=.0315); label(h, 'caution', .045, 0, -.42, lift=.0315); label(h, 'ship small', .075, 0, .685, lift=.0315)
    for s in (1, -1):                                         # pads and pipes at its sides
        a = [(s * .47, .04), (s * 1.10, .04), (s * 1.48, .44), (s * 1.48, .92), (s * .47, .92)]; b = [(s * .47, .94), (s * 1.48, .94), (s * 1.48, 1.44), (s * .98, 1.96), (s * .47, 1.96)]
        for k, (poly, t) in enumerate(((a, WHITE), (b, CREAM))): poly = poly if s > 0 else poly[::-1]; add(prism(poly, .014, .003, 2, .016), f, 'paint', t, 1); c = np.mean(poly, 0); bolts(f.on(0, 0, .014), [tuple(np.array(p) + (c - np.array(p)) * .055) for p in poly] + [tuple((np.array(poly[i]) + np.array(poly[(i + 1) % 5])) / 2 * .955 + c * .045) for i in range(5)], .005)
        louvres(f.on(s * .92, .30, .014), .40, .16, .015); pipe([(s * .56, .02, BACK + .06), (s * .56, 1.88, BACK + .06), (s * .56, 1.99, BACK + .0)], .015, STEEL if s > 0 else ORANGE, 'metal' if s > 0 else 'paint', [((s * .56, y, BACK + .06), V(0, 1, 0)) for y in (.5, 1.2)]); [add(box(.055, .016, .055, .002, 1), f.on(s * .56, y, .014), 'metal', DARK, 1, True) for y in (.35, 1.05, 1.65)]
        handrail([(s * .72, 1.10, BACK + .01), (s * .72, 1.10, BACK + .075), (s * .72, 1.62, BACK + .075), (s * .72, 1.62, BACK + .01)])
    q = f.on(1.02, 1.30, .014); add(box(.30, .22, .040, .006, 2, .012), q, 'paint', DARK, 1); [gauge(q.on(-.075 + .15 * i, .04, .040), i, .040, -1.2 + i) for i in range(2)]; [toggle(q.on(-.10 + i * .04, -.065, .040), i != 2) for i in range(6)]; label(q, 'row 1', .0095, 0, -.032, lift=.041)
    label(f, 'arrow', .05, -1.05, 1.52, math.pi, lift=.015); label(f, 'n 07', .14, -1.05, 1.28, lift=.015); beacon(Frame((0, 1.93, BACK + .03), (1, 0, 0), (0, .3, -.95) if False else (0, 0, -1)).on(0, 0, 0) if False else Frame((.0, 1.955, BACK + .055), (1, 0, 0), (0, .96, .28) if False else (0, .90, -.43)), 'alarm rear'); label(f, 'stripes2', .035, 0, 1.915, lift=.004)

def nose():
    F = lambda pts: Frame((V(*pts[0]) + V(*pts[1]) + V(*pts[2]) + V(*pts[3])) / 4, unit((V(*pts[1]) - V(*pts[0]))), unit((V(*pts[3]) + V(*pts[2])) / 2 - (V(*pts[0]) + V(*pts[1])) / 2))
    panes = {'front': [[.82, .88, 2.72], [-.82, .88, 2.72], [-.70, 1.90, 2.00], [.70, 1.90, 2.00]], 'left': [[1.55, .88, 1.85], [.90, .88, 2.66], [.78, 1.90, 1.94], [1.22, 1.90, 1.50]], 'right': [[-.90, .88, 2.66], [-1.55, .88, 1.85], [-1.22, 1.90, 1.50], [-.78, 1.90, 1.94]]}
    for k, p in panes.items():
        p = [V(*x) for x in p]; n = unit(np.cross(p[1] - p[0], p[3] - p[0])); n = n if np.dot(n, V(0, 1.2, 0) - p[0]) > 0 else -n; add(Shape(p, [(0, 1, 2, 3)]), None, 'glass', (1, 1, 1), group='glass', up=False)
        c = sum(p) / 4; line = corners([p[0] + (p[1] - p[0]) * .5, p[1], p[2], p[3], p[0], p[0] + (p[1] - p[0]) * .50], .07, 6); sec = [(-.045, -.055), (.030, -.055), (.040, -.045), (.040, .010), (.028, .022), (.010, .022), (.006, .016), (-.045, .016)]
        add(sweep(line, sec, up=n, sharp=40, wear=[0, 1, 1, 1, 1, 0, 0, 0]), None, 'paint', DARK, 1, up=False); q = [x + (c - x) * .035 + n * .010 for x in line]; add(sweep(q, [(.009 * math.cos(t), .009 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]], sharp=80), None, 'plastic', BLACK, 1, True, up=False)
        far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        for t in np.arange(.08, far[-1], .14): q = V(*[np.interp(t, far, line[:, i]) for i in range(3)]); out = unit(q - c - n * np.dot(q - c, n)); add_bolt = Frame(q + out * .008 + n * .022, unit(np.cross(out, n)), out); bolts(add_bolt if np.dot(add_bolt.n, n) > 0 else Frame(add_bolt.at, -add_bolt.u, add_bolt.v), [(0, 0)], .0058)
    # what closes the gaps: over the panes to the roof, beside them to the wall, below them behind the dash
    def patch(pts, tint=GREY, kind='paint', n=None):
        q = np.array(pts, float); m = face_normal(q - q[0]); m = m if np.dot(m, V(0, 1.2, .6) - q.mean(0)) > 0 else -m; same = np.dot(face_normal(q - q[0]), m) > 0; add(Shape(q, [tuple(range(len(q))) if same else tuple(range(len(q)))[::-1]]), None, kind, tint, 1, up=False)
    patch([(.80, 1.88, 2.03), (-.80, 1.88, 2.03), (-.98, 2.07, 1.46), (0, 2.17, 1.46), (.98, 2.07, 1.46)])
    for s in (1, -1):
        patch([(s * .74, 1.88, 2.0), (s * 1.26, 1.88, 1.46), (s * .98, 2.07, 1.46)]); [patch(t) for t in ([(s * 1.23, 1.91, 1.52), (s * 1.575, .84, 1.88), (s * 1.575, .84, 1.44)], [(s * 1.23, 1.91, 1.52), (s * 1.575, .84, 1.44), (s * 1.575, 1.46, 1.44)], [(s * 1.23, 1.91, 1.52), (s * 1.575, 1.46, 1.44), (s * 1.14, 1.92, 1.44)])]; patch([(s * .72, 1.92, 2.02), (s * .84, 1.92, 1.94), (s * .97, .84, 2.70), (s * .80, .84, 2.78)], DARK); patch([(s * 1.62, .90, 1.80), (s * .86, .90, 2.74), (s * .86, -.02, 2.74), (s * 1.62, -.02, 1.80)], DARK, 'metal'); patch([(s * 1.60, .92, 1.44), (s * 1.60, .92, 1.92), (s * 1.60, -.02, 1.92), (s * 1.16, -.02, 1.44)], DARK, 'metal')
    patch([(.95, .90, 2.74), (-.95, .90, 2.74), (-.95, -.02, 2.74), (.95, -.02, 2.74)], DARK, 'metal')
    # lamps and cover over the head, with the switches that lie overhead
    q = Frame((0, 2.02, 1.02), (-1, 0, 0), (0, .10, .99)); q = Frame((0, 2.085, .93), (-1, 0, 0), (0, -.13, .99)); add(box(.34, .92, .055, .010, 3, .03), Frame(q.at + V(0, .035, 0), q.u, q.v) if q.n[1] < 0 else Frame(q.at, -q.u, q.v), 'paint', DARK, 1); q = q if q.n[1] < 0 else Frame(q.at, -q.u, q.v); q = q.on(0, 0, .021)
    for r in range(5): [toggle(q.on(-.13 + i * .037, -.36 + r * .115), (i * 3 + r) % 4 != 0, r == 4 and i > 4) for i in range(8)]; label(q, 'row %d' % (r % 4), .0100, 0, -.36 + r * .115 + .030)
    [knob(q.on(-.11 + i * .073, .205), .014, i * .9) for i in range(4)]; [button(q.on(-.13 + i * .037, .29), lamp=['led amber', '', '', 'led green'][i % 4], tint=[(.85, .42, .10), GREY, GREY, (.30, .62, .34)][i % 4]) for i in range(8)]; [led(q.on(-.13 + i * .037, .335), 'led green' if i % 5 else 'led amber') for i in range(8)]; label(q, 'stripes2', .012, 0, -.435)
    beacon(Frame((0, 1.985, 1.60), (1, 0, 0), (0, -.32, .95)) if Frame((0, 1.985, 1.60), (1, 0, 0), (0, -.32, .95)).n[1] < 0 else Frame((0, 1.985, 1.60), (-1, 0, 0), (0, -.32, .95)), 'alarm front')
    top = Frame((0, 1.975, 1.745), (-1, 0, 0), (0, -.316, .949)); top = top if top.n[1] < 0 else Frame(top.at, -top.u, top.v)
    for e in (-1, 1): add(box(.46, .17, .016, .005, 2, .03), top.on(e * .50, .165, .012, lean=.10), 'leather', DARK, 1); [add(lathe([(.009, 0), (.009, .030), (.0001, .031)], 12), top.on(e * .50 + k * .17, .075, 0), 'metal', STEEL, .8, True) for k in (-1, 1)]; louvres(top.on(e * .60, -.12, 0), .22, .085, .012); label(top, 'notice' if False else 'placard', .040, e * .285, -.155, lift=.001)
    add(lathe([(.062, 0), (.062, .008), (.056, .012), (.052, .012)], 32), top.on(.20, .135, 0), 'metal', DARK, 1, True); [bolts(top.on(.20 + .0125 * i, .135 + .0125 * j, .010), [(0, 0)], .0030, tint=BLACK) for i in range(-3, 4) for j in range(-3, 4) if i * i + j * j < 13]
    [cable([(x, 2.05, 1.40), (x + .01, 2.035, 1.55), (x * 1.02, 1.985, 1.72), (x * 1.04, 1.925, 1.93)], .006, t, (.25, .6, .9)) for x, t in ((.045, BLACK), (.062, (.30, .06, .03)), (-.075, BLACK))]
    handrail([(.52, 2.0, 1.72), (.52, 1.93, 1.66), (.28, 1.93, 1.66), (.28, 2.0, 1.72)]); handrail([(-.52, 2.0, 1.72), (-.52, 1.93, 1.66), (-.28, 1.93, 1.66), (-.28, 2.0, 1.72)])

def console():
    # its outline from the side (z, y): knees, deck of switches, screens, hood
    side = [(1.42, .02), (1.30, .56), (1.28, .64), (1.31, .665), (1.72, .745), (1.90, .925), (1.99, .975), (2.72, .875)]
    def face(a, b, x0=-.62, x1=.62): c = V(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); f = Frame(c + V((x0 + x1) / 2, 0, 0), (-1, 0, 0), (0, b[1] - a[1], b[0] - a[0])); return f
    W = 1.24
    knee = face(side[0], (1.292, .650)); add(box(W, .64, .012, .004, 2, .01), knee, 'paint', GREY, 1)
    body = [(1.44, .02), (1.312, .655), (1.722, .733), (1.908, .915), (1.96, .930), (2.74, .840), (2.74, .02)]; pts = [(-z, y) for z, y in body]; pts = pts if face_normal(np.array([(*p, 0) for p in pts]))[2] > 0 else pts[::-1]; add(prism(pts, 1.24, 0, 1, 0, True), Frame((-.62, 0, 0), (0, 0, -1), (0, 1, 0)), 'plastic', BLACK, 1, up=False)
    G = Frame((0, 0, 0), (1, 0, 0), (0, 0, -1))
    def solid(foot, lo, hi, kind, tint, b=.006): pts = [(x, -z) for x, z in foot]; pts = pts if face_normal(np.array([(*p, 0) for p in pts]))[2] > 0 else pts[::-1]; add(prism(pts, hi - lo, b, 2, .014), G.on(0, 0, lo), kind, tint, 1); bolts(knee.on(0, 0, .012), around(W, .56, .02, .2), .005); louvres(knee.on(-.34, .02, .012), .34, .20, .016); louvres(knee.on(.34, .02, .012), .34, .20, .016); label(knee, 'ship small', .055, 0, .15, lift=.013); add(tube([(-.62, .640, 1.285), (.62, .640, 1.285)], .020, 16), None, 'leather', BLACK, 1, up=False)
    deck = face(side[3], side[4]); L = math.dist(side[3], side[4]); add(box(W, L + .01, .014, .004, 2, .008), deck.on(0, 0, -.014), 'paint', DARK, 1)
    pan = face(side[4], side[5]); M = math.dist(side[4], side[5]); add(box(W, M + .015, .014, .004, 2, .008), pan.on(0, 0, -.014), 'paint', DARK, 1)
    # screens: wide one ahead, two beside it
    screen(pan, .36, .185, (.25, .25, .5, .5)); screen(pan.on(-.37, 0), .25, .185, (0, .25, .25, .5)); screen(pan.on(.37, 0), .25, .185, (.75, .25, .25, .5)); [knob(pan.on(s * (.215 + .0), y), .009, y * 40, False) for s in (-1, 1) for y in (-.07, -.035, 0, .035, .07)]; bolts(pan, [(sx * .605, sy * .11) for sx in (-1, 1) for sy in (-1, 0, 1)], .0045)
    # deck: a field of warnings, rows of switches, knobs, the attitude ball's place taken by a trackball
    a = deck.on(0, .115); add(ring(.40, .085, .006, .008, .008, .002, 3), a, 'plastic', BLACK, 1, True); X = -.40 / 2
    for i in range(10):
        for j in range(3): add(box(.0375, .0255, .006, .0015, 2, .002), a.on(X + .02 + i * .040, -.0283 + j * .0283), 'screen', (1, 1, 1), 1, True, lamp='screens'); p = parts[-1]; q = np.array(p['v']); l = a.on(X + .02 + i * .040, -.0283 + j * .0283); xy = np.stack([(q - l.at) @ l.u / .0375 + .5, (q - l.at) @ l.v / .0255 + .5], -1); p['uv'] = [np.stack([.25 + (i + xy[list(t)][:, 0] * .96 + .02) * .05, .80 + (j + xy[list(t)][:, 1] * .96 + .02) * .0333], -1) for t in p['f']]
    for s in (-1, 1):
        for r, y in enumerate((.135, .075, .015)):
            [toggle(deck.on(s * .425 + (-.14 + i * .040), y), (i + r) % 3 != 0, r == 0 and i > 5) for i in range(8)]; label(deck, 'row %d' % ((r + (s > 0)) % 4), .0104, s * .425, y + .029)
        [knob(deck.on(s * .425 + (-.12 + i * .080), -.055), .015, i * 1.1 + s) for i in range(4)]; [button(deck.on(s * .425 + (-.14 + i * .040), -.115), .024, .016, ['', 'led amber', '', 'led green'][(i + (s > 0)) % 4], [GREY, (.85, .42, .10), GREY, (.30, .62, .34)][(i + (s > 0)) % 4]) for i in range(8)]
    add(ring(.10, .10, .049, .012, .008, .003, 8), deck.on(0, -.055), 'metal', STEEL, 1, True); add(lathe([(.049, 0), (.046, .014), (.036, .027), (.020, .034), (.0001, .036)], 28), deck.on(0, -.055), 'plastic', ORANGE, .5, True); [button(deck.on(x, y), .026, .018, tint=GREY) for x in (-.13, -.09, .09, .13) for y in (-.075, -.035)]; [button(deck.on(x, .035), .030, .018, 'led amber' if x == 0 else '', (.85, .42, .10) if x == 0 else GREY) for x in (-.16, -.12, -.08, -.04, 0, .04, .08, .12, .16)]
    # the hood of stitched leather, and the top behind it that lies in the light of the panes
    hood = [V(0, y, z) for z, y in ((1.895, .930), (1.885, .965), (1.915, .992), (2.02, .990), (2.35, .945), (2.76, .880))]; c = curve(hood, .025); n = len(c); xs = np.linspace(-.86, .86, 60); v, uv, f = [], [], []; far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    for j in range(n):
        for x in xs: t = abs(x); v.append((x, c[j][1] - .035 * max(0, t - .5) ** 1.5 + .0010 * float(noise2(np.array(x * 30), np.array(far[j] * 30))), c[j][2] - .0 * t)); uv.append((x, far[j]))
    m = len(xs); f = [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(n - 1) for i in range(m - 1)]; s = Shape(v, f, [np.array([uv[k] for k in t]) for t in f], None, 80); k = face_normal(s.v[list(f[len(f) // 2])] - s.v[f[len(f) // 2][0]]); s = s if k[1] > 0 else Shape(s.v, [t[::-1] for t in f], [u[::-1] for u in s.uv], None, 80); add(s, None, 'leather', DARK, 1, up=False)
    for z in (1.93, 1.945): i = int(np.argmin(np.abs(c[:, 2] - z) + (np.arange(n) < 3) * 9)); add(tube([(x, c[i][1] - .035 * max(0, abs(x) - .5) ** 1.5 + .0012, c[i][2]) for x in np.linspace(-.84, .84, 60)], .0011, 5), None, 'web', KHAKI, 1, True, up=False, wear=0)
    # wings to both walls
    for s in (1, -1):
        A, B, C, D = V(s * .62, .665, 1.31), V(s * 1.40, .665, 1.60), V(s * 1.50, .716, 1.90), V(s * .62, .745, 1.72); q = [A, B, C, D]; u = unit((B - A)) * -s; f = Frame((A + B + C + D) / 4, u, unit((D + C) / 2 - (A + B) / 2)); f = f if f.n[1] > 0 else Frame(f.at, -f.u, f.v); pts = [((x - f.at) @ f.u, (x - f.at) @ f.v) for x in q]; pts = pts if face_normal(np.array([(*p, 0) for p in pts]))[2] > 0 else pts[::-1]; add(prism(pts, .014, .004, 2, .012), f.on(0, 0, -.014), 'paint', DARK, 1)
        for r in range(2): [toggle(f.on(-.24 + i * .045, .085 - r * .075), (i + r) % 4 != 1) for i in range(11)]; label(f, 'row %d' % (r + (s > 0)), .0112, -.04, .085 - r * .075 + .030)
        [gauge(f.on(-.22 + i * .115, -.085), (i + (s > 0)) % 3, .036, -2 + i * .9) for i in range(3)]; [knob(f.on(.15 + i * .06, -.075), .014, i) for i in range(2)]
        solid([(s * .622, 1.325), (s * 1.41, 1.615), (s * 1.53, 1.90), (s * 1.53, 2.0), (s * .95, 2.70), (s * .622, 2.70)], .02, .648, 'paint', GREY)
        solid([(s * .622, 1.735), (s * 1.50, 1.912), (s * 1.60, 1.97), (s * .98, 2.72), (s * .622, 2.72)], .60, .925, 'leather', DARK, .022)
        g = Frame((s * .985, .840, 1.8065), (0, 0, 0) if False else unit(V(-.878, 0, -.177 * s)) if s > 0 else unit(V(-.878, 0, .177)), (0, 1, 0)); louvres(g, .30, .075, .0125); [led(g.on(.20 + i * .03, .0), ['led green', 'led amber', 'led green'][i]) for i in range(3)]; gauge(g.on(-.235, 0), 2, .034, -.6)
        add(tube([A + V(0, -.012, 0), B + V(0, -.012, 0)], .020, 14), None, 'leather', BLACK, 1, up=False)
    label(pan, 'list', .115, -.555, .015, .06, lift=.016); f = Frame((-.30, .985, 1.97), (-1, 0, 0), (0, .10, .99)); f = f if f.n[1] > 0 else Frame(f.at, -f.u, f.v)

def seat():
    z0 = -.02; O = Frame((0, 0, z0), (-1, 0, 0), (0, 1, 0)); n = 0   # looks backwards? no: x to the right of the one who sits, z to the back
    S = lambda x, y, z: V(x, y, z0 + z)
    # foot, spring legs, pan
    add(box(.50, .56, .028, .006, 2, .03), Frame((0, .014, z0 + .22), (0, 0, 1), (1, 0, 0)), 'metal', DARK, 1); [add(lathe([(.030, 0), (.030, .14), (.024, .15), (.018, .152), (.018, .33)], 18), Frame((x, .04, z0 + z), (0, 0, 1), (1, 0, 0)), 'metal', STEEL if i % 2 else DARK, .8, True) for i, (x, z) in enumerate(((-.16, .05), (.16, .05), (-.16, .40), (.16, .40)))]
    add(box(.50, .52, .050, .012, 3, .05), Frame((0, .345, z0 + .24), (0, 0, 1), (1, 0, 0)), 'paint', GREY, 1)
    def pan(v): v = v.copy(); return v
    q = Frame((0, .395, z0 + .25), (1, 0, 0), (0, .10, -.995)); add(cushion(.50, .54, .085, .055, .012, dent=.022, panels=3, seed=1), q, 'leather', KHAKI, 1)
    for s in (1, -1): add(cushion(.085, .50, .125, .040, .008, seed=4 + s), q.on(s * .235, .0, .004), 'leather', DARK, 1)
    # back, leaning, with a shell behind it
    t = 12 * math.pi / 180; b = Frame((0, .86, z0 - .075), (-1, 0, 0), (0, math.cos(t), -math.sin(t))); b = b if b.n[2] > 0 else Frame(b.at, -b.u, b.v); add(cushion(.46, .80, .090, .06, .012, dent=.018, panels=5, seed=7), b, 'leather', KHAKI, 1); [add(cushion(.090, .66, .135, .042, .008, seed=9 + s), b.on(s * .235, -.03, .0), 'leather', DARK, 1) for s in (1, -1)]
    add(box(.56, .92, .030, .012, 3, .09, back=True, n=8), b.on(0, .02, -.030), 'paint', GREY, 1); k = Frame(b.to((0, .02, -.030))[0], -b.u, b.v); add(ring(.34, .60, .06, .03, .012, .004, 6), k, 'paint', GREY, 1); bolts(k, around(.54, .90, .03, .15), .006); label(k, 'n 07', .12, 0, .10, lift=.001); [webbing([k.to((x, .30, .012))[0], k.to((x, .05, .02))[0], k.to((x, -.40, .012))[0]], .040, up=V(1, 0, 0)) for x in (-.10, .10)]
    h = b.on(0, .515, .010); add(cushion(.30, .175, .085, .05, .016, .011, seed=13), h, 'leather', KHAKI, 1); add(box(.30, .19, .028, .010, 3, .05, back=True), h.on(0, 0, -.026), 'paint', GREY, 1); [add(tube([h.to((x, -.14, -.012))[0], h.to((x, .0, -.012))[0]], .008, 10), None, 'metal', STEEL, .6, True, up=False) for x in (-.08, .08)]
    # harness lying open over it
    for s in (1, -1):
        webbing([b.to((s * .075, .40, .035))[0], b.to((s * .085, .36, .105))[0], b.to((s * .10, .10, .112))[0], b.to((s * .15, -.20, .118))[0], b.to((s * .235, -.36, .165))[0], S(s * .29, .50, .16), S(s * .30, .44, .28)], .046, up=V(s * 1., .0, .0) * 1 if False else None); buckle(Frame(b.to((s * .125, -.06, .118))[0], b.u, b.v), .046, .044)
        webbing([S(s * .285, .43, .10), S(s * .24, .515, .16), S(s * .13, .505, .24), S(s * .06, .498, .30)], .046)
        # arms
        a = S(s * .335, .70, .20); add(box(.075, .40, .035, .010, 3, .025), Frame(a + V(0, -.035, 0), (0, 0, 1), (1, 0, 0)).on(0, 0, 0, math.pi / 2), 'paint', GREY, 1); add(cushion(.070, .36, .030, .028, .006, seed=17 + s), Frame(a, (1, 0, 0), (0, 0, -1)), 'leather', DARK, 1); add(box(.030, .06, .30, .006, 2, .01), Frame(S(s * .335, .37, .02), (0, 0, 1), (1, 0, 0)).on(0, 0, 0, math.pi / 2), 'metal', DARK, 1)
    # stick on the left, throttle on the right
    q = Frame(S(.335, .735, .40), (0, 0, 1), (1, 0, 0)); add(box(.085, .085, .030, .006, 2, .02), q.on(0, 0, -.04), 'plastic', DARK, 1, True); add(hose(np.array([q.to((0, 0, z))[0] for z in np.linspace(-.012, .030, 12)]), .026, 16, .010, .10), None, 'rubber', BLACK, 1, True, up=False); g = curve([q.to((0, 0, .02))[0], q.to((.004, 0, .06))[0], q.to((-.004, 0, .10))[0], q.to((.010, 0, .135))[0]], .008); add(sweep(g, [(.017 * math.cos(a), .014 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 17)[:-1]], sharp=70, scale=lambda t: .82 + .34 * math.sin(t * 2.6)), None, 'plastic', BLACK, 1, True, up=False); add(lathe([(.012, 0), (.0135, .006), (.010, .011), (.0001, .012)], 16), q.on(.010, 0, .136), 'plastic', RED, 1, True)
    q = Frame(S(-.335, .735, .38), (0, 0, 1), (1, 0, 0)); add(box(.16, .085, .036, .008, 2, .02), q.on(0, 0, -.04), 'plastic', DARK, 1, True); add(box(.11, .008, .001, 0, 1), q.on(0, 0, -.0035), 'plastic', BLACK, 1, True); add(tube([q.to((-.02, 0, -.01))[0], q.to((.005, 0, .075))[0]], .006, 10), None, 'metal', STEEL, .7, True, up=False); add(box(.030, .080, .036, .010, 3, .012, back=True), q.on(.008, 0, .068, tip=.25), 'plastic', BLACK, 1, True); label(q, 'arrow', .012, .0, .030, lift=-.0035)
    # pedals under the dash
    for s in (1, -1): f = Frame((s * .14, .10, 1.24), (-1, 0, 0), (0, .85, .52)); f = f if f.n[2] < 0 else Frame(f.at, -f.u, f.v); add(box(.095, .17, .014, .004, 2, .015), f, 'tread', STEEL, 1, True); add(tube([(s * .14, .10, 1.25), (s * .14, .14, 1.40)], .010, 10), None, 'metal', DARK, 1, True, up=False)

def small_things():
    n0 = len(parts); _small(); K = 1.7
    for p in parts[n0:]:
        if p['group'] == 'charm': p['v'] = p['v'] * K
def _small():                                           # what moves by itself; each in its own frame with the origin where it hangs or turns
    # a carved bird on a cord, a wren, from the rail over the panes
    f = Frame((0, 0, 0), (0, 0, 1), (0, 1, 0)); g = 'charm'; add(tube([(0, 0, 0), (0, -.115, 0)], .0011, 5), None, 'web', KHAKI, 1, True, up=False, group=g, wear=0)
    body = lathe([(.0002, -.034), (.007, -.031), (.0135, -.020), (.0165, -.006), (.0155, .008), (.0120, .019), (.0115, .024), (.0125, .031), (.0098, .040), (.004, .0455), (.0002, .047)], 22, 0, 80); body.v = body.v @ np.array(((.86, 0, 0), (0, 1, 0), (0, 0, 1))).T; q = Frame((0, -.137, -.004), (1, 0, 0), (0, .55, -.835)); add(body, q, 'plastic', (.21, .115, .055), 1, True, up=False, group=g); add(box(.013, .034, .0035, .0012, 2, .004, back=True), Frame((0, -.122, -.036), (1, 0, 0), (0, .80, -.60)), 'plastic', (.155, .083, .040), 1, True, group=g); add(lathe([(.0030, 0), (.0013, .008), (.0002, .012)], 8), Frame(q.to((0, .004, .046))[0], (1, 0, 0), np.cross(unit(V(0, -.10, 1)), V(1, 0, 0))), 'plastic', (.08, .05, .03), 1, True, up=False, group=g); [add(lathe([(.0019, 0), (.0014, .0012), (.0001, .0017)], 8), Frame(q.to((s * .0093, .0065, .034))[0], (0, 0, 1), (0, 1, 0)) if s < 0 else Frame(q.to((s * .0093, .0065, .034))[0], (0, 0, -1), (0, 1, 0)), 'plastic', BLACK, .4, True, up=False, group=g) for s in (1, -1)]
    add(lathe([(.0045, 0), (.0055, .004), (.0045, .008)], 12), Frame((0, -.118, 0), (1, 0, 0), (0, 0, -1)), 'metal', (.55, .36, .12), .6, True, group=g, up=False)
    # a pen
    p = lathe([(.0004, -.070), (.0012, -.066), (.0036, -.054), (.0044, -.050), (.0044, .040), (.0040, .041), (.0044, .042), (.0044, .066), (.0030, .069), (.0024, .069), (.0022, .076), (.0001, .0765)], 14); add(p, Frame((0, 0, 0), (1, 0, 0), (0, 0, -1)), 'plastic', ORANGE, .6, True, up=False, group='pen'); add(box(.0028, .036, .0012, .0004, 1, back=True), Frame((0, .046, .0056), (1, 0, 0), (0, 1, 0)), 'metal', STEEL, .6, True, group='pen')

def build():
    hinge = None
    for part in (shell, ceiling, hatch_bay, ramp, bench, loose_panel, left_mid, right_mid, rack, pipes, lockers, berth, bulkhead, nose, console, seat, small_things):
        n = len(parts); got = part(); hinge = got if part is loose_panel else hinge; print('@  %-14s' % part.__name__, *('%s %d' % (k, sum(len(t) - 2 for p in parts[n:] if p['fine'] == b for t in p['f'])) for k, b in (('big', False), ('fine', True))))
    kinds = {}
    for p in parts: kinds[KINDS[p['kind']]] = kinds.get(KINDS[p['kind']], 0) + sum(len(t) - 2 for t in p['f'])
    print('@ ', kinds); return hinge

# ==== into Blender
def materials(preview=True):
    out = []; SIZE = {'paint': (2.5, 'blue_metal_plate'), 'metal': (2., 'metal_plate_02'), 'rubber': (2., 'rubber_tiles'), 'cloth': (.285, 'scuba_suede'), 'leather': (.30, 'leather_white'), 'web': (.28, 'waffle_pique_cotton'), 'pitted': (1., 'green_metal_rust'), 'tread': (.5, 'metal_plate')}
    MEAN = {'blue_metal_plate': .0436, 'metal_plate_02': .068, 'rubber_tiles': .0110, 'scuba_suede': .092, 'leather_white': .292, 'waffle_pique_cotton': .40, 'green_metal_rust': .063, 'metal_plate': .032}
    for name in KINDS:
        m = bpy.data.materials.new('ship ' + name); m.use_nodes = True; T = m.node_tree; N, L = T.nodes, T.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); tint = N.new('ShaderNodeAttribute'); tint.attribute_name = 'tint'; tag = N.new('ShaderNodeAttribute'); tag.attribute_name = 'tag'; sep = N.new('ShaderNodeSeparateColor'); L.new(tag.outputs['Color'], sep.inputs[0]); uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'scan'
        def picture(path, data, scale=1):
            t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path, check_existing=True); t.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; s = N.new('ShaderNodeVectorMath'); s.operation = 'SCALE'; s.inputs[3].default_value = 1 / scale; L.new(uv.outputs[0], s.inputs[0]); L.new(s.outputs[0], t.inputs[0]); return t
        def calc(op, a, b): n = N.new('ShaderNodeMath'); n.operation = op; [L.new(x, n.inputs[i]) if hasattr(x, 'links') else setattr(n.inputs[i], 'default_value', x) for i, x in enumerate((a, b))]; return n.outputs[0]
        def times(a, b): n = N.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = 'MULTIPLY'; n.inputs[0].default_value = 1; L.new(a, n.inputs[6]); L.new(b, n.inputs[7]); n.clamp_result = False; return n.outputs[2]
        if name in SIZE:
            size, scan = SIZE[name]; c = picture(f'{SCANS}/{scan}/Diffuse.jpg', False, size); g = N.new('ShaderNodeRGBToBW'); L.new(c.outputs[0], g.inputs[0]); k = calc('DIVIDE', g.outputs[0], MEAN[scan]); k = calc('MINIMUM', k, 1.8); k = calc('ADD', calc('MULTIPLY', k, .7 if name != 'metal' else 1.), .3 if name != 'metal' else 0.)
            col = times(tint.outputs['Color'], k); arm = picture(f'{SCANS}/{scan}/arm.jpg', True, size); s2 = N.new('ShaderNodeSeparateColor'); L.new(arm.outputs[0], s2.inputs[0]); rough = s2.outputs[1]
            if name == 'paint': rough = calc('ADD', calc('MULTIPLY', rough, 1.0), .10)
            if name == 'metal': rough = calc('ADD', calc('MULTIPLY', rough, .55), .10)
            rough = calc('MULTIPLY', rough, sep.outputs[1]); L.new(rough, p.inputs['Roughness']); nm = N.new('ShaderNodeNormalMap'); nm.uv_map = 'scan'; nm.inputs[0].default_value = .8; L.new(picture(f'{SCANS}/{scan}/nor_gl.jpg', True, size).outputs[0], nm.inputs[1]); L.new(nm.outputs[0], p.inputs['Normal'])
            if name in ('metal', 'tread'): p.inputs['Metallic'].default_value = .9
            if name == 'paint':                               # rubbed edges: bare metal where the wear is and the scan has its flecks
                w = N.new('ShaderNodeAttribute'); w.attribute_name = 'wear'; no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 60; no.inputs['Detail'].default_value = 6; L.new(uv.outputs[0], no.inputs['Vector']); n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 5; n2.inputs['Detail'].default_value = 3; L.new(uv.outputs[0], n2.inputs['Vector']); no.inputs['Scale'].default_value = 140; r = calc('MULTIPLY', calc('SUBTRACT', calc('ADD', calc('MULTIPLY', w.outputs['Fac'], calc('MULTIPLY', n2.outputs[0], 1.1)), calc('MULTIPLY', no.outputs[0], .9)), 1.13), 9.); r = calc('MAXIMUM', calc('MINIMUM', r, 1.), 0.); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(r, mx.inputs[0]); L.new(col, mx.inputs[6]); mx.inputs[7].default_value = (.36, .345, .33, 1); col = mx.outputs[2]; L.new(calc('MULTIPLY', r, .9), p.inputs['Metallic'])
            L.new(col, p.inputs['Base Color'])
        elif name == 'plastic': L.new(tint.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .42
        elif name == 'glass':
            for n in list(N): N.remove(n)
            o = N.new('ShaderNodeOutputMaterial'); a, b, x = N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeBsdfGlossy'), N.new('ShaderNodeMixShader'); fr = N.new('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.45; a.inputs[0].default_value = (.93, .95, .93, 1); b.inputs['Roughness'].default_value = .02; L.new(fr.outputs[0], x.inputs[0]); L.new(a.outputs[0], x.inputs[1]); L.new(b.outputs[0], x.inputs[2]); L.new(x.outputs[0], o.inputs[0])
        elif name == 'decal': t = picture(WORK + '/decals.png', False); L.new(times(t.outputs[0], tint.outputs['Color']), p.inputs['Base Color']); L.new(t.outputs[1], p.inputs['Alpha']); p.inputs['Roughness'].default_value = .5
        elif name in ('lamp', 'screen'): L.new(tint.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .35
        out.append(m)
    # props: one material for each scan, as it came
    props = [next(x for x in bpy.data.objects[o.name].data.materials) for o in [next(iter(_loaded[n].values())) for n in PROPS]]
    return out, props

def soften(v, f, sharp):                                      # normals per corner: big faces count more, sharp edges stay sharp
    size = np.array([len(t) for t in f]); loop = np.concatenate([np.asarray(t) for t in f]); face = np.repeat(np.arange(len(f)), size); first = np.r_[0, np.cumsum(size)[:-1]]
    nxt = np.arange(len(loop)) + 1; nxt[first + size - 1] = first; base = v[loop[first]][face]; A = np.zeros((len(f), 3)); np.add.at(A, face, np.cross(v[loop] - base, v[loop[nxt]] - base)); U = A / np.maximum(1e-12, np.linalg.norm(A, axis=1))[:, None]
    order = np.argsort(loop, kind='stable'); l, g = loop[order], face[order]; out = A[g].copy(); lim = math.cos(math.radians(sharp)); k = 1
    while k < len(l):
        same = l[k:] == l[:-k]
        if not same.any(): break
        i = np.nonzero(same)[0]; ok = np.einsum('ij,ij->i', U[g[i]], U[g[i + k]]) > lim; i = i[ok]; out[i] += A[g[i + k]]; out[i + k] += A[g[i]]; k += 1
    long = np.linalg.norm(out, axis=1); out = np.where(long[:, None] > 1e-12, out / np.maximum(1e-12, long)[:, None], U[g]); back = np.empty_like(out); back[order] = out; return back
def join(list_, name, mats, props):                           # one mesh in Blender's axes with everything the game needs as attributes
    nv = 0; V_, F, N_, UV, TINT, TAG, WEAR, MAT, RES = [], [], [], [], [], [], [], [], []
    for p in list_:
        v = np.asarray(p['v'], float); f = p['f']; V_.append(v); F += [tuple(int(i) + nv for i in t) for t in f]; nv += len(v); N_.append(soften(v, f, p['sharp'])); UV += [q for u in p['uv'] for q in u]; loops = sum(len(t) for t in f)
        TINT += [(*p['tint'], 1)] * loops; TAG += [(p['kind'] / 32, min(1., p['gloss']), p['lamp'] / 32, 1)] * loops; WEAR += [float(p['wear'][i]) for t in f for i in t]; RES += [p.get('res', 1.)] * len(f); MAT += [p['kind'] if KINDS[p['kind']] != 'prop' else len(KINDS) + p['lamp']] * len(f)
    v = np.vstack(V_); v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], -1); n = np.vstack(N_); n = np.stack([n[:, 0], -n[:, 2], n[:, 1]], -1); me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], F); [me.materials.append(m) for m in list(mats) + list(props)]; me.polygons.foreach_set('material_index', np.array(MAT, np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    u = me.uv_layers.new(name='scan'); u.data.foreach_set('uv', np.array(UV, np.float32).ravel())
    for key, val in (('tint', TINT), ('tag', TAG)): a = me.color_attributes.new(key, 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.array(val, np.float32).ravel())
    a = me.attributes.new('wear', 'FLOAT', 'CORNER'); a.data.foreach_set('value', np.array(WEAR, np.float32)); a = me.attributes.new('res', 'FLOAT', 'FACE'); a.data.foreach_set('value', np.array(RES, np.float32)); me.update(); me.normals_split_custom_set([tuple(x) for x in n]); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def scene():                                                  # everything in Blender; returns the objects by group
    bpy.ops.wm.read_factory_settings(use_empty=True); hinge = build(); mats, props = materials(); groups = {}
    for p in parts: k = p['group']; k = k if k != 'cabin' else ('fine' if p['fine'] else 'cabin'); k = 'decals' if KINDS[p['kind']] == 'decal' and p['group'] == 'cabin' else k; groups.setdefault(k, []).append(p)
    out = {k: join(v, k, mats, props) for k, v in groups.items()}
    for k, o in out.items(): print('@', k, len(o.data.vertices), 'points', sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles')
    return out, hinge
def opened(fresh=None):                                       # the scene from disk if nothing has changed since, otherwise made anew
    here = os.path.dirname(os.path.abspath(__file__)); file = WORK + '/ship.blend'; new = max(os.path.getmtime(f'{here}/{n}') for n in ('ship.py', 'shapes.py')); new = max(new, os.path.getmtime(WORK + '/decals.png'))
    if os.path.exists(file) and os.path.getmtime(file) > new and not fresh: bpy.ops.wm.open_mainfile(filepath=file); return {o.name: o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render}
    out, hinge = scene(); bpy.context.scene['hinge'] = [*hinge.at, *hinge.u, *hinge.v]; bpy.context.scene['props'] = ' '.join(PROPS); bpy.ops.wm.save_as_mainfile(filepath=file, compress=False); return out
