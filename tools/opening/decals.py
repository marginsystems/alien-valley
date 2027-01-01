# Draws the labels of the ship into one picture and says where each lies: uv run --with pillow tools/opening/decals.py <out folder>
import json, math, os, random, sys
from keepsakes import keepsakes
from legends import control_labels
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont
out = sys.argv[1]; S = 2048; sheet = Image.new('RGBA', (S, S), (255, 255, 255, 0)); place = {}; pen_x = pen_y = 8; row = 0; luck = random.Random(3)
BOLD, FLAT, MONO = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf', '/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf', '/System/Library/Fonts/Menlo.ttc'
if not os.path.isfile(BOLD):
    BOLD, FLAT, MONO = '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf', '/usr/share/fonts/truetype/freefont/FreeSans.ttf', '/usr/share/fonts/truetype/freefont/FreeMono.ttf'
font = lambda f, s: ImageFont.truetype(f if os.path.isfile(f) else (FLAT if f.startswith('/') else f), s)
def keep(name, im, px):                                       # px: how many of its pixels are one centimetre
    global pen_x, pen_y, row
    if pen_x + im.width + 8 > S: pen_x, pen_y, row = 8, pen_y + row + 8, 0
    assert pen_y + im.height + 8 < S, name; sheet.paste(im, (pen_x, pen_y)); place[name] = [pen_x, pen_y, im.width, im.height, round(im.width / px / 100, 4), round(im.height / px / 100, 4)]; pen_x += im.width + 8; row = max(row, im.height)
def text(lines, size, face=FLAT, ink=(28, 28, 27), back=None, pad=0, align='left', gap=1.12, edge=0):
    f = font(face, size); w = max(int(f.getlength(l)) for l in lines); h = int(size * gap * len(lines)); im = Image.new('RGBA', (w + 2 * pad, h + 2 * pad), (*(back or ink), 255 if back else 0)); d = ImageDraw.Draw(im)
    for i, l in enumerate(lines): x = pad if align == 'left' else (w - f.getlength(l)) / 2 + pad; d.text((x, pad + i * size * gap - size * .06), l, fill=(*ink, 255), font=f)
    if edge: d.rectangle((edge, edge, im.width - 1 - edge, im.height - 1 - edge), outline=(*ink, 255), width=edge)
    return im
def rubbed(im, much=.25, seed=1):                             # worn like something that hands and boots have passed for years
    r = random.Random(seed); m = Image.new('L', im.size, 255); d = ImageDraw.Draw(m); a = im.width * im.height
    for _ in range(int(a * .0016 * much)): x, y, s = r.random() * im.width, r.random() * im.height, r.random() ** 3 * 5 + .6; d.ellipse((x - s, y - s * .7, x + s, y + s * .7), fill=int(255 * r.random() * .5))
    for _ in range(int(a * .00016 * much)): x, y, t, l = r.random() * im.width, r.random() * im.height, r.random() * 6.3, 10 + 60 * r.random() ** 2; d.line((x, y, x + math.cos(t) * l, y + math.sin(t) * l), fill=int(120 * r.random()), width=1)
    n = Image.effect_noise(im.size, 60).filter(ImageFilter.GaussianBlur(1.2)).point(lambda v: 255 if v < 150 else 190); m = ImageChops.multiply(m.filter(ImageFilter.GaussianBlur(.5)), n); im.putalpha(ImageChops.multiply(im.getchannel('A'), m)); return im
INK, PALE, RED, AMBER = (26, 26, 25), (222, 216, 200), (150, 40, 26), (196, 120, 34)
def stripes(w, h, a=(24, 24, 23), b=(202, 128, 34), wide=44):
    k = 2; im = Image.new('RGBA', (w * k, h * k), (*b, 255)); d = ImageDraw.Draw(im)
    for x in range(-h * k, w * k + h * k, wide * 2 * k): d.polygon([(x, h * k), (x + h * k, 0), (x + h * k + wide * k, 0), (x + wide * k, h * k)], fill=(*a, 255))
    return im.resize((w, h), Image.LANCZOS)
keep('stripes', rubbed(stripes(1400, 60), .9, 5), 14); keep('stripes2', rubbed(stripes(560, 60), .9, 6), 14)
keep('ship', rubbed(text(['WREN', ], 190, BOLD), .8, 2), 10); keep('ship small', rubbed(text(['SURVEY VESSEL  WREN', 'FIELD STATION 07'], 44, FLAT), .5, 8), 22)
keep('door', rubbed(text(['MAIN HATCH'], 90, BOLD, PALE), .6, 3), 18); keep('door 2', rubbed(text(['KEEP CLEAR OF RAMP', 'CHECK OUTSIDE AIR BEFORE OPENING'], 30, FLAT, PALE), .5, 4), 20)
keep('sleep', rubbed(text(['SLEEP BAY'], 90, BOLD), .6, 9), 18); keep('sleep 2', rubbed(text(['1 PERSON', 'DO NOT WAKE BY HAND'], 30, FLAT), .4, 10), 20)
keep('caution', rubbed(text(['CAUTION'], 46, BOLD, INK, (204, 132, 38), 12), .7, 11), 20); keep('danger', rubbed(text(['HOT SURFACE'], 40, BOLD, PALE, RED, 12), .7, 12), 20)
for i, l in enumerate(['WATER', 'AIR FILTER', 'SAMPLES', 'TOOLS', 'FIRST AID', 'RATIONS', 'SPARES', 'SUIT CARE', 'BATTERIES', 'NOTEBOOKS']): keep(l.lower(), rubbed(text([l], 56, BOLD), .6, 20 + i), 24)
for i, l in enumerate(['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'D4', '07']): keep('n ' + l, rubbed(text([l], 110, BOLD), .7, 40 + i), 22)
for i, l in enumerate(['O2 SUPPLY', 'N2 RETURN', 'COOLANT  >', '<  COOLANT', 'PRESS 1.2 BAR']): keep('pipe %d' % i, rubbed(text([l], 34, BOLD, INK, (206, 198, 178), 8), .6, 60 + i), 24)
keep('notice', rubbed(text(['BEFORE EVERY WALK', '1  Seal and check your mask', '2  Take the scanner', '3  Move slowly, stay low', '4  Never touch, never feed', '5  Leave the place as it was'], 30, FLAT, INK, (214, 208, 190), 22), .35, 71), 26)
keep('list', rubbed(text(['LANDING', 'gyros ........ align', 'shield ....... check', 'tanks ........ vent', 'legs ......... down', 'pod .......... release', 'crawler ...... release', 'lamps ........ on'], 26, MONO, (40, 38, 34), (222, 214, 192), 20, gap=1.25), .3, 72), 24)
keep('placard', rubbed(text(['LOAD LIMIT  240 kg', 'INSPECTED  07 - 2211', 'S/N  WR-0071-B'], 24, MONO, PALE, (36, 37, 38), 14), .5, 73), 24)
# Small words of the switches, one strip each.
rows = [['PITCH', 'ROLL', 'YAW', 'TRIM', 'HOLD', 'AUTO', 'MAN', 'TEST'], ['PUMP 1', 'PUMP 2', 'FAN', 'HEAT', 'VENT', 'PURGE', 'X-FEED', 'BUS A'], ['POD', 'CRAWLER', 'BEACON', 'LEGS', 'SHIELD', 'LAMPS', 'CABIN', 'DOOR'], ['BAT 1', 'BAT 2', 'BAT 3', 'MAIN', 'AUX', 'INV', 'CHG', 'GND']]
for j, r in enumerate(rows):
    f = font(FLAT, 22); im = Image.new('RGBA', (8 * 84, 26), (*PALE, 0)); d = ImageDraw.Draw(im)
    for i, l in enumerate(r): d.text((i * 84 + 42 - f.getlength(l) / 2, 1), l, fill=(*PALE, 255), font=f)
    keep('row %d' % j, rubbed(im, .2, 80 + j), 21)
# A round scale for knobs and a dial with ticks for gauges.
def dial(n, size, a0, a1, numbers=False, ink=PALE, back=None, word=''):
    k = 3; im = Image.new('RGBA', (size * k, size * k), (*(back or ink), 0)); d = ImageDraw.Draw(im); c = size * k / 2
    if back: d.ellipse((4, 4, size * k - 4, size * k - 4), fill=(*back, 255))
    for i in range(n + 1):
        t = math.radians(a0 + (a1 - a0) * i / n); big = i % 5 == 0; r1, r0 = c * .94, c * (.80 if big else .87); d.line((c + math.cos(t) * r0, c + math.sin(t) * r0, c + math.cos(t) * r1, c + math.sin(t) * r1), fill=(*ink, 255), width=(5 if big else 3) * k // 2)
        if numbers and big: f = font(FLAT, int(size * .11 * k)); s = str(i // 5 * 2); d.text((c + math.cos(t) * c * .66 - f.getlength(s) / 2, c + math.sin(t) * c * .66 - size * .06 * k), s, fill=(*ink, 255), font=f)
    if word: f = font(FLAT, int(size * .09 * k)); d.text((c - f.getlength(word) / 2, c * 1.38), word, fill=(*ink, 255), font=f)
    return im.resize((size, size), Image.LANCZOS)
keep('knob', dial(20, 120, 130, 410), 20); keep('gauge 0', dial(40, 190, 135, 405, True, (30, 30, 28), (212, 205, 186), 'BAR'), 24); keep('gauge 1', dial(30, 190, 135, 405, True, (30, 30, 28), (212, 205, 186), 'KELVIN'), 24); keep('gauge 2', dial(40, 190, 135, 405, True, PALE, (22, 23, 24), 'AMP'), 24)
# Arrow, warning triangle, first aid cross.
k = 3; im = Image.new('RGBA', (150 * k, 132 * k), (*INK, 0)); d = ImageDraw.Draw(im); d.polygon([(75 * k, 4 * k), (146 * k, 128 * k), (4 * k, 128 * k)], fill=(204, 132, 38, 255), outline=(*INK, 255), width=9 * k); d.line((75 * k, 46 * k, 75 * k, 88 * k), fill=(*INK, 255), width=11 * k); d.ellipse((68 * k, 98 * k, 82 * k, 112 * k), fill=(*INK, 255)); keep('warn', rubbed(im.resize((150, 132), Image.LANCZOS), .6, 90), 22)
im = Image.new('RGBA', (200, 90), (*INK, 0)); d = ImageDraw.Draw(im); d.polygon([(0, 30), (120, 30), (120, 4), (196, 45), (120, 86), (120, 60), (0, 60)], fill=(*INK, 255)); keep('arrow', rubbed(im, .7, 91), 18)
im = Image.new('RGBA', (120, 120), (*RED, 0)); d = ImageDraw.Draw(im); d.rectangle((44, 8, 76, 112), fill=(*RED, 255)); d.rectangle((8, 44, 112, 76), fill=(*RED, 255)); keep('cross', rubbed(im, .6, 92), 16)
# A photograph from home, pinned beside the console: hills and a low sun, drawn, with a pale rim like a print.
im = Image.new('RGB', (300, 220)); d = ImageDraw.Draw(im)
for y in range(220): t = y / 220; d.line((0, y, 300, y), fill=(int(214 - 60 * t), int(170 + 10 * t - 40 * t * t), int(128 + 40 * t)))
d.ellipse((188, 72, 222, 106), fill=(255, 236, 196))
for j, (c, base, a) in enumerate([((132, 134, 128), 128, 14), ((98, 110, 92), 150, 18), ((58, 76, 52), 176, 12)]): d.polygon([(0, 220)] + [(x, base + a * math.sin(x * .021 * (1 + .4 * j) + j * 2) + a * .4 * math.sin(x * .07 + j)) for x in range(0, 301, 4)] + [(300, 220)], fill=c)
d.rectangle((92, 158, 116, 176), fill=(150, 96, 70)); d.polygon([(88, 158), (104, 144), (120, 158)], fill=(92, 52, 42)); im = im.filter(ImageFilter.GaussianBlur(.9)); card = Image.new('RGBA', (330, 262), (232, 226, 210, 255)); card.paste(im, (15, 15)); ImageDraw.Draw(card).text((100, 238), 'home, spring', fill=(60, 60, 90), font=font('/System/Library/Fonts/Supplemental/Bradley Hand Bold.ttf', 20)); keep('photo', card, 27)
im = Image.new('RGBA', (170, 170), (214, 186, 92, 255)); d = ImageDraw.Draw(im); f = font('/System/Library/Fonts/Supplemental/Bradley Hand Bold.ttf', 27); [d.text((14, 16 + i * 32), l, fill=(48, 44, 60), font=f) for i, l in enumerate(['feed no one!', 'log first', 'sample 12?', 'call Ada'])]; keep('note', im, 23)
if len(sys.argv) > 2:
    old = sys.argv[2]
    sheet = Image.open(old + '/decals.png').convert('RGBA')
    place = json.load(open(old + '/decals.json'))['at']
pen_x, pen_y, row = 8, max(y + h for x, y, w, h, *_ in place.values()) + 8, 0
control_labels(keep, text, rubbed, dial, BOLD, MONO)
for i, word in enumerate(('ESSENTIAL', 'UTILITY', 'CABIN AIR', 'BATTERIES', 'BUS TIE', 'PULL TO ISOLATE', 'AUX POWER', 'COOLANT')):
    keep('bus %d' % i, rubbed(text([word], 25, BOLD, PALE), .2, 150 + i), 26)
keepsakes(keep)
sheet.save(out + '/decals.png'); json.dump({'size': S, 'at': place}, open(out + '/decals.json', 'w')); print(len(place), 'labels, down to', pen_y + row)
