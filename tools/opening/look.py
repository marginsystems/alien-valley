# A quick picture of the cabin as Cycles sees it: blender -b --factory-startup --python tools/opening/look.py -- <out folder> <state> [samples] [view,view] [WxH]
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ship; from ship import *; import light
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index('--') + 1:]; out, state, samples = a[0], a[1], int(a[2]) if len(a) > 2 else 48; want = a[3].split(',') if len(a) > 3 else []; os.makedirs(out, exist_ok=True)
obs = opened(); S = light.cycles(samples); S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; S.render.resolution_x, S.render.resolution_y = (int(x) for x in (a[4] if len(a) > 4 else '1280x720').split('x')); S.render.image_settings.file_format = 'JPEG'; S.render.image_settings.quality = 90
POWER = {'day': dict(main=9, accent=14, screens=1.2, bench=18, floor=3), 'dark': dict(floor=2.2, screens=.25), 'alarm': dict(screens=1.0, floor=1.5, **{'alarm front': 90, 'alarm rear': 90}), 'open': dict(floor=1.)}[state]; SKY, OPEN = {'day': (2.0, 0), 'dark': (.7, 0), 'alarm': (.7, 0), 'open': (2.2, 1)}[state]
for k, v in light.wire().items(): [setattr(x, 'default_value', POWER.get(k, 1.5 if k.startswith('led') else 0)) for x in v]
light.tinted(); light.world(True).default_value = SKY; light.hatch(obs, OPEN); light.outside()
if OPEN: light.sun(9, colour=(1, .80, .58))
for k, at in (('charm', (.30, 1.905, 1.93)), ('pen', (-.22, 1.12, .95))): obs[k].location = (at[0], -at[2], at[1])
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.clip_start = .02
VIEWS = {'seat': ((0, 1.25, .10), (0, 1.06, 2.2), 72), 'left': ((0, 1.25, .10), (1.6, 1.05, .75), 72), 'right': ((0, 1.25, .10), (-1.5, 1.10, .85), 72), 'back': ((0, 1.25, .12), (.12, 1.05, -2.4), 78), 'stand': ((-.30, 1.70, -1.9), (.10, 1.0, 1.6), 74), 'rear': ((.45, 1.66, .95), (-.35, 1.0, -2.0), 74), 'bench': ((-.62, 1.40, .55), (-1.5, 1.0, .90), 62), 'rack': ((.55, 1.45, -1.25), (1.55, 1.05, -1.30), 62), 'dash': ((.10, 1.30, .85), (-.10, .78, 1.75), 60), 'door': ((-.55, 1.68, .25), (1.6, 1.0, .85), 72), 'floor': ((.30, 1.5, -.9), (-.4, .1, -.4), 62)}
VIEWS.update(down=((0,1.25,.1),(0,.65,.63),72), up=((0,1.25,.1),(0,2.04,.56),78), aft=((.1,1.58,-.63),(0,1.1,-2.7),76), mid=((-0.3,1.36,.02),(-1.5,.87,-.35),78), shoulder=((.11,1.25,-.03),(1.68,1.13,-1.87),75))
for k in want or ['seat', 'left', 'right', 'back', 'stand', 'rear']:
    p, t, fov = VIEWS[k]; p, t = Vector((p[0], -p[2], p[1])), Vector((t[0], -t[2], t[1])); cam.location = p; cam.rotation_euler = (t - p).to_track_quat('-Z', 'Y').to_euler(); cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(fov)
    S.render.filepath = f'{out}/{state}-{k}.jpg'; bpy.ops.render.render(write_still=True); print('@', k, flush=True)
