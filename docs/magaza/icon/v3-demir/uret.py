#!/usr/bin/env python3
"""Every picture of the app's mark, from icon.svg (ADR-288 §4): python3 docs/magaza/icon/v3-demir/uret.py (needs Pillow).

The one path (straight lines and cubic curves, no font) and the two colours are read from icon.svg. iOS's icon is an Icon Composer
file, AppIcon.icon: the dark look is the letter in orange on the dark theme's surface, the tinted one the letter in white on black (iOS
colours it). Its layer says "no glass": iOS 26 lays its own light on a flat picture, and the black letter turned brown. icon.png is the
light look for the share card and the config's general icon. Neither has round corners: the system cuts them. On the splash each theme shows its own icon: the orange tile, or the orange letter on the dark page.
"""
import json
import re
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[3] / 'apps/mobile/assets'
OUT = ASSETS / 'images'
SVG = (HERE / 'icon.svg').read_text()
ORANGE, INK = re.search(r'<rect[^>]*fill="(#\w+)"', SVG)[1], re.search(r'<path[^>]*fill="(#\w+)"', SVG)[1]
DARK = '#18191B'
UNIT, SMOOTH = 1024, 4


def outlines():
    """The path as closed polygons, its curves cut into short lines."""
    parts, x, y = [], 0.0, 0.0
    for command, numbers in re.findall(r'([MHVCZ])([^MHVCZ]*)', re.search(r' d="([^"]+)"', SVG)[1]):
        n = [float(v) for v in numbers.split()]
        if command == 'M':
            parts.append([])
            x, y = n
        elif command == 'H':
            x = n[0]
        elif command == 'V':
            y = n[0]
        elif command == 'C':
            for i in range(1, 64):
                t = i / 64
                parts[-1].append(tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in ((x, n[0], n[2], n[4]), (y, n[1], n[3], n[5]))))
            x, y = n[4:]
        if command != 'Z':
            parts[-1].append((x, y))
    return parts


def draw(name, size, letter, ground=None, corner=0, scale=1.0, mode='RGB'):
    """The mark `size` wide: the letter (at `scale` about the middle) on a ground, or on nothing (then the picture is transparent)."""
    big = size * SMOOTH
    k = big / UNIT
    mask = Image.new('L', (big, big), 0)
    for part in outlines():
        ImageDraw.Draw(mask).polygon([(((px - 512) * scale + 512) * k, ((py - 512) * scale + 512) * k) for px, py in part], fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    tile = Image.new('L', (big, big), 0)
    if ground is not None:
        ImageDraw.Draw(tile).rounded_rectangle((0, 0, big - 1, big - 1), corner * k, fill=255)
    tile = tile.resize((size, size), Image.LANCZOS)
    solid = lambda colour: Image.new('RGB', (size, size), colour)
    picture = Image.composite(solid(letter), solid(ground or letter), mask)
    if mode == 'RGBA':
        picture.putalpha(tile if ground is not None else mask)
    picture.convert(mode).save(OUT / name, optimize=True)


def compose():
    """AppIcon.icon: the ground and the letter, each with its three looks, flat."""
    def looks(*colours):
        solid = [{'solid': 'srgb:' + ','.join(f'{int(c[i:i + 2], 16) / 255:.5f}' for i in (1, 3, 5)) + ',1.00000'} for c in colours]
        return [{'value': solid[0]}, {'appearance': 'dark', 'value': solid[1]}, {'appearance': 'tinted', 'value': solid[2]}]

    letter = {'fill-specializations': looks(INK, ORANGE, '#FFFFFF'), 'glass': False, 'image-name': 'mark.svg', 'name': 'mark'}
    icon = {
        'fill-specializations': looks(ORANGE, DARK, '#000000'),
        'groups': [{'layers': [letter], 'shadow': {'kind': 'none', 'opacity': 0}, 'specular': False, 'translucency': {'enabled': False, 'value': 0.5}}],
        'supported-platforms': {'squares': ['iOS']},
    }
    folder = ASSETS / 'AppIcon.icon'
    (folder / 'Assets').mkdir(parents=True, exist_ok=True)
    (folder / 'icon.json').write_text(json.dumps(icon, indent=2) + '\n')
    path = re.search(r' d="([^"]+)"', SVG)[1]
    (folder / 'Assets/mark.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><path fill="#000000" d="{path}"/></svg>\n')


draw('icon.png', 1024, INK, ORANGE)
compose()
draw('splash-icon.png', 456, INK, ORANGE, corner=230, mode='RGBA')
draw('splash-icon-dark.png', 456, ORANGE, mode='RGBA')
# Android cuts its own shape and keeps only the middle: the letter alone, inside the safe circle, over a flat orange.
draw('android-icon-foreground.png', 512, INK, scale=0.6, mode='RGBA')
draw('android-icon-monochrome.png', 432, '#FFFFFF', scale=0.6, mode='RGBA')
draw('android-icon-background.png', 512, ORANGE, ORANGE)
