# The light of the cabin, baked in Cycles, one light at a time, white:
#   blender -b --factory-startup --python tools/opening/bake.py -- uv [size]                 unwraps, keeps it in ship-uv.blend
#   blender -b --factory-startup --python tools/opening/bake.py -- light <group> [size] [samples]
#   blender -b --factory-startup --python tools/opening/bake.py -- round <group> [samples]   what a mirror in the middle of the room sees
# Kept as floats in the work folder; pack.py makes the game's files of them.
import json, sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ship; from ship import *; import light
a = sys.argv[sys.argv.index('--') + 1:]; job = a[0]; FILE = WORK + '/ship-uv.blend'; OUT = WORK + '/bake'; os.makedirs(OUT, exist_ok=True); BIG, FINE = ('cabin', 'ramp', 'panel'), ('fine', 'decals')
# group: lamps that glow, the sky, the hatch, the panes shut, the sun
GROUPS = {'main': (('main',), 0, 0, 0, 0), 'accent': (('accent', 'bench'), 0, 0, 0, 0), 'screens': (('screens',), 0, 0, 0, 0), 'front': (('alarm front',), 0, 0, 0, 0), 'rear': (('alarm rear',), 0, 0, 0, 0), 'floor': (('floor',), 0, 0, 0, 0), 'window': ((), 1, 0, 0, 0), 'hatch': ((), 1, 1, 1, 0), 'sun': ((), 0, 1, 1, 1)}
BOOST = {'bench': 1.4}
GRID = dict(at=(-1.5, .15, -2.6), step=(.5, .475, .5), n=(7, 5, 11))
def probes():                                                 # a speck at every point of the grid, light is taken on its six sides
    r = .004; V_, F = [], []
    for k in range(GRID['n'][2]):
        for j in range(GRID['n'][1]):
            for i in range(GRID['n'][0]):
                c = [GRID['at'][q] + GRID['step'][q] * w for q, w in enumerate((i, j, k))]; c = (c[0], -c[2], c[1])   # Blender's axes
                for axis in ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0)):                       # +x -x +y -y +z -z of the game
                    n = np.array(axis, float); u = np.cross(n, (0, 0, 1) if abs(n[2]) < .5 else (1, 0, 0)); v = np.cross(n, u); m = len(V_); V_ += [tuple(np.array(c) + n * r + (u * p + v * q) * r) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; F.append((m, m + 1, m + 2, m + 3))
    me = bpy.data.meshes.new('probes'); me.from_pydata(V_, [], F); me.uv_layers.new(name='none'); f = np.cross(np.array(V_)[1::4] - np.array(V_)[0::4], np.array(V_)[3::4] - np.array(V_)[0::4]); want = np.tile(np.array(((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0)), float), (len(F) // 6, 1))
    if np.sum(f[0] * want[0]) < 0: me.flip_normals()
    o = bpy.data.objects.new('probes', me); bpy.context.scene.collection.objects.link(o); m = bpy.data.materials.new('probe'); m.use_nodes = True; me.materials.append(m); [setattr(o, f'visible_{k}', False) for k in ('diffuse', 'glossy', 'transmission', 'shadow', 'volume_scatter')]; return o
def only(*objects):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objects]; bpy.context.view_layer.objects.active = objects[0]
if job == 'calm':                                             # takes the grain out of the baked maps (Blender's denoiser, on the picture alone)
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.use_nodes = True; T = S.node_tree
    for name in a[1:] or GROUPS:
        if not os.path.exists(f'{OUT}/{name}-map.npy'): continue
        px = np.load(f'{OUT}/{name}-map.npy'); size = px.shape[0]; im = bpy.data.images.new(name, size, size, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; q = np.ones((size, size, 4), np.float32); q[:, :, :3] = px[:, :, None]; im.pixels.foreach_set(q.ravel()); im.filepath_raw = f'{OUT}/tmp-{name}.exr'; im.file_format = 'OPEN_EXR'; im.save(); im = bpy.data.images.load(f'{OUT}/tmp-{name}.exr'); im.colorspace_settings.name = 'Non-Color'
        T.nodes.clear(); i, d, c = T.nodes.new('CompositorNodeImage'), T.nodes.new('CompositorNodeDenoise'), T.nodes.new('CompositorNodeComposite'); i.image = im; d.use_hdr = True; d.prefilter = 'NONE'; T.links.new(i.outputs[0], d.inputs[0]); T.links.new(d.outputs[0], c.inputs[0]); S.render.resolution_x = S.render.resolution_y = size; S.render.resolution_percentage = 100; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_depth = '16'; S.view_settings.view_transform = 'Raw'; S.render.filepath = f'{OUT}/calm-{name}.exr'; cam = S.camera or bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.camera = cam; cam.name in S.collection.objects or S.collection.objects.link(cam); bpy.ops.render.render(write_still=True)
        r = bpy.data.images.load(f'{OUT}/calm-{name}.exr'); r.colorspace_settings.name = 'Non-Color'; q = np.empty(size * size * 4, np.float32); r.pixels.foreach_get(q); q = q.reshape(size, size, 4)[:, :, 0]; np.save(f'{OUT}/{name}-calm.npy', q); print('@', name, 'calm', float(np.abs(q - px).mean() / px.mean()), flush=True)
elif job == 'uv':
    size = int(a[1]) if len(a) > 1 else 2048; obs = opened(); big = [obs[k] for k in BIG]; t = time.time()
    for o in big: u = o.data.uv_layers.new(name='light'); o.data.uv_layers.active = u
    only(*big); bpy.context.view_layer.objects.active = big[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); print('@ unwrapped', round(time.time() - t), flush=True); bpy.ops.object.mode_set(mode='OBJECT')
    for o in big:                                             # hidden backs get less
        me = o.data; n = len(me.loops); uv = np.empty(n * 2, np.float32); me.uv_layers['light'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); res = np.empty(len(me.polygons), np.float32); me.attributes['res'].data.foreach_get('value', res); total = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', total); k = np.repeat(res, total); uv *= k[:, None]; me.uv_layers['light'].data.foreach_set('uv', uv.ravel())
    only(*big); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, scale=True, margin_method='FRACTION', margin=2.2 / size, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); print('@ packed', round(time.time() - t), flush=True)
    area = 0; real = 0
    for o in big:
        me = o.data; uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['light'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); me.calc_loop_triangles(); tri = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tri); q = uv[tri.reshape(-1, 3)]; area += np.abs(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])).sum() / 2; real += sum(p.area for p in me.polygons); print('@', o.name, 'uv', uv.min(0), uv.max(0))
    print('@ used %.2f of the picture for %.1f m2: %.1f pixels a metre at %d' % (area, real, math.sqrt(area / real) * size, size)); bpy.ops.wm.save_as_mainfile(filepath=FILE)
else:
    bpy.ops.wm.open_mainfile(filepath=FILE); obs = {o.name: o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render}; name = a[1]; lamps, sky, open_, shut, sun = GROUPS[name]; S = light.cycles(64, 8); [setattr(x, 'default_value', BOOST.get(k, 1.) if k in lamps else 0) for k, v in light.wire().items() for x in v]; light.world().default_value = sky; light.hatch(obs, open_); light.outside(); shut and light.shutters()
    if sun: light.sun(math.pi)
    for k in ('charm', 'pen', *json.loads(S['joints'])): obs[k].hide_render = True
    if job == 'light':
        size, samples = int(a[2]) if len(a) > 2 else 1024, int(a[3]) if len(a) > 3 else 64; S.cycles.samples = samples; S.cycles.use_denoising = False; b = S.render.bake; b.use_pass_direct = not sun; b.use_pass_indirect = True; b.use_pass_color = False; b.margin = 6; b.margin_type = 'EXTEND'; t = time.time()
        im = bpy.data.images.new('light', size, size, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; big = [obs[k] for k in BIG]
        for m in {m for o in big for m in o.data.materials if m and m.use_nodes}: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
        for o in big: o.data.uv_layers.active = o.data.uv_layers['light']
        made = f'{OUT}/{name}-made.json'; same = os.path.exists(made) and json.load(open(made)) == [size, samples]; same or json.dump([size, samples], open(made, 'w')); since = max(os.path.getmtime(FILE), os.path.getmtime(made)); fresh = lambda f: os.path.exists(f) and os.path.getmtime(f) > since
        if not fresh(f'{OUT}/{name}-map.npy'): b.target = 'IMAGE_TEXTURES'; b.use_clear = True; only(*big); bpy.ops.object.bake(type='DIFFUSE'); px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); np.save(f'{OUT}/{name}-map.npy', px.reshape(size, size, 4)[:, :, :3].mean(2).astype(np.float32)); print('@', name, 'map', round(time.time() - t), 's', flush=True)
        S.cycles.samples = samples * 2; b.target = 'VERTEX_COLORS'; pr = probes()
        for o in [obs[k] for k in FINE] + [pr]:
            if fresh(f'{OUT}/{name}-{o.name}.npy'): continue
            c = o.data.color_attributes.new('baked', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = c; only(o); bpy.ops.object.bake(type='DIFFUSE'); q = np.empty(len(c.data) * 4, np.float32); c.data.foreach_get('color', q); np.save(f'{OUT}/{name}-{o.name}.npy', q.reshape(-1, 4)[:, :3].mean(1).astype(np.float32))
        print('@', name, 'all', round(time.time() - t), 's')
    elif job == 'round':                                      # round pictures from two places, in colour
        S.cycles.samples = int(a[2]) if len(a) > 2 else 64; S.cycles.use_denoising = True; S.view_settings.view_transform = 'Standard'; S.render.resolution_x, S.render.resolution_y = 768, 384; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_depth = '16'; c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(c); S.camera = c; c.data.type = 'PANO'; setattr(c.data if hasattr(c.data, 'panorama_type') else c.data.cycles, 'panorama_type', 'EQUIRECTANGULAR')
        for i, z in enumerate((.55, -1.45)): c.location = (0, -z, 1.30); c.rotation_euler = (math.pi / 2, 0, math.pi); S.render.filepath = f'{OUT}/{name}-round{i}.exr'; bpy.ops.render.render(write_still=True); q = bpy.data.images.load(S.render.filepath); px = np.empty(768 * 384 * 4, np.float32); q.pixels.foreach_get(px); np.save(f'{OUT}/{name}-round{i}.npy', px.reshape(384, 768, 4)[:, :, :3])
        print('@', name, 'round')
