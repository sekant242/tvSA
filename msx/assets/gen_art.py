#!/usr/bin/env python3
"""Generate the artwork of the tvSA MSX start page into msx/assets/.

No network needed: every image is drawn with ImageMagick so the repository
stays self-contained (no remote hot-linking, no license questions).

Outputs
  assets/hero.jpg            1920x1080  hero of the "Стартовые страницы" page
  assets/tiles/<id>.jpg       400x225    one tile per catalog entry (service image
                                         if supplied, otherwise category pictogram)
  assets/cat/<id>.jpg         hero-like card for every category page

Usage:  python3 assets/gen_art.py [--only tiles|hero|cat]
"""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))      # .../msx
ASSETS = os.path.join(ROOT, 'assets')
TILES = os.path.join(ASSETS, 'tiles')
CATS = os.path.join(ASSETS, 'cat')
CATALOG = os.path.join(ASSETS, 'catalog.json')

# palette per category (top, bottom)
PALETTE = {
    'start': ('#14343a', '#05151a'),
    'movie': ('#3a1414', '#150606'),
    'lampa': ('#3a2c10', '#151006'),
    'iptv':  ('#122a44', '#050f18'),
    'music': ('#3a1630', '#150611'),
    'tv':    ('#0f2b3a', '#04101a'),
    'web':   ('#22252e', '#0a0c10'),
    'fxml':  ('#33280f', '#120e05'),
    'other': ('#242428', '#0b0b0d'),
    'info':  ('#2c1a1f', '#120a0d'),
}


def run(*args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def gradient(top, bottom, size):
    """Vertical gradient as a PNG temp file."""
    tmp = os.path.join(ASSETS, '.grad.png')
    run('convert', '-size', size, f'gradient:{top}-{bottom}', tmp)
    return tmp


def font(size, bold=True):
    return ['-font', 'DejaVu-Sans-Bold' if bold else 'DejaVu-Sans', '-pointsize', str(size)]


def wrap(text, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        if len(cur) + len(w) + 1 > width:
            lines.append(cur)
            cur = w
        else:
            cur = (cur + ' ' + w).strip()
    if cur:
        lines.append(cur)
    return lines


def tile(entry, out):
    """400x225 tile: category pictogram with a readable service name."""
    cat = entry['folders'][0]
    top, bottom = PALETTE.get(cat, PALETTE['web'])
    grad = gradient(top, bottom, '400x225')
    white = 'rgba(255,255,255,0.92)'
    args = ['convert', grad,
            '-fill', 'rgba(255,255,255,0.07)', '-draw', 'circle 60,220 60,300',
            '-stroke', white, '-strokewidth', '9', '-fill', 'none']
    if cat in ('movie', 'lampa', 'start'):
        args += ['-draw', 'circle 200,91 200,143', '-stroke', 'none', '-fill', white,
                 '-draw', 'polygon 185,68 185,114 224,91']
    elif cat in ('iptv', 'tv'):
        args += ['-draw', 'roundrectangle 145,38 255,125 12,12',
                 '-draw', 'line 200,126 200,145', '-draw', 'line 177,146 223,146']
    elif cat == 'music':
        args += ['-stroke', white, '-strokewidth', '10', '-draw', 'line 208,52 208,119',
                 '-draw', 'line 208,52 246,42', '-draw', 'line 246,42 246,108',
                 '-stroke', 'none', '-fill', white, '-draw', 'circle 193,121 193,134',
                 '-draw', 'circle 231,110 231,123']
    elif cat == 'web':
        args += ['-draw', 'circle 200,91 200,145', '-draw', 'ellipse 200,91 24,54 0,360',
                 '-draw', 'line 147,91 253,91', '-draw', 'arc 149,67 251,115 0,180',
                 '-draw', 'arc 149,67 251,115 180,360']
    elif cat == 'fxml':
        args += ['-draw', 'roundrectangle 145,43 255,131 10,10',
                 '-stroke', white, '-strokewidth', '5', '-draw', 'line 145,67 255,67',
                 '-stroke', 'none', '-fill', white, '-draw', 'circle 157,55 157,58',
                 '-draw', 'circle 171,55 171,58', '-draw', 'circle 185,55 185,58']
    else:
        args += ['-draw', 'roundrectangle 151,42 194,84 7,7',
                 '-draw', 'roundrectangle 206,42 249,84 7,7',
                 '-draw', 'roundrectangle 151,98 194,141 7,7',
                 '-draw', 'roundrectangle 206,98 249,141 7,7']
    args += ['-stroke', 'none', '-gravity', 'southwest', *font(19),
             '-fill', 'rgba(255,255,255,0.82)', '-annotate', '+18+16', entry['name'][:26],
             '-quality', '84', out]
    run(*args)


def custom_tile(out):
    """Reusable artwork for the per-category, device-local links shortcut."""
    grad = gradient('#1d3740', '#09151b', '400x225')
    run('convert', grad,
        '-fill', 'rgba(255,255,255,0.10)', '-draw', 'circle 330,40 330,150',
        *font(96), '-fill', 'rgba(255,255,255,0.92)', '-gravity', 'center',
        '-annotate', '+0-12', '+',
        '-gravity', 'southwest', *font(18), '-fill', 'rgba(255,255,255,0.76)',
        '-annotate', '+18+16', 'МОИ ССЫЛКИ',
        '-quality', '84', out)


def category_card(cat, out):
    """1280x720-ish 2:1 card with the category name and description."""
    top, bottom = PALETTE.get(cat['id'], PALETTE['web'])
    grad = gradient(top, bottom, '1200x600')
    lines = wrap(cat['desc'], 46)[:3]
    args = ['convert', grad]
    if cat.get('icon'):
        args += [*font(120), '-fill', 'rgba(255,255,255,0.16)', '-gravity', 'northeast',
                 '-annotate', '+40+30', '']
    args += [*font(58), '-fill', 'white', '-gravity', 'northwest', '-annotate', '+40+70',
             cat['name']]
    for i, line in enumerate(lines):
        args += [*font(26, bold=False), '-fill', 'rgba(255,255,255,0.75)',
                 '-annotate', f'+42+{170 + i * 36}', line]
    args += ['-quality', '86', out]
    run(*args)


def hero(out):
    """1920x1080 brand hero: big tvSA mark, category chips."""
    grad = gradient('#1b2130', '#07090d', '1920x1080')
    args = ['convert', grad,
            '-fill', 'rgba(255,255,255,0.05)', '-draw', 'circle 1650,180 1650,760',
            '-fill', 'rgba(255,255,255,0.04)', '-draw', 'circle 200,980 200,1400',
            *font(190), '-fill', 'white', '-gravity', 'northwest', '-annotate', '+120+330', 'tvSA',
            *font(46, bold=False), '-fill', 'rgba(255,255,255,0.78)',
            '-annotate', '+128+560', 'Стартовая страница для Media Station X',
            *font(30, bold=False), '-fill', 'rgba(255,255,255,0.55)',
            '-annotate', '+128+630', 'Каталог приложений, кино, IPTV и радио — одним пультом',
            '-quality', '88', out]
    run(*args)


def main():
    only = None
    if '--only' in sys.argv:
        only = sys.argv[sys.argv.index('--only') + 1]
    os.makedirs(TILES, exist_ok=True)
    os.makedirs(CATS, exist_ok=True)
    catalog = json.load(open(CATALOG, encoding='utf-8'))
    cats = json.load(open(os.path.join(ASSETS, 'folders.json'), encoding='utf-8'))['categories']

    if only in (None, 'hero'):
        hero(os.path.join(ASSETS, 'hero.jpg'))
        print('hero.jpg')
    if only in (None, 'cat'):
        for c in cats:
            out = os.path.join(CATS, c['id'] + '.jpg')
            category_card(c, out)
            print('cat/' + c['id'] + '.jpg')
    if only in (None, 'tiles'):
        for e in catalog:
            out = os.path.join(TILES, e['id'] + '.jpg')
            tile(e, out)
            print('tiles/' + e['id'] + '.jpg')
        custom_tile(os.path.join(TILES, 'custom.jpg'))
        print('tiles/custom.jpg')
    gp = os.path.join(ASSETS, '.grad.png')
    if os.path.exists(gp):
        os.remove(gp)


if __name__ == '__main__':
    main()
