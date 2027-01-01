# Lists the parts and sizes of the downloaded Poly Haven props: blender -b --factory-startup --python tools/opening/props.py -- <scans folder>
import bpy, glob, sys
for f in sorted(glob.glob(sys.argv[-1] + '/m_*/model.glb')):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
    print('##', f.split('/')[-2])
    for o in bpy.data.objects:
        if o.type == 'MESH': print('  @', o.name, [round(v, 3) for v in o.dimensions], [round(v, 2) for v in o.matrix_world.translation], len(o.data.polygons), [m.name for m in o.data.materials])
