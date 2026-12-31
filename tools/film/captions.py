# Draws the film's captions as transparent pictures: python captions.py (needs Pillow, uses the Mac's own font)
import json, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 1920, 1080
lines = json.load(open('tools/film/captions/lines.json'))
big = ImageFont.truetype('/System/Library/Fonts/Avenir Next.ttc', 54, index=2); small = ImageFont.truetype('/System/Library/Fonts/Avenir Next.ttc', 30, index=5)
for name, (a, b) in lines.items():
    shade = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(shade); y = H - 150 if b else H - 118
    for off in ((0, 0),):
        d.text((84, y), a, font=big, fill=(20, 14, 10, 210)); d.text((86, y + 66), b, font=small, fill=(20, 14, 10, 220))
    shade = shade.filter(ImageFilter.GaussianBlur(9)); im = Image.alpha_composite(shade, shade); d = ImageDraw.Draw(im)
    d.text((84, y), a, font=big, fill=(247, 242, 233, 255)); d.text((86, y + 66), b, font=small, fill=(247, 242, 233, 225)); im.save(f'tools/film/captions/{name}.png')
    print(name, a, '|', b)
