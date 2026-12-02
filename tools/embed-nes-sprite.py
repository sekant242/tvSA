#!/usr/bin/env python3
"""Embed the optimized RGBA sheet so themes.js still installs with ONE URL.

The source image has 6 columns x 4 rows of 40 x 40 pixel frames. It is a
lossless nearest-neighbour reduction (1:6) of the supplied sprite sheet.
No Pillow or runtime image-processing dependency is required here.
"""
import base64
import pathlib
import re
import struct

ROOT = pathlib.Path(__file__).resolve().parents[1]
image = (ROOT / 'ladd/assets/nes-character.png').read_bytes()
assert image[:8] == b'\x89PNG\r\n\x1a\n', 'Expected PNG'
assert struct.unpack('>II', image[16:24]) == (240, 160), 'Expected 240 x 160 sheet'
data = 'data:image/png;base64,' + base64.b64encode(image).decode('ascii')
plugin = ROOT / 'ladd/themes.js'
source = plugin.read_text(encoding='utf-8')
source, count = re.subn(r"var SPRITE_DATA = '[^']*';", "var SPRITE_DATA = '" + data + "';", source)
assert count == 1, 'Expected exactly one SPRITE_DATA declaration'
plugin.write_text(source, encoding='utf-8')
print('Embedded', len(image), 'bytes into ladd/themes.js')
