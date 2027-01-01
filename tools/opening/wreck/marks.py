# What is stencilled on the hull: uv run --with pillow --with numpy python tools/opening/wreck/marks.py <out>
# marks.webp: how much ink, one picture for all. marks.json: where each lies on the ship, seen from outside. `u` and `v` are half its width and height as directions.
import json, math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
out, W, H = sys.argv[1], 2048, 1024
BOLD, FLAT = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf', '/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf'
sheet = Image.new('L', (W, H), 0); pen = [6, 6, 0]; marks = []; luck = random.Random(12)
DARK, RED, ORANGE, PALE = (.030, .031, .033), (.33, .035, .018), (.36, .098, .041), (.60, .56, .48)
WALL = {'left': ((0, 0, -1), (0, 1, 0)), 'right': ((0, 0, 1), (0, 1, 0)), 'top': ((-1, 0, 0), (0, 0, 1))}
def words(lines, size, face=BOLD, gap=1.08, middle=False, frame=0):
    f = ImageFont.truetype(face, size); w = max(int(f.getlength(l)) for l in lines); b = f.getbbox('H'); cap = b[3] - b[1]; h = int(cap + size * gap * (len(lines) - 1)); p = frame * 3 if frame else 2; im = Image.new('L', (w + 2 * p, h + 2 * p), 0); d = ImageDraw.Draw(im)
    for i, l in enumerate(lines): d.text((p + ((w - f.getlength(l)) / 2 if middle else 0), p - b[1] + i * size * gap), l, fill=255, font=f)
    if frame: d.rectangle((0, 0, im.width - 1, im.height - 1), outline=255, width=frame)
    return im
def bridges(im, every):                                        # a stencil leaves small bars in its letters
    d = ImageDraw.Draw(im); [d.rectangle((x, 0, x + max(3, every // 16), im.height), fill=0) for x in range(every // 2, im.width, every)]; return im
def arrow(w, h): im = Image.new('L', (w, h), 0); ImageDraw.Draw(im).polygon([(0, h * .3), (w * .6, h * .3), (w * .6, 0), (w, h / 2), (w * .6, h), (w * .6, h * .7), (0, h * .7)], fill=255); return im
def beside(*ims, gap=14): h = max(i.height for i in ims); o = Image.new('L', (sum(i.width + gap for i in ims) - gap, h), 0); x = 0; [(o.paste(i, (sum(k.width + gap for k in ims[:n]), (h - i.height) // 2))) for n, i in enumerate(ims)]; return o
def place(im, wall, at, wide, ink=DARK):
    if pen[0] + im.width + 6 > W: pen[0], pen[1], pen[2] = 6, pen[1] + pen[2] + 6, 0
    assert pen[1] + im.height + 6 <= H, 'no room left'; sheet.paste(im, (pen[0], pen[1])); u, v = WALL[wall]; a, b = wide / 2, wide / 2 * im.height / im.width
    marks.append(dict(at=at, u=[round(a * q, 5) for q in u], v=[round(b * q, 5) for q in v], rect=[pen[0] / W, pen[1] / H, im.width / W, im.height / H], ink=ink)); pen[0] += im.width + 6; pen[2] = max(pen[2], im.height)
name = words(['WREN'], 420); place(name, 'left', [2, 1.17, -1.50], 1.02)
marks.append(dict(marks[0], at=[-2, 1.17, -1.74], u=[0, 0, .51]))
small = words(['SURVEY VESSEL WREN', 'FIELD STATION 07'], 62, FLAT); place(small, 'left', [2, .885, -1.65], .72); marks.append(dict(marks[-1], at=[-2, .885, -1.89], u=[0, 0, .36]))
place(words(['07'], 400), 'left', [1.9, .34, 1.98], .30); marks.append(dict(marks[-1], at=[-1.9, .50, 1.95], u=[0, 0, .15]))
place(beside(words(['RESCUE'], 120), arrow(150, 84)), 'left', [2, 1.47, -.37], .46, RED)
place(words(['EMERGENCY RELEASE', 'PULL HANDLE  TURN LEFT  STAND CLEAR'], 40, FLAT), 'left', [2, 1.405, -.37], .46, RED)
place(words(['DANGER', 'ENGINE INTAKE', 'KEEP CLEAR 3 M'], 66, BOLD, middle=True, frame=7), 'right', [-2, 1.02, -2.40], .30, RED); place(words(['HOT EXHAUST'], 80, BOLD, frame=7), 'right', [-2.2, .78, -5.1], .34, RED)
place(words(['N2 FILL', '240 BAR MAX'], 44, FLAT), 'left', [2, .885, -2.36], .17); place(words(['NO STEP'], 90), 'top', [.80, 2.5, -2.45], .30); marks.append(dict(marks[-1], at=[-.80, 2.5, .95]))
place(words(['HOIST HERE'], 60), 'left', [2, 1.545, -1.02], .20); marks.append(dict(marks[-1], at=[-2, 1.545, -1.02], u=[0, 0, .10]))
place(words(['GROUND POWER', '28 V DC'], 46, FLAT), 'left', [2, .50, -.40], .20); place(words(['S/N WR-0071-B', 'BUILT 2203  REV 4', 'MASS DRY 6180 KG'], 34, FLAT, frame=4), 'right', [-2, .70, .25], .22); place(words(['BATTERY BAY', 'DISCONNECT BEFORE OPENING'], 40, FLAT), 'right', [-2, .545, -.30], .30)
place(words(['LIFT'], 70), 'right', [-2, .10, -2.60], .11); place(words(['CUT HERE IN EMERGENCY'], 44, FLAT), 'top', [-.80, 2.5, -1.30], .42, RED)
a = np.asarray(sheet, np.float32) / 255; r = np.random.default_rng(4); n = np.asarray(Image.fromarray((r.random((H // 2, W // 2)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)).resize((W, H)), np.float32); n = (n - n.mean()) / n.std(); a *= np.clip(1.25 - .30 * np.clip(n - .6, 0, 3), .25, 1)
Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{out}/marks.webp', quality=82, method=6); json.dump(marks, open(f'{out}/marks.json', 'w'), separators=(',', ':')); print(len(marks), 'marks, rows used', pen[1] + pen[2])
