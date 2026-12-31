"""Cabin diffuse transfer in its own moving frame.
On a Mergestorm worker run node tools/ride/cabin.mjs, then
blender -b -t 6 --python-exit-code 1 -P tools/ride/bounce.py
The independent direct sun and live valley sky are applied at runtime.
"""
from pathlib import Path
import json
import bpy
import numpy as np

folder = Path("shots/bake")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 64
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 4
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = False
scene.world = bpy.data.worlds.new("Unit sky")
scene.world.use_nodes = True
nodes = scene.world.node_tree
bg = nodes.nodes["Background"]
bg.inputs[0].default_value = (1, 1, 1, 1)
bg.inputs[1].default_value = 1


def mesh(name, points, faces):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points.tolist(), [], faces.tolist())
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj


def diffuse(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes.new("ShaderNodeBsdfDiffuse")
    bsdf.inputs[0].default_value = (*rgb, 1.)
    tree.links.new(bsdf.outputs[0], tree.nodes["Material Output"].inputs[0])
    return mat


room = mesh("CR-07", np.fromfile(folder / "positions", "<f4").reshape(-1, 3),
            np.fromfile(folder / "faces", "<i4").reshape(-1, 3))
for name, color in json.loads((folder / "paints.json").read_text()).items():
    room.data.materials.append(diffuse(name, color))
room.data.polygons.foreach_set("material_index", np.fromfile(folder / "slots", "<i4"))

# Probe positions in Caldera coordinates. Six outward squares per site,
# each with its own 3 by 3 texels, hidden from every other probe's rays.
nx, ny, nz = 15, 10, 22
z, y, x = np.meshgrid(np.linspace(2.04, 6.90, nz), np.linspace(.22, 2.19, ny),
                      np.linspace(-1.61, 1.61, nx), indexing="ij")
centres = np.stack((x, y, z), -1).reshape(-1, 1, 1, 3) * .7
corners = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]])
n = np.repeat(np.eye(3), 2, axis=0)
n[1::2] *= -1
u = np.abs(np.roll(n, 1, axis=1))
v = np.cross(n, u)
d = corners[:, 0, None] * u[:, None, :] + corners[:, 1, None] * v[:, None, :]
points = centres + d * .0008 + n[:, None, :] * .0003
sensor = mesh("Six cosine hemispheres", points.reshape(-1, 3), np.arange(points.size // 3).reshape(-1, 4))
sensor.visible_shadow = sensor.visible_diffuse = sensor.visible_glossy = False
sensor.data.polygons.foreach_set("use_smooth", np.zeros(len(sensor.data.polygons), dtype=bool))
scene.view_layers[0].objects.active = sensor
sensor.select_set(True)
w, h, ss = nx * 6, ny * nz, 3
iy, ix = np.mgrid[:h, :w]
uv = (np.stack((ix, iy), -1).reshape(-1, 1, 2) + .5 + .491 * corners) / [w, h]
layer = sensor.data.uv_layers.new()
layer.uv.foreach_set("vector", uv.ravel().astype(np.float32))
white = diffuse("Cosine collector", (1, 1, 1))
sensor.data.materials.append(white)
target = white.node_tree.nodes.new("ShaderNodeTexImage")
image = bpy.data.images.new("Radiance", w * ss, h * ss, float_buffer=True)
image.colorspace_settings.name = "Non-Color"
target.image = image
white.node_tree.nodes.active = target
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=0)
raw = np.empty(w * h * ss * ss * 4, dtype=np.float32)
image.pixels.foreach_get(raw)
faces = raw.reshape(h, ss, w, ss, 4).mean(axis=(1, 3))[:, :, :3].reshape(nz, ny, nx, 6, 3)
assert np.isfinite(faces).all() and faces.std() > .02
np.save(folder / "six.npy", faces)
# Project to mean RGB, first moment RGB-weighted direction and strength.
# Separate unit sky visibility from the directional component so a vehicle
# can cross a cloud shadow without adding the baked light twice.
rgb = faces.mean(axis=-2)
power = faces @ [.2126, .7152, .0722]
moment = power @ n
length = np.linalg.norm(moment, axis=-1, keepdims=True)
direction = moment / np.maximum(length, .0001)
strength = np.minimum(length / np.maximum(.01, power.mean(axis=-1, keepdims=True) * 2), .94)
pack = np.concatenate((rgb, power.mean(axis=-1, keepdims=True), direction * .5 + .5, strength), axis=-1)
print("Cycles diffuse", nx, ny, nz, "min/median/max", np.percentile(rgb, [0, 50, 100]), "direction", np.mean(strength))
np.rint(np.clip(pack, 0, 1) * 255).astype(np.uint8).transpose(0, 1, 2, 3).tofile("public/ride/cabin.bin")
