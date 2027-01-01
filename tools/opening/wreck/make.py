# Builds the wreck. In Blender, through the queue:
#   blender -b --factory-startup --python tools/opening/wreck/make.py -- look <work> [views] [samples]   quick pictures of the shapes
#   ... -- bake <work> [size] [samples]                                                                  light and files, for public/opening/wreck
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon
from aft import *
from pieces import pieces
args = sys.argv[sys.argv.index('--') + 1:]; mode, work = args[0], args[1]; t0 = time.time(); say = lambda *a: print('--', round(time.time() - t0, 1), *a, flush=True)

# The ship in the world and the ground under it, seen from the ship.
h, p, r = SHIP['heading'], SHIP['pitch'], SHIP['roll']; TURN = np.array(Matrix.Rotation(h, 3, 'Y') @ Matrix.Rotation(p, 3, 'X') @ Matrix.Rotation(r, 3, 'Z')); AT = V(SHIP['x'], SHIP['y'], SHIP['z'])
world = lambda v: np.atleast_2d(v) @ TURN.T + AT
SOIL = np.fromfile(os.path.join(work, 'soil.bin'), np.float32).reshape(193, 433)
def ground(x, z): i, j = (np.asarray(x) - 50) * 8, (np.asarray(z) + 20) * 8; a, b = np.clip(np.floor(i).astype(int), 0, 431), np.clip(np.floor(j).astype(int), 0, 191); u, w = i - a, j - b; return (SOIL[b, a] * (1 - u) + SOIL[b, a + 1] * u) * (1 - w) + (SOIL[b + 1, a] * (1 - u) + SOIL[b + 1, a + 1] * u) * w
def soil(x, z):                                                # height of the ground under a point of the ship, in its frame
    y = -1.
    for _ in range(12): q = world([x, y, z])[0]; y += float(ground(q[0], q[2])) - q[1]
    return y

def normals(v, f, sharp):                                      # one per corner; large faces count most, so a bevel leaves its plate flat
    n = np.array([len(x) for x in f]); at = np.r_[0, np.cumsum(n)]; c = np.fromiter((i for x in f for i in x), int, at[-1]); face = np.repeat(np.arange(len(f)), n); nxt = np.arange(at[-1]) + 1; nxt[at[1:] - 1] = at[:-1]
    fn = np.zeros((len(f), 3)); o = v[c[at[:-1]]][face]; np.add.at(fn, face, np.cross(v[c] - o, v[c[nxt]] - o)); un = fn / np.maximum(1e-14, np.linalg.norm(fn, axis=1))[:, None]
    order = np.argsort(c, kind='stable'); cs = c[order]; first = np.searchsorted(cs, np.arange(len(v))); many = np.bincount(c, minlength=len(v)); out = np.zeros((len(c), 3)); cos = math.cos(math.radians(sharp))
    for k in range(many.max()):                                # the k-th neighbour at the same point
        ok = many[c] > k; j = order[np.minimum(first[c] + k, len(order) - 1)]; g = face[j]; take = ok & ((un[face] * un[g]).sum(1) >= cos); out[take] += fn[g[take]]
    l = np.linalg.norm(out, axis=1); out = np.where(l[:, None] > 1e-14, out / np.maximum(l, 1e-14)[:, None], un[face]); return out, c, face, at
def outward(a):                                    # a closed shape whose faces look inwards is turned inside out, an open one is only named
    f = a['f']; t = [(q[0], q[i], q[i + 1]) for q in f for i in range(1, len(q) - 1)]; t = np.array(t); v = a['v'] - a['v'][np.unique(t)].mean(0); full = float((v[t[:, 0]] * np.cross(v[t[:, 1]], v[t[:, 2]])).sum())
    if full >= 0: return f
    edges = {(x, y) for q in f for x, y in zip(q, tuple(q[1:]) + (q[0],))}; closed = all((y, x) in edges for x, y in edges); say('looks inwards', 'closed, turned' if closed else 'open', list(KIND)[a['kind']], len(f), 'faces at', np.round(a['v'].mean(0), 2).tolist()); return [tuple(q[::-1]) for q in f] if closed else f

def together(pile):                                            # a pile as one mesh: points, triangles of corners, and what each corner carries
    V_, N_, T_, K, W, S, H, TONE, FINE, at = [], [], [], [], [], [], [], [], [], 0
    for a in pile.all:
        a['f'] = outward(a) if not a['fine'] else a['f']; n, c, face, begin = normals(a['v'], a['f'], a['sharp'])
        key = np.round(np.c_[c, n * 50]).astype(int); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel()
        vv = a['v'][c[first]]; tri = []
        for q, b in zip(a['f'], begin):
            if len(q) == 3: tri.append((b, b + 1, b + 2))
            elif len(q) == 4: tri += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
            else: tri += [tuple(b + i for i in t) for t in turned(a['v'][list(q)])]
        t = back[np.array(tri, int).reshape(-1, 3)]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; m = len(first)
        V_.append(vv); N_.append(n[first]); T_.append(t + at); K.append(np.full(m, a['kind'])); W.append(np.asarray(a['wear'])[c[first]]); TONE.append(np.full(m, a['tone'])); FINE.append(np.full(len(t), a['fine'])); S.append(np.full(m, -1. if a['soot'] is None else a['soot'])); H.append(np.full(m, 0. if a['heat'] is None else a['heat'])); at += m
    return dict(v=np.vstack(V_), n=np.vstack(N_), t=np.vstack(T_), kind=np.concatenate(K), wear=np.concatenate(W), soot=np.concatenate(S), heat=np.concatenate(H), tone=np.concatenate(TONE), fine=np.concatenate(FINE))
def turned(p):                                                 # an outline with many corners as triangles, facing the way it faced
    t = tessellate_polygon([[Vector(q) for q in p]]); n = face_normal(p - p[0]); return [x if np.dot(np.cross(p[x[1]] - p[x[0]], p[x[2]] - p[x[0]]), n) >= 0 else x[::-1] for x in t]
def mesh(name, m, material, coll=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in m['v']], [], [tuple(int(i) for i in x) for x in m['t']]); me.update(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.normals_split_custom_set_from_vertices([tuple(x) for x in m['n']])
    a = me.attributes.new('tag', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[m['kind'], m['wear'], m['soot'], m['heat']].astype(np.float32).ravel()); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(material); return o

def build():                                                   # everything, as piles
    ship, apart, one = Pile('ship'), Pile('broken'), Pile('nacelle'); bolts = {'ship': [], 'broken': [], 'nacelle': []}
    body(ship, bolts['ship']); say('body'); aft(ship, bolts['ship']); say('aft'); legs(apart, bolts['broken'], soil); nacelle(one, bolts['nacelle']); one.moved(np.eye(3), (-1.72, .74, -4.62)); bolts['nacelle'] = [(k, [(q + V(-1.72, .74, -4.62), n) for q, n in l], r_) for k, l, r_ in bolts['nacelle']]
    all_ = [ship, one, apart] + pieces(bolts); say('pieces', len(all_) - 3)
    for a in all_:
        by = {}
        for kind, l, r_ in bolts.get(a.name, []): by.setdefault((kind, r_), []).extend(l)
        for (kind, r_), l in by.items(): a.add(heads(l, r_, r_ * .42), 'graphite' if kind == 'dark' else 'metal' if kind == 'metal' else 'white', fine=True, tone=.5)
    return all_

def buried(m, deep=.11):                                       # what lies in the ground for good is not drawn: all corners deeper than that
    q = world(m['v']); low = q[:, 1] < ground(q[:, 0], q[:, 2]) - deep; keep = ~low[m['t']].all(1); say('in the ground', int((~keep).sum())); m['t'], m['fine'] = m['t'][keep], m['fine'][keep]; used = np.zeros(len(q), bool); used[m['t']] = True; to = np.cumsum(used) - 1
    for k in m: m[k] = to[m[k]] if k == 't' else m[k] if k == 'fine' else m[k][used]

def check(ship):                                               # nothing of the hull stands in the room's walls or in an opening
    v = ship['v']; s = ROOM['side']; out = np.full(len(v), -9.); ax = np.abs(v[:, 0])
    for (x0, y0), (x1, y1) in zip([[0, 0]] + s, s + [[0, 2.16]]):
        d = np.array([x1 - x0, y1 - y0]); l = np.hypot(*d)
        if l > 1e-6: out = np.maximum(out, ((ax - x0) * d[1] - (v[:, 1] - y0) * d[0]) / l)
    inside = (v[:, 2] > ROOM['back']) & (v[:, 2] < 1.25) & (out < ROOM['thick'] - .02); d = (np.abs(v[:, 2] - DOOR['z']) < DOOR['wide'] / 2 + .34) & (v[:, 0] > 1.15); w = np.zeros(len(v), bool)
    for q in WINDOWS: w |= (np.abs(v[:, 2] - q['z']) < .36) & (np.abs(v[:, 1] - q['y']) < .30) & (v[:, 0] * q['side'] > 1.9)
    bad = inside & ~d & ~w; hole = (np.abs(v[:, 2] - DOOR['z']) < DOOR['wide'] / 2 - .06) & (v[:, 1] > .06) & (v[:, 1] < DOOR['high'] - .06) & (v[:, 0] > .5)
    for what, q in (('walls of the room', bad), ('hatch', hole)): say('points in the', what, int(q.sum())); [say('   ', list(KIND)[k], int((q & (ship['kind'] == k)).sum()), 'deepest', round(float((ROOM['thick'] - out[q & (ship['kind'] == k)]).max()), 3), np.round(v[q & (ship['kind'] == k)][np.argmin(out[q & (ship['kind'] == k)])], 2).tolist()) for k in np.unique(ship['kind'][q])]
def scene(samples=64):
    s = bpy.context.scene
    for o in list(s.collection.all_objects): bpy.data.objects.remove(o)
    s.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL' if sys.platform == 'darwin' else 'OPTIX'; pr.get_devices(); [setattr(d, 'use', d.type != 'CPU') for d in pr.devices]; s.cycles.device = 'GPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 5; return s
LOOKS = dict(white=((.56, .53, .47), .5, 0), orange=((.36, .098, .041), .5, 0), graphite=((.045, .047, .05), .55, 0), metal=((.42, .41, .39), .42, 1), rubber=((.02, .02, .02), .8, 0), tile=((.055, .045, .04), .9, 0), foil=((.55, .42, .22), .3, 1), lamp=((.7, .7, .66), .1, 0), char=((.02, .018, .017), .95, 0), under=((.03, .03, .03), .9, 0), tank=((.45, .45, .42), .4, .6), copper=((.55, .27, .14), .4, 1))
def paint():                                                   # only for looking at shapes
    m = bpy.data.materials.new('look'); m.use_nodes = True; t = m.node_tree; b = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'tag'; sep = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(a.outputs['Color'], sep.inputs[0]); n = len(KIND); d = t.nodes.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = n; add = t.nodes.new('ShaderNodeMath'); add.operation = 'ADD'; add.inputs[1].default_value = .5; t.links.new(sep.outputs[0], add.inputs[0]); t.links.new(add.outputs[0], d.inputs[0])
    for what, k in (('Base Color', 0), ('Roughness', 1), ('Metallic', 2)):
        c = t.nodes.new('ShaderNodeValToRGB'); c.color_ramp.interpolation = 'CONSTANT'; e = c.color_ramp.elements
        while len(e) < n: e.new(1.)
        for i, name in enumerate(KIND): e[i].position = i / n; q = LOOKS[name][k]; e[i].color = (*q, 1) if k == 0 else (q, q, q, 1)
        t.links.new(d.outputs[0], c.inputs[0]); t.links.new(c.outputs[0], b.inputs[what])
    mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; src = b.inputs['Base Color'].links[0].from_socket; t.links.new(src, mix.inputs[6]); mix.inputs[7].default_value = (.015, .013, .012, 1); cl = t.nodes.new('ShaderNodeClamp'); t.links.new(sep.outputs[2], cl.inputs[0]); t.links.new(cl.outputs[0], mix.inputs[0]); t.links.new(mix.outputs[2], b.inputs['Base Color']); return m
def flat(name, colour): m = bpy.data.materials.new(name); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Roughness'].default_value = 1; return m
def land(x0=52, x1=84, z0=-18, z1=0, step=.125):               # the ground around, in the ship's frame
    xs, zs = np.arange(x0, x1, step), np.arange(z0, z1, step); X_, Z_ = np.meshgrid(xs, zs); v = (np.stack([X_, ground(X_, Z_), Z_], -1).reshape(-1, 3) - AT) @ TURN; n = len(xs); f = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(len(zs) - 1) for i in range(n - 1)]
    me = bpy.data.meshes.new('land'); me.from_pydata([tuple(q) for q in v], [], f); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); o = bpy.data.objects.new('land', me); bpy.context.scene.collection.objects.link(o); return o
def sun(s, direction, strength=6.):                            # light and sky, up is the world's
    w = bpy.data.worlds.new('sky'); s.world = w; w.use_nodes = True; next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND').inputs[0].default_value = (.36, .44, .58, 1); l = bpy.data.lights.new('sun', 'SUN'); l.energy = strength; l.angle = .009; l.color = (1, .82, .60); o = bpy.data.objects.new('sun', l); s.collection.objects.link(o); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(direction).to_track_quat('Z', 'Y')
def view(s, at, to, lens, path, w=960, h=600):
    c = bpy.data.cameras.new('eye'); c.lens = lens; c.clip_start = .02; o = bpy.data.objects.new('eye', c); s.collection.objects.link(o); up = TURN.T @ Y; z = unit(V(*at) - V(*to)); x = unit(np.cross(up, z)); m = Matrix(np.stack([x, np.cross(z, x), z], 1).tolist()).to_4x4(); m.translation = Vector(at); o.matrix_world = m; s.camera = o; s.render.resolution_x, s.render.resolution_y = w, h; s.render.filepath = path; s.render.image_settings.file_format = 'JPEG'; s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = -.2; bpy.ops.render.render(write_still=True)
VIEWS = dict(hatch=((5.4, .75, 3.4), (0, .8, -.6), 26), left=((9.5, 1.2, -2.), (0, .7, -1.8), 32), burnt=((4.0, 1.0, -7.2), (.4, .7, -4.), 28), back=((-3.2, 1.3, -11.), (0, .6, -4), 30), right=((-7.8, 1.1, -1.4), (0, .8, -1.8), 28), nose=((-1.8, 1.0, 8.2), (0, .8, 1.), 32), top=((6.5, 6.2, 2.5), (0, .8, -1.6), 30), rivet=((2.9, 1.1, -1.2), (1.9, 1.05, -1.6), 35), pane=((1.6, 1.5, 4.0), (.5, 1.2, 1.8), 32), hole=((2.9, 1.0, -4.9), (.9, .8, -4.4), 24), bell=((-1.6, .9, -8.9), (0, .7, -6.3), 32))

if __name__ == '__main__':
    parts = build(); arrays = {q.name: together(q) for q in parts if q.all}; buried(arrays['ship']); [say(k, len(m['v']), 'points', len(m['t']), 'faces', int(m['fine'].sum()), 'of them bolts') for k, m in arrays.items()]; check(arrays['ship']); say('all faces', sum(len(m['t']) for m in arrays.values()))
    if mode == 'count':
        for a in parts[0].all + parts[1].all: a['n'] = sum(len(f) - 2 for f in a['f'])
        by = {}
        for a in parts[0].all + parts[1].all: k = (list(KIND)[a['kind']], a['fine']); by.setdefault(k, []).append(a['n'])
        [say(k, len(l), 'shapes', sum(l), 'faces, largest', sorted(l)[-5:]) for k, l in sorted(by.items(), key=lambda q: -sum(q[1]))]
    elif mode == 'look':
        s = scene(int(args[3]) if len(args) > 3 else 48); m = paint(); os.makedirs(work + '/look', exist_ok=True); which = args[2].split(',') if len(args) > 2 else list(VIEWS)
        if which[0] == 'pieces':
            sun(s, unit(V(.5, .5, .6))); n = 0
            for k, a in arrays.items():
                if k in ('ship', 'nacelle', 'broken'): continue
                a['v'] = a['v'] + V((n % 6) * 1.9, 0, (n // 6) * 2.1); mesh(k, a, m); n += 1
            TURN = np.eye(3); g = land(0, 1, 0, 1) if False else None; me = bpy.data.meshes.new('floor'); me.from_pydata([(-9, 0, -9), (-9, 0, 19), (19, 0, 19), (19, 0, -9)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('floor', me); s.collection.objects.link(o); me.materials.append(flat('soil', (.3, .172, .092))); view(s, (4.8, 7.5, 13.), (4.8, 0, 3.2), 30, work + '/look/pieces.jpg', 1500, 950)
        else:
            [mesh(k, arrays[k], m) for k in ('ship', 'nacelle', 'broken')]; g = land(); g.data.materials.append(flat('soil', (.3, .172, .092))); sun(s, TURN.T @ V(.764, .3275, .557))
            for k in which: a, b, l = VIEWS[k]; view(s, a, b, l, f'{work}/look/{k}.jpg'); say(k)
    else: from cook import cook; cook(sys.modules[__name__], arrays, work, int(args[2]) if len(args) > 2 else 4096, int(args[3]) if len(args) > 3 else 64)
