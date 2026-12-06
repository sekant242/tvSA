#!/usr/bin/env python3
"""Build ladd/assets/monsters-sheet.png from the ten supplied creature sheets.

Each source sheet is a 6 x 3 grid of animation frames on a grey background
(two grey tones on the wendigo sheet, so the key accepts the two most common
border colours). Frames are cropped to their content, normalized into 64 x 64
RGBA cells with nearest-neighbour scaling and combined into one sheet:

    5 creature blocks per row, 2 rows -> 30 x 6 frames of 64 x 64
    sheet size: 1920 x 384, frame index = creature * 18 + local frame

Local frame layout per creature (same as the source rows):
    0-5   idle
    6-11  walk
    12-17 run

Development tool: requires Pillow. The source sheets are NOT stored in the
repository (like the original NES sheet); pass their directory as an argument.

    python3 tools/build-monsters-sprite.py /path/to/monster-sheets
"""
import argparse
import pathlib
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]
COLS, ROWS = 6, 3
FRAME = 64
BLOCKS_PER_ROW = 5
NAMES = [
    'shadow_clown', 'reaper', 'zombie_nun', 'wendigo', 'porcelain_doll',
    'drowned_child', 'faceless_man', 'wolf_demon', 'tree_corpse', 'void_entity',
]


def background_colors(im):
    """The two most common colours on the sheet border: the grey backdrop."""
    from collections import Counter
    border = []
    for x in range(im.width):
        border.append(im.getpixel((x, 0)))
        border.append(im.getpixel((x, im.height - 1)))
    for y in range(im.height):
        border.append(im.getpixel((0, y)))
        border.append(im.getpixel((im.width - 1, y)))
    counts = Counter(border)
    return [c for c, _ in counts.most_common(2)]


def is_background(rgb, bg_colors):
    for bg in bg_colors:
        if abs(rgb[0] - bg[0]) + abs(rgb[1] - bg[1]) + abs(rgb[2] - bg[2]) <= 45:
            return True
    return False


def frame_cells(im, bg_colors):
    """Content bboxes of the 6 x 3 frames, cropped with a small margin."""
    cells = []
    for r in range(ROWS):
        for c in range(COLS):
            x0 = c * im.width // COLS
            x1 = (c + 1) * im.width // COLS
            y0 = r * im.height // ROWS
            y1 = (r + 1) * im.height // ROWS
            px = im.load()
            xs, ys = [], []
            for y in range(y0, y1):
                for x in range(x0, x1):
                    if not is_background(px[x, y], bg_colors):
                        xs.append(x)
                        ys.append(y)
            if not xs:
                raise SystemExit('No content in frame %d,%d of %s' % (r, c, im.filename))
            pad = 2
            box = (max(x0, min(xs) - pad), max(y0, min(ys) - pad),
                   min(x1, max(xs) + 1 + pad), min(y1, max(ys) + 1 + pad))
            cells.append(im.crop(box))
    return cells


def normalize(cell):
    """Fit one frame into a FRAME x FRAME RGBA cell, aspect preserved."""
    cell = cell.convert('RGBA')
    w, h = cell.size
    scale = min(FRAME / w, FRAME / h)
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    cell = cell.resize((nw, nh), Image.NEAREST)
    out = Image.new('RGBA', (FRAME, FRAME), (0, 0, 0, 0))
    out.paste(cell, ((FRAME - nw) // 2, (FRAME - nh) // 2))
    return out, nh


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sheets', type=pathlib.Path,
                        help='directory containing the ten *_sheet.png files')
    args = parser.parse_args()

    sheets = sorted(args.sheets.glob('*_sheet.png'))
    if len(sheets) != len(NAMES):
        raise SystemExit('Expected %d *_sheet.png files, found %d in %s'
                         % (len(NAMES), len(sheets), args.sheets))

    heights = []
    blocks = []
    for name, sheet in zip(NAMES, sheets):
        im = Image.open(sheet).convert('RGB')
        cells = frame_cells(im, background_colors(im))
        frames = []
        max_h = 0
        for cell in cells:
            frame, nh = normalize(cell)
            frames.append(frame)
            max_h = max(max_h, nh)
        heights.append(round(max_h / FRAME * 80))
        blocks.append(frames)
        print('%-16s %s  frames=%d  height=%dpx' % (name, sheet.name, len(frames), heights[-1]))

    sheet_w = BLOCKS_PER_ROW * COLS * FRAME
    sheet_h = (len(blocks) // BLOCKS_PER_ROW + (1 if len(blocks) % BLOCKS_PER_ROW else 0)) * ROWS * FRAME
    out = Image.new('RGBA', (sheet_w, sheet_h), (0, 0, 0, 0))
    for idx, frames in enumerate(blocks):
        block_x = (idx % BLOCKS_PER_ROW) * COLS * FRAME
        block_y = (idx // BLOCKS_PER_ROW) * ROWS * FRAME
        for f, frame in enumerate(frames):
            fx = block_x + (f % COLS) * FRAME
            fy = block_y + (f // COLS) * FRAME
            out.paste(frame, (fx, fy))

    out_path = ROOT / 'ladd/assets/monsters-sheet.png'
    import io
    buf = io.BytesIO()
    out.save(buf, 'PNG')
    out_path.write_bytes(buf.getvalue())
    print('Wrote %s (%d x %d, %d frames)'
          % (out_path, out.width, out.height, len(blocks) * len(blocks[0])))
    print('MONSTER_HEIGHTS = [%s]' % ', '.join(str(h) for h in heights))


if __name__ == '__main__':
    main()
