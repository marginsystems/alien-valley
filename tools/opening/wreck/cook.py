# From the shapes to what the game loads: unique places on one picture for every surface, the light Cycles finds there, and small files.
# light.avif   r: how much of the sky a point sees (its neighbours' light included), g: how much light the ground throws at it, per unit of ground colour
# soil.webp    the same sky on the ground along the trench, with ship and debris on it; u along the trench over -4..44 m, v over -9..9 m
# parts.bin    all meshes, packed: see pack()
import gzip, json, os, subprocess
import bpy, numpy as np
from mathutils.bvhtree import BVHTree
from kit import KIND, noise3, V

def weld(v): _, first, back = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True); return first, back.ravel()
def flat_ground(name, x0, x1, z0, z1, y): me = bpy.data.meshes.new(name); me.from_pydata([(x0, y, z0), (x0, y, z1), (x1, y, z1), (x1, y, z0)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def dull(name, first, later):                                  # a surface that is white where it is looked at and `later` for light that comes by
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o, d, p, c = (t.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfDiffuse', 'ShaderNodeLightPath', 'ShaderNodeMath')); c.operation = 'LESS_THAN'; c.inputs[1].default_value = .5; t.links.new(p.outputs['Ray Depth'], c.inputs[0]); r = t.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = later; r.inputs['To Max'].default_value = first; t.links.new(c.outputs[0], r.inputs['Value']); t.links.new(r.outputs[0], d.inputs['Color']); t.links.new(d.outputs[0], o.inputs[0]); m['range'] = r.name; return m
def sky(below):                                                # white above the horizon
    w = bpy.data.worlds.new('sky'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; b = next(n for n in t.nodes if n.type == 'BACKGROUND'); c = t.nodes.new('ShaderNodeTexCoord'); s = t.nodes.new('ShaderNodeSeparateXYZ'); g = t.nodes.new('ShaderNodeMapRange'); g.inputs['From Min'].default_value = -.001; g.inputs['From Max'].default_value = .001; g.inputs['To Min'].default_value = below; t.links.new(c.outputs['Generated'], s.inputs[0]); t.links.new(s.outputs[1], g.inputs['Value']); t.links.new(g.outputs[0], b.inputs[0])
def shoot(o, name, w, h, samples, margin):                     # what falls on o, as numbers; row 0 is v = 0
    s = bpy.context.scene; i = bpy.data.images.new(name, w, h, float_buffer=True, is_data=True); m = o.data.materials[0]; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = i; m.node_tree.nodes.active = n; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    s.cycles.samples = samples; s.cycles.use_adaptive_sampling = False; s.cycles.max_bounces = 4; s.render.bake.use_pass_direct = s.render.bake.use_pass_indirect = True; s.render.bake.use_pass_color = False; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=margin, margin_type='EXTEND'); a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); m.node_tree.nodes.remove(n); bpy.data.images.remove(i); return a.reshape(h, w, 4)[..., 0]
def grown(name): return bpy.data.materials[name].node_tree.nodes[bpy.data.materials[name]['range']].inputs['To Min']

def placed(make):                                              # the debris list of the game, as matrices
    here = os.path.dirname(os.path.abspath(__file__)); code = "Promise.all([import('%s/debris.ts'), import('%s/frames.ts')]).then(([d, f]) => console.log(JSON.stringify(d.DEBRIS.map(p => ({...p, at: f.fromTrench(p.u, p.v), heading: f.TRENCH_HEADING})))))" % ((os.path.join(here, '../../../src/opening/wreck'),) * 2)
    out = []
    for p in json.loads(subprocess.run(['node', '--input-type=module', '-e', code], capture_output=True, text=True, check=True).stdout): m = make.Matrix.Rotation(p['heading'] + p['turn'], 3, 'Y') @ make.Matrix.Rotation(p['tip'], 3, 'X') @ make.Matrix.Rotation(p['roll'], 3, 'Z'); x, z = p['at']; out.append((p['name'], np.array(m) * p.get('scale', 1), V(x, float(make.ground(x, z)) - p['sunk'], z)))
    return out

def cook(make, arrays, work, size, samples):
    say = make.say; names = list(arrays); s = make.scene(samples); s.cycles.use_denoising = False
    # All parts in one mesh, in the world: the ship where it lies, the pieces side by side on a floor of their own.
    v, tri, thick, start, n = [], [], [], {}, 0
    for k, name in enumerate(names):
        a = arrays[name]; coarse = ~a['fine']; w = make.world(a['v']) if name in ('ship', 'nacelle', 'broken') else a['v'] + V(300 + (k % 8) * 3.5, 50, (k // 8) * 3.5); v.append(w); start[name] = n; n += len(w)
    all_v = np.vstack(v); t_all = np.vstack([arrays[k]['t'][~arrays[k]['fine']] + start[k] for k in names]); kinds = np.concatenate([arrays[k]['kind'] for k in names]); first, back = weld(all_v); t_w = back[t_all]; ok = (t_w[:, 0] != t_w[:, 1]) & (t_w[:, 1] != t_w[:, 2]) & (t_w[:, 0] != t_w[:, 2]); t_all, t_w = t_all[ok], t_w[ok]; _, once = np.unique(np.sort(t_w, 1), axis=0, return_index=True); once.sort(); t_all, t_w = t_all[once], t_w[once]
    me = bpy.data.meshes.new('all'); me.from_pydata([tuple(q) for q in all_v[first]], [], [tuple(int(i) for i in q) for q in t_w]); me.update(); assert len(me.polygons) == len(t_w); o = bpy.data.objects.new('all', me); s.collection.objects.link(o); me.materials.append(dull('ship', 1., .32)); say('one mesh', len(t_w))
    bpy.context.view_layer.objects.active = o; o.select_set(True); me.uv_layers.new(name='bake'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math_radians(62), island_margin=0., area_weight=.0, correct_aspect=False, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT'); say('laid flat')
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['bake'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); dark = np.repeat(np.isin(kinds[t_all[:, 0]], [KIND['under'], KIND['char']]), 3); uv[dark] *= .34; me.uv_layers['bake'].data.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=2.2 / size, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['bake'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
    e = lambda p: np.abs(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])); full = e(uv).sum() / 2; area = np.linalg.norm(np.cross(all_v[t_all[:, 1]] - all_v[t_all[:, 0]], all_v[t_all[:, 2]] - all_v[t_all[:, 0]]), axis=1); say('picture used', round(float(full), 3), 'mm per point', round(float(np.sqrt(area[~dark[::3]].sum() / 2 / max(1e-9, e(uv)[~dark[::3]].sum() / 2)) / size * 1000), 2), 'square metres', round(float(area.sum() / 2), 1))
    land = make.land(50, 104, -20, 4); land.data.vertices.foreach_set('co', make.world(np.array([q.co[:] for q in land.data.vertices])).astype(np.float32).ravel()); land.data.materials.append(dull('soil', 1., 0.)); floor = flat_ground('floor', 280, 350, -20, 50, 50); floor.data.materials.append(bpy.data.materials['soil'])
    sky(0.); a = shoot(o, 'a', size, size, samples, 6); say('sky'); grown('soil').default_value = 1.; sky(1.); b = shoot(o, 'b', size, size, samples, 6); say('ground'); np.savez_compressed(work + '/light.npz', sky=a.astype(np.float16), ground=np.maximum(0, b - a).astype(np.float16)); picture(work + '/light.png', a, np.maximum(0, b - a))
    # The ground along the trench, with everything where it lies.
    grown('soil').default_value = 0.; sky(0.); lying = placed(make)
    for name, m, at in lying: q = arrays[name]; make.mesh('lies', dict(q, v=q['v'] @ m.T + at), bpy.data.materials['ship'])
    x, y = np.meshgrid(np.linspace(-4, 44, 385), np.linspace(-9, 9, 145)); fx, fz = trench_frame(make, x.ravel(), y.ravel()); g = np.stack([fx, make.ground(fx, fz) + .004, fz], 1); nx = 385; me2 = bpy.data.meshes.new('strip'); me2.from_pydata([tuple(q) for q in g], [], [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(144) for i in range(nx - 1)]); me2.update()
    if me2.polygons[0].normal[1] < 0: me2.flip_normals()
    me2.polygons.foreach_set('use_smooth', np.ones(len(me2.polygons), bool)); l = me2.uv_layers.new(name='bake'); idx = np.empty(len(me2.loops), np.int32); me2.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.stack([(x.ravel()[idx] + 4) / 48, (y.ravel()[idx] + 9) / 18], 1).astype(np.float32).ravel()); strip = bpy.data.objects.new('strip', me2); s.collection.objects.link(strip); me2.materials.append(dull('strip', 1., 0.)); land.hide_render = True; c = shoot(strip, 'c', 2048, 768, samples * 2, 2); say('soil'); picture(work + '/soil.png', c); land.hide_render = False
    pack(make, arrays, names, start, t_all, uv, all_v, me, work); say('packed')

def trench_frame(make, u, v):
    a, b = make.PLAN['TRENCH']['from'], make.PLAN['TRENCH']['to']; d = np.array([b['x'] - a['x'], b['z'] - a['z']]); d = d / np.linalg.norm(d); return a['x'] + d[0] * u + d[1] * v, a['z'] + d[1] * u - d[0] * v
def math_radians(a): return a * np.pi / 180
def picture(path, *channels):                                  # stored as the root of the root, so dark places keep their steps
    from bpy import data; c = [np.clip(q, 0, 1) ** (1 / 2.4) for q in channels] + [np.zeros_like(channels[0])] * (3 - len(channels)); h, w = channels[0].shape; i = data.images.new('out', w, h, is_data=True); a = np.stack(c + [np.ones((h, w))], -1).astype(np.float32); i.pixels.foreach_set(a.ravel()); i.filepath_raw = path; i.file_format = 'PNG'; i.save(); data.images.remove(i)

SOOT_AT = V(1.15, .75, -4.4)
def smut(v, n):                                                # where the fire and the fall left their black: 0..1 by place, for the ship's own skin
    d = (v - SOOT_AT) / V(1.0, .95, 1.15); side = np.exp(-(d ** 2).sum(1) * .62); back = np.exp(-((v[:, 0] - 1.1) / .9) ** 2 - ((v[:, 1] - 1.0) / .8) ** 2) * np.clip((-3.6 - v[:, 2]) / 1.2, 0, 1) * .75; rise = np.exp(-((v[:, 0] - .75) / .75) ** 2 - ((v[:, 2] + 4.4) / .95) ** 2) * np.clip((v[:, 1] - .9) / .8, 0, 1) * .85
    end = np.exp(-((v[:, 2] + 6.6) / .55) ** 2) * .45; belly = np.clip((.02 - v[:, 1]) / .5, 0, 1) * .42 + np.clip((v[:, 2] - 2.5) / 1.1, 0, 1) * np.clip((.75 - v[:, 1]) / .7, 0, 1) * .40
    return np.clip(np.maximum.reduce([side * 1.25, back, rise, end, belly]) * (1 + .5 * noise3(v, 2.3, 77)) + .10 * noise3(v, 6., 78), 0, 1)

def pack(make, arrays, names, start, t_all, uv, all_v, me, work):
    # Rivets take the light of the plate they sit in.
    tree = BVHTree.FromPolygons([tuple(q) for q in all_v], [tuple(int(i) for i in q) for q in t_all]); blob, info = b'', {'kinds': list(KIND), 'parts': {}}
    for name in names:
        a = arrays[name]; at = start[name]; mine = (t_all[:, 0] >= at) & (t_all[:, 0] < at + len(a['v'])); t = t_all[mine] - at; corner_uv = uv[mine].reshape(-1, 2); c = t.ravel(); key = np.c_[c, np.round(corner_uv * 65535).astype(np.int64)]; _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel(); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first = first[order]; index = rank[back].reshape(-1, 3); who, w = c[first], corner_uv[first]
        fine = a['t'][a['fine']]; coarse_count = len(index)
        if len(fine):
            used, inv = np.unique(fine, return_inverse=True); base = len(who); p = all_v[used + at]; found = np.zeros((len(used), 2)); tri_uv = uv
            for i, q in enumerate(p):
                hit, _, f, _ = tree.find_nearest(tuple(q)); a0, b0, c0 = all_v[t_all[f]]; m = np.array(hit); e0, e1, e2 = b0 - a0, c0 - a0, m - a0; d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; k = d00 * d11 - d01 * d01; y = (d11 * d20 - d01 * d21) / k if k else 0; z = (d00 * d21 - d01 * d20) / k if k else 0; found[i] = tri_uv[f, 0] * (1 - y - z) + tri_uv[f, 1] * y + tri_uv[f, 2] * z
            who = np.r_[who, used]; w = np.vstack([w, found]); index = np.vstack([index, inv.reshape(-1, 3) + base])
        v, n = a['v'][who], a['n'][who]; lo, hi = v.min(0), v.max(0); soot = a['soot'][who]; auto = smut(v, n) if name in ('ship',) else np.zeros(len(v)); soot = np.where(soot < 0, auto, soot)
        columns = [np.round((v - lo) / (hi - lo) * 65535).astype(np.uint16), np.round(np.clip(n, -1, 1) * 32767).astype(np.int16).view(np.uint16), np.round(np.clip(w, 0, 1) * 65535).astype(np.uint16), np.c_[a['kind'][who], np.round(np.clip(np.c_[a['wear'][who], soot, a['heat'][who], a['tone'][who]], 0, 1) * 255)].astype(np.uint8)]
        body = b''.join(squeeze(q) for q in columns) + squeeze_index(index); info['parts'][name] = dict(at=len(blob), points=len(who), corners=int(index.size), coarse=int(coarse_count * 3), low=np.round(lo, 5).tolist(), high=np.round(hi, 5).tolist()); blob += body
    head = json.dumps(info, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4); z = gzip.compress(len(head).to_bytes(4, 'little') + head + blob, 9, mtime=0); open(work + '/parts.bin', 'wb').write(z); make.say('parts.bin', len(z), 'from', len(blob), {k: (q['points'], q['corners'] // 3) for k, q in info['parts'].items()})
def squeeze(q):                                                # each column as differences, low bytes and high bytes apart: gzip finds more in it
    out = b''
    for c in range(q.shape[1]):
        d = np.diff(q[:, c].astype(np.int64), prepend=0)
        if q.dtype == np.uint8: out += (d & 255).astype(np.uint8).tobytes()
        else: d = d & 65535; d = np.where(d > 32767, ((65535 - d) << 1) | 1, d << 1).astype(np.uint32); out += (d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes()
    return out
def squeeze_index(t):
    d = np.diff(t.ravel().astype(np.int64), prepend=0); z = np.where(d < 0, (-d << 1) - 1, d << 1).astype(np.uint32); return b''.join(((z >> k) & 255).astype(np.uint8).tobytes() for k in (0, 8, 16))
