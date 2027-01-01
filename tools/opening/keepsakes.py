import math
import random
from PIL import Image, ImageDraw, ImageFilter

INK = (56, 58, 53)
PEN = (35, 61, 79)
RUST = (159, 62, 39)
ALPHABET = {
    'A': '082048 1535', 'B': '080030414334043445473808', 'C': '4130100206183847',
    'D': '0800204146372808', 'E': '40000848 0434', 'F': '400008 0434',
    'G': '41301002061838474424', 'H': '0008 4048 0444', 'I': '1030 2028 1838',
    'J': '1040 30371806', 'K': '0008 400448', 'L': '000848',
    'M': '0800254048', 'N': '08004840', 'O': '103041473818070110',
    'P': '08003041432404', 'Q': '103041473818070110 2649', 'R': '08003041432404 2448',
    'S': '4130100103244547381807', 'T': '0040 2028', 'U': '000718384740',
    'V': '002840', 'W': '0018253840', 'X': '0048 4008', 'Y': '002440 2428',
    'Z': '00400848 1434', '0': '103041473818070110', '1': '022028 1838',
    '2': '02103041430848', '3': '004024354647381807', '4': '300545 3038',
    '5': '400004344547381807', '6': '3012030718384745340413', '7': '004018',
    '8': '243341301001031424354738180714', '9': '43341403011030414518',
    '-': '0434', '/': '4008', '.': '1828', '?': '021030414325 2728',
}


def write(d, r, x, y, words, h, ink=PEN, width=1):
    for c in words:
        slant = r.uniform(.02, .24)
        size = h * r.uniform(.116, .135)
        baseline = y + h * r.uniform(-.1, .1)
        for stroke in ALPHABET.get(c, '').split():
            path = [(x + (int(a) + slant * (8 - int(b))) * size, baseline + int(b) * size)
                    for a, b in zip(stroke[::2], stroke[1::2])]
            d.line(path, ink, width, joint='curve')
        x += h * r.uniform(.73, .82)
        y += h * r.uniform(-.035, .035)


def paper(w, h, r, base):
    p = Image.new('RGB', (w, h), base)
    d = ImageDraw.Draw(p)
    for _ in range(w * h // 520):
        x, y, a = r.uniform(0, w), r.uniform(0, h), r.uniform(1, 18)
        d.ellipse((x - a, y - a, x + a, y + a), tuple(i + r.randint(-9, 6) for i in base))
    for i in range(5):
        d.rectangle((i, i, w-i-1, h-i-1), outline=tuple(v - 40 + i * 8 for v in base))
    return p.filter(ImageFilter.GaussianBlur(3))


def grain(pic, r, amount):
    pixels = bytearray(pic.tobytes())
    for i in range(0, len(pixels), 3):
        noise = round(r.gauss(0, amount))
        for j in range(i, i+3):
            pixels[j] = max(0, min(255, pixels[j] + noise))
    pic.frombytes(bytes(pixels))
    return pic.convert('RGBA')


def pencil(d, r, path, ink=INK, fill=None):
    if fill:
        path = [*path, path[0]]
        d.polygon(path, fill)
    for radius in (1.3, .42):
        d.line([(x + r.uniform(-radius, radius), y + r.uniform(-radius, radius)) for x, y in path], ink)


def heron(d, r):
    for ankle, foot in ((156, 147), (173, 188)):
        pencil(d, r, [(163, 132), (ankle, 176), (foot, 212), (foot-16, 214)], (87, 70, 45))
        pencil(d, r, [(foot+8, 215), (foot+2, 212), (ankle+2, 176), (171, 137)])
        d.ellipse((ankle-1, 174, ankle+3, 179), fill=INK)
    pencil(d, r, [(92, 64), (48, 70), (94, 55)], fill=(186, 132, 56))
    pencil(d, r, [(53, 69), (96, 59)])
    pencil(d, r, [(88, 59), (98, 51), (109, 49), (123, 52), (141, 68), (146, 81),
                  (144, 93), (133, 108), (171, 99), (205, 99), (254, 123), (244, 125),
                  (268, 136), (244, 135), (221, 140), (184, 148), (143, 148),
                  (118, 141), (109, 131), (108, 119), (116, 105), (133, 88), (133, 75),
                  (116, 65), (98, 64)], fill=(219, 213, 192))
    for i in range(18):
        pencil(d, r, [(107+i*.65, 55), (126+i*.3, 60), (145+r.gauss(0, 4), 60+i*.34)], (51, 63, 62))
    d.ellipse((99, 54, 106, 61), fill=(185, 132, 41), outline=INK)
    d.ellipse((101, 56, 104, 59), fill=INK)
    for i in range(12):
        x = i * 2 + 113
        pencil(d, r, [(x, 119), (x+r.gauss(-1, 2), 139), (x-6, 158-i)], (140, 123, 90))
    for i in range(12):
        x, y = 264 - i * 3, 130 + i * 1.65
        pencil(d, r, [(163, 110), (217-i*3, 98+i*2), (x, y-2), (x+4, y+3), (188-i*4, y-10)],
               fill=(71+i*5, 81+i*5, 84+i*5))
    for j in range(3):
        for i in range(10):
            x, y = 142+i*5+j*2, 109+j*9-i*.7
            pencil(d, r, [(x, y), (x+14, y-4), (x+34, y+10), (x+22, y+11)],
                   (74, 86, 85), (135+j*15, 147+j*14, 147+j*12))
    for _ in range(80):
        x = r.uniform(80, 236)
        y = r.gauss(214, 3)
        d.line((x, y, x+r.random()*17, y-1), (139, 131, 112))
    pencil(d, r, [(123, 74), (87, 109), (44, 109)], RUST)
    write(d, r, 30, 117, 'FOLDS IN', 10)
    write(d, r, 226, 48, 'AT DAWN', 11)
    write(d, r, 239, 65, '5.20', 10)


def moth(d, r):
    for side in (-1, 1):
        def point(x, y):
            return (168+side*x, y)

        def patch(points, fill):
            pencil(d, r, [point(x, y) for x, y in points], fill=fill)

        patch([(5, 110), (92, 84), (104, 113), (90, 148), (69, 177), (54, 202), (45, 207),
               (48, 178), (37, 170), (25, 166), (14, 148)], (125, 108, 73))
        patch([(4, 106), (19, 88), (53, 70), (101, 51), (142, 46), (136, 68),
               (124, 82), (107, 105), (74, 119), (38, 132), (16, 130)], (166, 129, 70))
        patch([(20, 103), (59, 79), (122, 56), (106, 84), (89, 102),
               (71, 106), (43, 119), (18, 117)], (192, 152, 84))
        for x, y in ((128, 66), (115, 87), (95, 108), (74, 117), (84, 146), (68, 171), (46, 170), (28, 164)):
            pencil(d, r, [point(9, 110), point(x*.55, (110+y)*.47), point(x, y)], (89, 75, 55))
        for _ in range(440):
            x = r.uniform(8, 123)
            y = r.uniform(52, 155)
            if abs(y - (110-x*.38)) < min(x*.4, (139-x)*.33):
                d.line([point(x, y), point(x+3, y-1)], r.choice([(122, 90, 63), (218, 181, 109)]))
        for x, y, a in ((61, 93, 13), (54, 139, 19)):
            cx, cy = point(x, y)
            for k, colour in ((1, INK), (.88, (216, 183, 119)), (.71, RUST), (.53, (51, 76, 70)), (.27, INK)):
                b = k * a
                d.ellipse((cx-b, cy-b, cx+b, cy+b), fill=colour)
            d.ellipse((cx-2, cy-4, cx+2, cy), fill=(236, 225, 196))
        pencil(d, r, [point(2, 90), point(9, 68), point(24, 56), point(35, 59)])
        for i in range(12):
            d.line([point(9+i, 68-i*.7), point(9+i, 58-i*.6)], INK)
    for i in reversed(range(13)):
        y = 92+i*6
        w = 11-i*.65
        d.ellipse((168-w, y, 168+w, y+10), fill=(118, 94, 61), outline=INK)
        d.line((166, y, 164, y+5), (186, 159, 101))
    pencil(d, r, [(228, 145), (272, 180), (300, 180)], RUST)
    write(d, r, 247, 188, 'EYE?', 12)
    write(d, r, 34, 176, '14 MM', 10)
    d.line((33, 193, 74, 193), INK, 2)


def sketch(index, r):
    p = paper(336, 248, r, (229, 218, 189))
    d = ImageDraw.Draw(p)
    for x in range(10, 330, 14):
        d.ellipse((x, 3, x+4, 8), fill=(105, 91, 72))
    write(d, r, 19, 19, ('09 / GREY HERON', '16 / MOTH')[index], 13, INK, 2)
    d.line((18, 37, 160, 36), RUST)
    (heron, moth)[index](d, r)
    write(d, r, 17, 226, ('WEST MARSH', 'FOUND AT THE PORCH LIGHT')[index], 10)
    for i, c in enumerate([(66, 76, 70), (152, 136, 104), (185, 142, 73), (156, 78, 58)]):
        for j in range(12):
            x = 260 + i*14+j
            d.line((x, r.gauss(222, 1), x+2, r.gauss(235, 1)), c)
    return grain(p, r, 6)


def print_card(index, r):
    w = 176
    p = paper(192, 206, r, (235, 227, 210))
    scene = Image.new('RGB', (w, w))
    d = ImageDraw.Draw(scene)
    zenith, horizon, lake = [((64, 104, 143), (230, 218, 183), (50, 84, 89)),
                             ((111, 122, 121), (252, 176, 108), (86, 95, 97))][index]
    for y in range(w):
        t = min(y / 106, 1)
        d.line((0, y, w, y), tuple(round(a+(b-a)*t) for a, b in zip(zenith, horizon)))
    for i in range(270):
        x = r.randrange(w)
        y = r.gauss(41, 6) + .07*x
        d.line((x, y, x+r.random()*16, y-1), (219, 193, 156) if index else (186, 190, 190))
    d.ellipse((117, 56, 133, 72), fill=(255, 242, 188))
    for layer, colour in enumerate(((148, 151, 145), (90, 104, 106), (46, 69, 70))):
        noise = 0
        for x in range(w):
            noise = .83*noise + r.gauss(0, 1.2)
            k = 91 + layer*12 + noise + 17*math.sin(x*.045+layer*2)
            y = k if index else k-24*max(0, 1-abs(x-80)/30)
            d.line((x, y, x, 116), colour)
            if not index and y < 58:
                d.line((x, y, x, y+(58-y)*r.random()), (225, 216, 191))
    for y in range(111, w):
        for x in range(w):
            t = max(0, 1 - (y - 111) / 44)
            light = max(0, 1 - abs(125-x) / r.uniform(4, 26)) * r.uniform(.16, 1)
            shade = tuple(min(255, int(l*.83 + h*(.25*t+light))) for l, h in zip(lake, horizon))
            d.point((x, y), shade)
    if index:
        d.polygon([(0, 73), (40, 81), (58, 105), (78, 114), (0, 126)], (55, 56, 49))
        d.polygon([(21, 81), (31, 81), (29, 58), (23, 58)], (230, 210, 172))
        d.rectangle((22, 60, 30, 64), fill=(149, 48, 31))
        d.rectangle((22, 52, 30, 58), outline=INK, fill=(234, 211, 144))
        d.polygon([(20, 52), (26, 47), (32, 52)], INK)
    for _ in range(800):
        x, y = r.randrange(w), r.randrange(116, w)
        d.line((x, y, x+r.random()*8, y), r.choice([lake, (152, 155, 136)]))
    for _ in range(36):
        x = w - r.random()*56
        h = max(2, (x-122) * r.uniform(.4, 2.5) / (6 if index else 1))
        for j in range(int(h)):
            a = r.random() * j * .23
            d.line((x-a, w-h+j, x+a, w-h+j), (25, 41, 39))
    p.paste(scene.filter(ImageFilter.GaussianBlur(.66)), (8, 8))
    write(ImageDraw.Draw(p), r, 28, 189, ('THE PASS / MAY', 'LAST FERRY')[index], 10)
    return grain(p, r, 6)


def calendar(r):
    p = paper(252, 270, r, (231, 224, 202))
    d = ImageDraw.Draw(p)
    d.rectangle((0, 0, 251, 51), fill=(140, 56, 34))
    write(d, r, 18, 16, 'YEAR 11', 21, (245, 231, 196), 3)
    write(d, r, 184, 20, 'WREN', 13, (243, 221, 188), 2)
    for i in range(35):
        x, y = 14 + i%7*32, 66 + i//7*33
        d.rectangle((x, y, x+32, y+33), outline=(148, 142, 127))
        n = i-1
        if 1 <= n <= 30:
            write(d, r, x+5, y+4, str(n), 10, INK)
        if 1 <= n <= 22:
            for side in (-1, 1):
                d.line((x+r.randint(1, 6), y+16+side*r.randint(8, 15),
                        x+r.randint(24, 34), y+16-side*r.randint(10, 17)), PEN, r.randint(2, 3))
        elif n == 23:
            d.ellipse((x-3, y-4, x+35, y+32), outline=RUST, width=3)
    write(d, r, 70, 242, 'LANDING', 15, RUST, 2)
    return grain(p, r, 5)


def tape(words, r):
    p = paper(164, 44, r, (214, 194, 150))
    write(ImageDraw.Draw(p), r, 12, 12, words, min(21, 166 / len(words)), PEN, 3)
    p = grain(p, r, 5)
    d = ImageDraw.Draw(p)
    for y in range(44):
        d.line((0, y, r.randrange(2, 6), y), (150, 141, 115, 0))
        d.line((157 + r.randrange(4), y, 164, y), (150, 141, 115, 0))
    return p


def grease(r):
    p = Image.new('RGBA', (128, 128), (55, 42, 31, 0))
    d = ImageDraw.Draw(p)
    for _ in range(480):
        start = r.uniform(0, 360)
        a = min(62, max(4, r.gauss(30, 10)))
        d.arc((64-a, 64-a, 64+a, 64+a), start, start+r.uniform(3, 75),
              (45, 32, 22, int(183-abs(a-30)*4)), width=r.randint(1, 6))
    return p.filter(ImageFilter.GaussianBlur(2))


def scuff(r):
    p = Image.new('RGBA', (288, 132), (76, 64, 55, 0))
    d = ImageDraw.Draw(p)
    for _ in range(46):
        x, y = r.uniform(65, 230), r.uniform(28, 100)
        angle = r.gauss(-.1, .32)
        for _ in range(10):
            a, b = r.gauss(x, 11), r.gauss(y, 3)
            length = r.uniform(5, 98)
            ink = r.choice([(46, 42, 37), (179, 161, 130), (64, 55, 47)])
            d.line((a-length/2, b-length*angle/2, a+length/2, b+length*angle/2), (*ink, r.randint(40, 146)))
    return p.filter(ImageFilter.GaussianBlur(.48))


def keepsakes(keep):
    r = random.Random(101)
    for i in range(2):
        keep(f'sketch {i}', sketch(i, r), 16)
    keep('calendar', calendar(r), 15)
    for i in range(2):
        keep(f'print {i}', print_card(i, r), 20)
    keep('scuff', scuff(r), 8)
    keep('grease', grease(r), 10)
    for i, words in enumerate(('SEEDS', 'SOIL 12', 'SPARES', 'DO NOT RESET')):
        keep(f'tape {i}', tape(words, r), 20)
