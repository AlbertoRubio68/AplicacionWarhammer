"""Regeneración opcional con Pillow: figuras geométricas ficticias de ensayo."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).parent
for name, sky, mantle in [('unit', '#c5d0c0', '#284e79'), ('photo', '#e8d5ae', '#244065')]:
    im = Image.new('RGB', (480, 600), sky)
    draw = ImageDraw.Draw(im)
    draw.ellipse((45, 50, 435, 440), fill='#fff0c8')
    draw.ellipse((56, 490, 424, 562), fill='#26353b')
    draw.ellipse((56, 476, 424, 541), fill='#526158')
    draw.polygon([(200, 145), (120, 213), (65, 495), (205, 470), (350, 497), (302, 196)], fill=mantle)
    draw.polygon([(175, 193), (110, 481), (169, 460)], fill='#5587ae')
    draw.polygon([(196, 179), (151, 482), (219, 451)], fill='#142c47')
    draw.line((122, 515, 122, 94), fill='#633e29', width=10)
    draw.polygon([(122, 34), (104, 100), (122, 126), (138, 100)], fill='#768987')
    draw.ellipse((187, 83, 297, 213), fill='#687b80', outline='#293b49', width=6)
    draw.rectangle((184, 137, 301, 158), fill='#172e3b')
    draw.line((239, 93, 239, 184), fill='#ffe2a8', width=12)
    draw.polygon([(174, 231), (274, 203), (374, 231), (355, 410), (274, 480), (193, 410)], fill='#ffedcd', outline='#b88739', width=11)
    draw.polygon([(274, 237), (295, 304), (345, 324), (295, 344), (274, 431), (253, 344), (203, 324), (253, 304)], fill=mantle)
    im.save(root / f'{name}.webp', quality=90)
    im.crop((80, 175, 192, 475)).save(root / f'{name}-detail.webp', quality=90)
