#!/usr/bin/env python3
"""Embed the room scenes and the gallery preview so themes.js installs with ONE URL.

ladd/assets/tv-bg.jpg is the landscape Soviet wall-unit scene with the blank
GoldStar screen (the film picture is drawn into its glass at runtime).
ladd/assets/tv-bg-v.jpg is the vertical (portrait) version of the same room.
ladd/assets/tv-preview.jpg is the gallery card artwork.
All are plain baseline JPEGs; no Pillow or runtime processing is required.
"""
import base64
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]


def embed(varname, relpath):
    image = (ROOT / relpath).read_bytes()
    assert image[:3] == b'\xff\xd8\xff', 'Expected JPEG in ' + relpath
    data = 'data:image/jpeg;base64,' + base64.b64encode(image).decode('ascii')
    plugin = ROOT / 'ladd/themes.js'
    source = plugin.read_text(encoding='utf-8')
    source, count = re.subn(
        r"var " + varname + r" = '[^']*';",
        "var " + varname + " = '" + data + "';",
        source,
    )
    assert count == 1, 'Expected exactly one ' + varname + ' declaration'
    plugin.write_text(source, encoding='utf-8')
    print('Embedded', len(image), 'bytes of', relpath, 'into ladd/themes.js')


embed('TV_BG_DATA', 'ladd/assets/tv-bg.jpg')
embed('TV_BG_V_DATA', 'ladd/assets/tv-bg-v.jpg')
embed('TV_PREVIEW_DATA', 'ladd/assets/tv-preview.jpg')
