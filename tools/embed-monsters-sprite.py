#!/usr/bin/env python3
"""Embed the combined creature sheet so themes.js still installs with ONE URL.

The source image is a 1920 x 384 RGBA sheet: 10 creatures x 18 frames of
64 x 64 pixels (5 creature blocks per row, 2 rows). Built from the ten
supplied creature sheets with: python3 tools/build-monsters-sprite.py DIR
No runtime image-processing dependency is required here.
"""
import base64
import pathlib
import re
import struct

ROOT = pathlib.Path(__file__).resolve().parents[1]
image = (ROOT / 'ladd/assets/monsters-sheet.png').read_bytes()
assert image[:8] == b'\x89PNG\r\n\x1a\n', 'Expected PNG'
assert struct.unpack('>II', image[16:24]) == (1920, 384), 'Expected 1920 x 384 sheet'
data = 'data:image/png;base64,' + base64.b64encode(image).decode('ascii')
plugin = ROOT / 'ladd/themes.js'
source = plugin.read_text(encoding='utf-8')
declaration = "var MONSTERS_SPRITE_DATA = '" + data + "';"
if re.search(r"var MONSTERS_SPRITE_DATA = '[^']*';", source):
    source, count = re.subn(r"var MONSTERS_SPRITE_DATA = '[^']*';", declaration, source)
    assert count == 1, 'Expected exactly one MONSTERS_SPRITE_DATA declaration'
else:
    # First run: place the declaration right after the NES sprite block.
    anchor = "    registerTheme('nes', NESTheme);"
    assert source.count(anchor) == 1, 'Expected the NES registration anchor'
    source = source.replace(anchor, declaration + '\n\n' + anchor)
plugin.write_text(source, encoding='utf-8')
print('Embedded', len(image), 'bytes into ladd/themes.js')
