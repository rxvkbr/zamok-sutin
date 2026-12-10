#!/usr/bin/env python3
"""Малює іконку «Замку Сутінь» і кладе всі розміри в AppIcon.appiconset.

    python3 apple/tools/make-icon.py            # потрібен Pillow: pip3 install pillow

Що на іконці: нічна вежа замку під місяцем, тепле вікно, двері, а з лівого нижнього
кута злітає бірюзова Іскра й лишає за собою слід іскор. Кольори взяті з гри:
бірюза Іскри #72e2d2, жар #f0a558, місячний #f3e6c8, чорнило #05070d.

iOS отримує квадрат 1024 без прозорості (система сама скругляє кути).
Mac отримує скруглений квадрат 824 у полотні 1024 з м'якою тінню, як радить Apple.
"""
import math
import os
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'App', 'Assets.xcassets', 'AppIcon.appiconset')
K = 4                       # малюємо вчетверо більше й зменшуємо: гладкі краї
S = 1024 * K


def rgb(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


INK = rgb('0a0b1d')
TEAL = rgb('72e2d2')
EMBER = rgb('f0a558')
MOON = rgb('f6ead0')
WARM = rgb('ffd28a')


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))


def vgrad(size, stops):
    """Вертикальний градієнт: stops = [(0..1, колір), ...] згори донизу."""
    w, h = size
    col = Image.new('RGBA', (1, h))
    px = col.load()
    for y in range(h):
        t = y / (h - 1)
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                px[0, y] = lerp(c0, c1, (t - t0) / (t1 - t0))
                break
    return col.resize((w, h))


def glow(size, cx, cy, r, color, strength=1.0):
    """М'яке кругле сяйво, що згасає до країв."""
    w, h = size
    layer = Image.new('RGBA', (w, h), color[:3] + (0,))
    mask = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(mask)
    steps = 40
    for i in range(steps, 0, -1):
        rr = r * i / steps
        a = int(255 * strength * (1 - i / steps) ** 2)
        d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=a)
    mask = mask.filter(ImageFilter.GaussianBlur(r / 12))
    layer.putalpha(mask)
    return layer


def star4(d, x, y, r, fill, thin=0.2):
    pts = []
    for i in range(8):
        ang = -math.pi / 2 + i * math.pi / 4
        rr = r if i % 2 == 0 else r * thin
        pts.append((x + rr * math.cos(ang), y + rr * math.sin(ang)))
    d.polygon(pts, fill=fill)


def art():
    im = vgrad((S, S), [(0, rgb('3a2c78')), (0.45, rgb('1d1a4a')), (1, rgb('080a1a'))])

    # зорі
    rnd = random.Random(11)
    d = ImageDraw.Draw(im)
    for _ in range(90):
        x, y = rnd.random() * S, rnd.random() * S * 0.62
        r = (1.2 + rnd.random() * 2.8) * K
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 244, 220, int(90 + rnd.random() * 140)))

    # місяць: сяйво й серп, вирізаний маскою (без видимого «відкушеного» кола)
    mx, my, mr = 0.70 * S, 0.27 * S, 0.15 * S
    im.alpha_composite(glow((S, S), mx, my, mr * 3.0, rgb('ffe2a0'), 0.55))
    moon = Image.new('L', (S, S), 0)
    md = ImageDraw.Draw(moon)
    md.ellipse((mx - mr, my - mr, mx + mr, my + mr), fill=255)
    bite = Image.new('L', (S, S), 0)
    ImageDraw.Draw(bite).ellipse((mx - mr * 0.55, my - mr * 1.12, mx + mr * 1.35, my + mr * 0.78), fill=255)
    moon = ImageChops.subtract(moon, bite)
    im.paste(Image.new('RGBA', (S, S), MOON), (0, 0), moon)

    # замок: велика вежа в центрі, дві нижчі обабіч, мур, пагорб
    sil = Image.new('L', (S, S), 0)
    sd = ImageDraw.Draw(sil)

    def u(v):
        return v * S

    def tower(x0, x1, top, roof_h, over=0.02):
        sd.rectangle((u(x0), u(top), u(x1), u(1)), fill=255)
        sd.polygon([(u(x0 - over), u(top)), (u((x0 + x1) / 2), u(top - roof_h)), (u(x1 + over), u(top))], fill=255)

    sd.ellipse((u(-0.3), u(0.80), u(1.3), u(1.5)), fill=255)          # пагорб
    sd.rectangle((u(0.14), u(0.66), u(0.86), u(1)), fill=255)          # мур
    for i in range(9):                                                 # зубці
        x = 0.14 + i * 0.0815
        sd.rectangle((u(x), u(0.625), u(x + 0.045), u(0.67)), fill=255)
    tower(0.17, 0.31, 0.52, 0.17)
    tower(0.69, 0.83, 0.56, 0.15)
    tower(0.385, 0.615, 0.38, 0.27, over=0.03)                         # головна вежа
    sd.rectangle((u(0.37), u(0.38), u(0.63), u(0.40)), fill=255)

    # ледь світлий контур, щоб силует не зливався з небом
    rim = sil.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(6 * K))
    im.paste(Image.new('RGBA', (S, S), rgb('8c7fd8', 120)), (0, 0), ImageChops.subtract(rim, sil).point(lambda v: v // 2))
    body = vgrad((S, S), [(0, rgb('17163a')), (0.6, rgb('0d0d24')), (1, rgb('05060f'))])
    im.paste(body, (0, 0), sil)

    # теплі вікна й двері
    def window(cx, cy, w, h):
        im.alpha_composite(glow((S, S), u(cx), u(cy), u(w) * 2.6, rgb('ffb565'), 0.55))
        dd = ImageDraw.Draw(im)
        x0, x1, y0, y1 = u(cx - w / 2), u(cx + w / 2), u(cy - h / 2), u(cy + h / 2)
        dd.rectangle((x0, y0 + u(w) / 2, x1, y1), fill=WARM)
        dd.pieslice((x0, y0, x1, y0 + u(w)), 180, 360, fill=WARM)

    window(0.5, 0.50, 0.075, 0.12)        # велике вікно головної вежі
    window(0.24, 0.62, 0.04, 0.065)
    window(0.76, 0.655, 0.04, 0.065)
    # двері
    im.alpha_composite(glow((S, S), u(0.5), u(0.86), u(0.16), rgb('ff9c4a'), 0.6))
    dd = ImageDraw.Draw(im)
    dd.rectangle((u(0.455), u(0.80), u(0.545), u(0.92)), fill=EMBER)
    dd.pieslice((u(0.455), u(0.755), u(0.545), u(0.845)), 180, 360, fill=EMBER)

    # Іскра: слід дугою знизу зліва вгору, зірка біля шпиля
    trail = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    td = ImageDraw.Draw(trail)
    sx, sy = 0.27, 0.20
    pts = []
    for i in range(60):
        t = i / 59
        x = 0.04 + (sx - 0.04) * t
        y = 0.62 - (0.62 - sy) * (1 - (1 - t) ** 2)
        pts.append((u(x), u(y)))
    for i in range(len(pts) - 1):
        t = i / (len(pts) - 1)
        td.line([pts[i], pts[i + 1]], fill=TEAL[:3] + (int(40 + 215 * t),), width=int(K * (6 + 26 * t)))
    im.alpha_composite(trail.filter(ImageFilter.GaussianBlur(10 * K)))
    core = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cd = ImageDraw.Draw(core)
    for i in range(len(pts) - 1):
        t = i / (len(pts) - 1)
        cd.line([pts[i], pts[i + 1]], fill=(225, 255, 250, int(20 + 235 * t)), width=int(K * (1 + 7 * t)))
    im.alpha_composite(core.filter(ImageFilter.GaussianBlur(1.5 * K)))
    rnd = random.Random(5)
    d = ImageDraw.Draw(im)
    for i in range(10):
        t = 0.15 + 0.8 * i / 9
        x, y = pts[int(t * 59)]
        x += (rnd.random() - 0.5) * u(0.05)
        y += (rnd.random() - 0.5) * u(0.05)
        r = u(0.004 + 0.006 * t)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(220, 255, 248, 230))
    im.alpha_composite(glow((S, S), u(sx), u(sy), u(0.2), TEAL, 1.0))
    d = ImageDraw.Draw(im)
    star4(d, u(sx), u(sy), u(0.075), (240, 255, 252, 255), 0.18)
    star4(d, u(0.83), u(0.40), u(0.028), (255, 232, 196, 255), 0.2)
    return im


def mac_from(square):
    """Скруглений квадрат 824/1024 з тінню, як у шаблоні Apple для macOS."""
    body, off, rad = 824 * K, 100 * K, 185 * K
    canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((off, off, off + body, off + body), radius=rad, fill=255)
    shadow = mask.filter(ImageFilter.GaussianBlur(14 * K)).point(lambda v: int(v * 0.45))
    shadow = ImageChops.offset(shadow, 0, 10 * K)
    canvas.paste(Image.new('RGBA', (S, S), (0, 0, 0, 255)), (0, 0), shadow)
    tile = square.resize((body, body), Image.LANCZOS)
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    layer.paste(tile, (off, off))
    canvas.paste(layer, (0, 0), mask)
    # тонка світла облямівка, як у системних іконок
    edge = Image.new('L', (S, S), 0)
    ImageDraw.Draw(edge).rounded_rectangle((off, off, off + body, off + body), radius=rad, outline=70, width=2 * K)
    canvas.paste(Image.new('RGBA', (S, S), (255, 255, 255, 255)), (0, 0), edge)
    return canvas


def main():
    big = art()
    ios = big.resize((1024, 1024), Image.LANCZOS).convert('RGB')     # App Store не приймає прозорість
    ios.save(os.path.join(OUT, 'icon-1024.png'), optimize=True)
    mac = mac_from(big).resize((1024, 1024), Image.LANCZOS)
    for n in (1024, 512, 256, 128, 64, 32, 16):
        mac.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, 'mac-%d.png' % n), optimize=True)
    print('іконки в', os.path.normpath(OUT))


if __name__ == '__main__':
    main()
