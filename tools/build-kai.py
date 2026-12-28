#!/usr/bin/env python3
"""Збирає fonts/sutin-kai.woff2: обрізаний пензлевий шрифт для китайської версії.

    python3 -m pip install fonttools brotli
    python3 tools/build-kai.py ШЛЯХ/LXGWWenKaiGB-Medium.ttf

Шрифт потрібен назвам, табличкам і карткам, тож сюди йдуть знаки всіх китайських рядків
до 16 знаків, а довгий текст гра показує системним шрифтом. Автор LXGW WenKai GB
зарезервував його назву (OFL 1.1), тому обрізаний файл зветься Sutin Kai.
Після зміни китайських назв запусти ще раз: tests/zh-hans.mjs підкаже, коли знаків бракує.
"""
import json, pathlib, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

SHORT = 16
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf8')


def block(start, end):
    a = html.index(start) + len(start)
    return html[a:html.index(end, a)]


strings = [json.loads(m) for m in re.findall(r'": ("(?:[^"\\]|\\.)*")', block('const ZH={', '\n  };'))]
strings += [json.loads(row)[2] for row in re.findall(r'^\s*(\[".*?"\])[,\]]', block('const UI_ZH=[', '\n(function'), re.M)]
strings += re.findall(r"Z:'(.)'", html)
chars = {c for s in strings if len(s) <= SHORT for c in s if ord(c) >= 0x2E80}
chars |= {chr(c) for c in range(0x20, 0x7F)} | set('·№×「」，。！？：、（）…—')

font = TTFont(sys.argv[1])
missing = sorted(c for c in chars if ord(c) not in font.getBestCmap())
if missing:
    print('У шрифті немає:', ''.join(missing))
opts = subset.Options()
opts.flavor = 'woff2'
opts.layout_features = []
opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
opts.hinting = False
sub = subset.Subsetter(opts)
sub.populate(unicodes=[ord(c) for c in chars])
sub.subset(font)
names = {1: 'Sutin Kai', 3: 'Sutin Kai subset', 4: 'Sutin Kai', 6: 'SutinKai'}
for rec in list(font['name'].names):
    if rec.nameID in names:
        font['name'].setName(names[rec.nameID], rec.nameID, rec.platformID, rec.platEncID, rec.langID)
out = root / 'fonts' / 'sutin-kai.woff2'
font.flavor = 'woff2'
font.save(out)
(root / 'fonts' / 'sutin-kai.txt').write_text(''.join(sorted(c for c in chars if c not in missing)) + '\n', encoding='utf8')
print(f'{out.relative_to(root)}: {len(chars) - len(missing)} знаків, {out.stat().st_size} байтів')
