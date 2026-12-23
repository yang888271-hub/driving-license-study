"""앱 아이콘: 파란 지시표지 원 안에 차로가 뻗어 나가는 모양"""
from pathlib import Path
from PIL import Image, ImageDraw
OUT = Path(__file__).resolve().parent.parent / "public/icons"
def draw(size, scale, bg):
    S = 1024; im = Image.new("RGBA", (S, S), bg); d = ImageDraw.Draw(im); c, r = S / 2, S / 2 * scale
    d.ellipse([c - r, c - r, c + r, c + r], fill="#fff"); r *= .93
    disc = Image.new("L", (S, S), 0); ImageDraw.Draw(disc).ellipse([c - r, c - r, c + r, c + r], fill=255)
    art = Image.new("RGBA", (S, S), "#0b57b7"); a = ImageDraw.Draw(art)
    p = lambda x, y: (c + x * r, c + y * r)
    a.polygon([p(-.17, -.5), p(.17, -.5), p(.72, 1.05), p(-.72, 1.05)], fill="#fff")
    for y0, y1, w0, w1 in [(-.42, -.22, .02, .028), (-.08, .2, .034, .046), (.38, .8, .055, .075)]:
        a.polygon([p(-w0, y0), p(w0, y0), p(w1, y1), p(-w1, y1)], fill="#0b57b7")
    im.paste(art, (0, 0), disc); return im.resize((size, size), Image.LANCZOS)
draw(192, .98, (0, 0, 0, 0)).save(OUT / "icon-192.png"); draw(512, .98, (0, 0, 0, 0)).save(OUT / "icon-512.png")
draw(512, .74, "#262c33").save(OUT / "maskable-512.png"); draw(180, .84, "#262c33").convert("RGB").save(OUT / "apple-touch-icon.png")
