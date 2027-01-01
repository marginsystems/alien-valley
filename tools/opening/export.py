# Takes the finished meshes out of Blender with the light that was baked: blender -b --factory-startup --python tools/opening/export.py
# One .npz for each object in the work folder; pack.py makes the game's files of them.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ship; from ship import *
GROUPS = ['main', 'accent', 'screens', 'front', 'rear', 'floor', 'window', 'hatch', 'sun']; BAKE = WORK + '/bake'
bpy.ops.wm.open_mainfile(filepath=WORK + '/ship-uv.blend'); hinge = list(bpy.context.scene['hinge']); os.makedirs(WORK + '/out', exist_ok=True)
for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render]:
    me = o.data; me.calc_loop_triangles(); n = len(me.loops); g = lambda a, k, w, t=np.float32: (lambda q: (a.foreach_get(k, q), q.reshape(-1, w))[1])(np.empty(len(a) * w, t))
    co = g(me.vertices, 'co', 3); vi = g(me.loops, 'vertex_index', 1, np.int32)[:, 0]; nor = g(me.corner_normals, 'vector', 3); pos = co[vi]; pos = np.stack([pos[:, 0], pos[:, 2], -pos[:, 1]], -1); nor = np.stack([nor[:, 0], nor[:, 2], -nor[:, 1]], -1)
    uv = g(me.uv_layers['scan'].data, 'uv', 2); uvl = g(me.uv_layers['light'].data, 'uv', 2) if 'light' in me.uv_layers else np.zeros((n, 2), np.float32); tint = g(me.color_attributes['tint'].data, 'color', 4)[:, :3]; tag = g(me.color_attributes['tag'].data, 'color', 4)[:, :3]; wear = g(me.attributes['wear'].data, 'value', 1)
    tri = g(me.loop_triangles, 'loops', 3, np.int32); files = [f'{BAKE}/{k}-{o.name}.npy' for k in GROUPS]; lit = np.stack([np.load(f) if os.path.exists(f) else np.zeros(n, np.float32) for f in files], -1) if any(os.path.exists(f) for f in files) else None
    key = np.round(np.concatenate([pos * 10000, nor * 200, uv * 8000, uvl * 65535, tint * 255, tag * 64, wear * 255], 1)).astype(np.int32); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.reshape(-1)
    # in the order in which the triangles need them
    order = np.full(len(first), -1, np.int64); flat = back[tri].reshape(-1); seen, at = np.unique(flat, return_index=True); rank = np.argsort(np.argsort(at)); new = np.full(len(first), -1, np.int64); new[seen] = rank; pick = first[seen[np.argsort(at)]]
    data = dict(pos=pos[pick], nor=nor[pick], uv=uv[pick], uvl=uvl[pick], tint=tint[pick], kind=np.round(tag[pick, 0] * 32).astype(np.uint8), gloss=tag[pick, 1], lamp=np.round(tag[pick, 2] * 32).astype(np.uint8), wear=wear[pick, 0], index=new[flat].astype(np.uint32), hinge=np.array(hinge))
    if lit is not None: s, c = np.zeros((len(first), 9), np.float64), np.zeros(len(first)); np.add.at(s, back, lit); np.add.at(c, back, 1); data['lit'] = (s / c[:, None])[seen[np.argsort(at)]].astype(np.float32)
    np.savez(f'{WORK}/out/{o.name}.npz', **data); print('@', o.name, len(pick), 'points', len(tri), 'triangles', 'lit' if lit is not None else '')
import json; names = bpy.context.scene['props'].split(); json.dump(names, open(WORK + '/props.json', 'w')); print('@ props', names)
with open(WORK + '/joints.json', 'w') as file:
    file.write(bpy.context.scene['joints'])
