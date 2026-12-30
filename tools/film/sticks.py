import json, math, sys
from PIL import Image, ImageDraw
files, out = sys.argv[2:], sys.argv[1]
W, Hh = 300, 230
rows = []
for f in files:
    d = json.load(open(f)); H = d['plan']['H']; n = len(d['list']); im = Image.new('RGB', (W * n, Hh * 1), (245, 243, 238)); dr = ImageDraw.Draw(im)
    k = 62 / H if d['plan']['form'] not in ('skink', 'crawler', 'crab') else 34 / H
    for i, fr in enumerate(d['list']):
        s, c = math.sin(fr['yaw']), math.cos(fr['yaw']); ax, ay, az = fr['at']; ox = W * i + W * .48; oy = Hh * .82
        def P(p):
            x, y, z = p[0] - ax, p[1] - ay, p[2] - az; fz = x * s + z * c; lx = x * c - z * s
            return (ox + (fz + lx * .22) * k, oy - (y - lx * .16) * k)
        g = [P(p) for p in fr['line']]; g = [p for p in g if W * i <= p[0] < W * (i + 1)]
        dr.line(g, fill=(150, 130, 100), width=2)
        for l in sorted(fr['legs'], key=lambda l: l['side']):
            col = (190, 60, 40) if l['side'] < 0 else (30, 60, 150)
            if not l['stands']: col = tuple(int(v + (255 - v) * .45) for v in col)
            dr.line([P(p) for p in l['pts']], fill=col, width=3)
            if l['stands']: x, y = P(l['pts'][3]); dr.ellipse((x - 3, y - 3, x + 3, y + 3), fill=col)
        for key in ('tail', 'spine', 'neck', 'head'):
            if len(fr[key]) > 1: dr.line([P(p) for p in fr[key]], fill=(40, 40, 40), width=5 if key != 'tail' else 3)
    dr.text((6, 4), '%s %s v %.2f duty %.2f rate %.2f Fr %.2f' % (d['plan']['name'], d['plan']['form'], d['plan']['v'], d['plan']['duty'], d['plan']['rate'], d['plan']['froude']), fill=(0, 0, 0))
    rows.append(im)
w = max(r.width for r in rows); im = Image.new('RGB', (w, Hh * len(rows)), (255, 255, 255))
for i, r in enumerate(rows): im.paste(r, (0, Hh * i))
im.save(out)
