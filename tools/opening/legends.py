import math
from PIL import Image, ImageDraw, ImageFont


def control_labels(keep, text, rubbed, dial, bold, mono):
    ink = (29, 31, 30)
    ivory = (232, 225, 203)
    brass = (221, 163, 70)
    rust = (162, 51, 27)
    size = 256
    for name, units, paper, line in [('pressure', 'BAR', ivory, ink), ('current', 'AMP', ink, ivory)]:
        face = dial(40, size, 135, 405, True, line, paper, units)
        d = ImageDraw.Draw(face)
        d.arc((24, 24, 232, 232), 338, 404, fill=rust if paper == ivory else brass, width=5)
        d.arc((24, 24, 232, 232), 248, 296, fill=(90, 134, 110), width=4)
        keep('aux ' + name, face, 27)

    rose = Image.new('RGBA', (512, 512), (*ink, 0))
    d = ImageDraw.Draw(rose)
    d.ellipse((2, 2, 510, 510), fill=ink)
    for i in range(72):
        a = math.tau * i / 72
        def at(r):
            return 256 + math.sin(a) * r, 256 - math.cos(a) * r
        d.line([at(241), at(202 if i % 6 == 0 else 218 if i % 2 == 0 else 231)], fill=ivory, width=5 if i % 6 == 0 else 3)
        if i % 6 == 0:
            word = 'NESW'[i // 18] if i % 18 == 0 else str(i // 2)
            d.text(at(171), word, font=ImageFont.truetype(bold, 56 if i % 18 == 0 else 40),
                   fill=brass if not i else ivory, anchor='mm')
        if i % 9 == 0:
            v = (math.cos(a) * 10, math.sin(a) * 10)
            d.polygon([at(30), at(126 if i % 18 == 0 else 86), (at(50)[0] + v[0], at(50)[1] + v[1])], fill=ivory)
    for r in (130, 135):
        d.ellipse((256 - r, 256 - r, 256 + r, 256 + r), outline=(133, 122, 91), width=2)
    keep('aux compass', rose.resize((size, size), Image.Resampling.LANCZOS), 27)

    for i, line in enumerate(['RCS', 'TRIM', 'IDLE', 'CUT', 'GATE', 'THRUST', 'VHF', 'GUARD', 'MIC', 'VOL', 'SQL', 'BUS']):
        keep('ctl ' + line.lower(), rubbed(text([line], 36, bold, ivory), .3, 130 + i), 35)

    for i, freq in enumerate(('121.500', '122.800')):
        card = text([freq], 42, mono, (26, 26, 22), (185, 181, 142), 6).convert('RGB')
        d = ImageDraw.Draw(card, 'RGBA')
        for x in range(5, card.width, 4):
            d.line((x, 0, x, card.height), fill=(45, 47, 32, 34), width=1)
        keep('ctl com ' + str(i), card.convert('RGBA'), 32)
