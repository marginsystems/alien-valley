# Lamps as switches: which of them glow, how the hatch stands, where the sun is. Used by look.py and bake.py.
import math
import bpy, numpy as np
from mathutils import Matrix, Vector
from ship import LAMPS, KINDS
SUN = None
def ship_way(world, heading=-1.48, pitch=math.radians(3.2), roll=math.radians(-4)):       # a direction of the valley in the frame of the wreck (rotation order YXZ)
    m = Matrix.Rotation(heading, 3, 'Y') @ Matrix.Rotation(pitch, 3, 'X') @ Matrix.Rotation(roll, 3, 'Z'); return m.transposed() @ Vector(world).normalized()
def wire():                                                   # one value for each lamp; returns {name: socket}
    out = {}
    for m in bpy.data.materials:
        if m.name not in ('ship lamp', 'ship screen'): continue
        T = m.node_tree; N, L = T.nodes, T.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); tag = next(n for n in N if n.type == 'ATTRIBUTE' and n.attribute_name == 'tag'); sep = N.new('ShaderNodeSeparateColor'); L.new(tag.outputs['Color'], sep.inputs[0]); total = None
        for i, k in enumerate(LAMPS):
            c = N.new('ShaderNodeMath'); c.operation = 'COMPARE'; L.new(sep.outputs[2], c.inputs[0]); c.inputs[1].default_value = i / 32; c.inputs[2].default_value = .01; e = N.new('ShaderNodeMath'); e.operation = 'MULTIPLY'; L.new(c.outputs[0], e.inputs[0]); e.inputs[1].default_value = 0; s = N.new('ShaderNodeMath'); L.new(e.outputs[0], s.inputs[0]); s.inputs[1].default_value = 0; out.setdefault(k, []).append(e.inputs[1])
            if total: L.new(total, s.inputs[1])
            total = s.outputs[0]
        L.new(total, p.inputs['Emission Strength']); p.inputs['Emission Color'].default_value = (1, 1, 1, 1); m['tint'] = 0
    return out
def tinted():                                                 # for pictures: lamps in their own colours
    for m in bpy.data.materials:
        if m.name == 'ship lamp': T = m.node_tree; t = next(n for n in T.nodes if n.type == 'ATTRIBUTE' and n.attribute_name == 'tint'); p = next(n for n in T.nodes if n.type == 'BSDF_PRINCIPLED'); T.links.new(t.outputs['Color'], p.inputs['Emission Color'])
        if m.name == 'ship screen': next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Color'].default_value = (.35, .55, .36, 1)
def world(colours=False):                                     # returns the strength; plain: white above, a third of it below
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; bg = next(n for n in N if n.type == 'BACKGROUND'); tc = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sp.inputs[0]); r = N.new('ShaderNodeValToRGB'); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -.3; mr.inputs[2].default_value = .6; L.new(sp.outputs[2], mr.inputs[0]); L.new(mr.outputs[0], r.inputs[0]); e = r.color_ramp.elements
    a, b, c, d = ((.30, .17, .09, 1), (.33, .19, .10, 1), (.62, .55, .46, 1), (.22, .36, .62, 1)) if colours else ((.32,) * 3 + (1,), (.34,) * 3 + (1,), (1, 1, 1, 1), (.8, .8, .8, 1)); e[0].color = a; e[1].color = d; x = e.new(.34); x.color = c; x = e.new(.32); x.color = b; L.new(r.outputs[0], bg.inputs[0]); return bg.inputs[1]
def hatch(obs, open_):                                        # 0 closed, 1 the ramp is down
    h = Vector((1.98, -.81, -.02)); m = Matrix.Translation(h) @ Matrix.Rotation(math.radians(104) * open_, 4, 'Y') @ Matrix.Translation(-h)
    for k in ('ramp', 'ramp glass'):
        if k in obs: obs[k].matrix_world = m
def sun(strength, way=(.76, .33, .56), colour=(1, 1, 1)):     # strength: light on a surface that faces it
    d = ship_way(way); s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); bpy.context.scene.collection.objects.link(s); s.data.energy = strength; s.data.angle = .012; s.data.color = colour; s.rotation_euler = Vector((d.x, -d.z, d.y)).to_track_quat('Z', 'Y').to_euler(); return s
def outside():                                                # soil under and around the ship, so that the light from below is right
    me = bpy.data.meshes.new('soil'); me.from_pydata([(-30, -30, -.62), (30, -30, -.62), (30, 30, -.62), (-30, 30, -.62)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new('soil'); m.use_nodes = True; next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.30, .172, .092, 1); me.materials.append(m); o = bpy.data.objects.new('soil', me); bpy.context.scene.collection.objects.link(o); return o
def shutters():                                               # black plates before all panes but the hatch
    V_, F = [], []
    def q(*p): n = len(V_); V_.extend((x, -z, y) for x, y, z in p); F.append((n, n + 1, n + 2, n + 3))
    q((1.75, .70, 3.0), (-1.75, .70, 3.0), (-1.75, 2.5, 2.2), (1.75, 2.5, 2.2)); q((1.75, .70, 3.0), (1.75, 2.5, 2.2), (1.75, 2.5, 1.36), (1.75, .70, 1.45)); q((-1.75, .70, 3.0), (-1.75, 2.5, 2.2), (-1.75, 2.5, .2), (-1.75, .70, .2)); q((1.75, 2.5, 2.2), (-1.75, 2.5, 2.2), (-1.75, 2.3, 1.2), (1.75, 2.3, 1.2)); q((2.005, .8, -.8), (2.005, .8, .15), (2.005, 1.5, .15), (2.005, 1.5, -.8)); q((-2.005, .8, .2), (-2.005, .8, 1.5), (-2.005, 1.8, 1.5), (-2.005, 1.8, .2))
    me = bpy.data.meshes.new('shutters'); me.from_pydata(V_, [], F); m = bpy.data.materials.new('black'); m.use_nodes = True; p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Base Color'].default_value = (0, 0, 0, 1); p.inputs['Specular IOR Level'].default_value = 0; me.materials.append(m); o = bpy.data.objects.new('shutters', me); bpy.context.scene.collection.objects.link(o); return o
def cycles(samples, bounces=6):
    S = bpy.context.scene; S.render.engine = 'CYCLES'; P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'METAL'; P.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in P.devices]; S.cycles.device = 'GPU'; S.cycles.samples = samples; S.cycles.max_bounces = bounces + 4; S.cycles.diffuse_bounces = bounces; S.cycles.glossy_bounces = 3; S.cycles.transparent_max_bounces = 12; S.cycles.caustics_reflective = False; S.cycles.sample_clamp_indirect = 8; return S
