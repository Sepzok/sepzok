#!/usr/bin/env python3
"""Crop head layer above torso overlap for demo.anime.breath."""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / 'src/lib/presets/actor2d-shared/anime-breath'


def top_opaque_row(img: Image.Image) -> int:
    w, h = img.size
    px = img.load()
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 20:
                return y
    return 0


def main() -> None:
    head = Image.open(ROOT / 'layer_head.png').convert('RGBA')
    torso = Image.open(ROOT / 'layer_torso_neutral.png').convert('RGBA')
    w, _h = head.size
    torso_top = top_opaque_row(torso)
    crop = head.crop((0, 0, w, torso_top))
    out = ROOT / 'layer_head_crop.png'
    crop.save(out)
    print(crop.size[1], torso_top)


if __name__ == '__main__':
    main()
