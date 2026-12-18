#!/usr/bin/env python3
"""
Write preview launcher mipmaps: same product logo, glyph facets recoloured.

The background (product plate) is untouched. Each product facet tone is replaced
by the mapped tone; antialiased edges keep their mix ratio against the plate, so
no blue fringe survives. Sizes and adaptive safe zone match generate-host-icons.mjs.

Usage:
  preview-launcher-glyph.py --master <1024.png> --plate "#eff6ff" \
      --palette '{"#3b82f6":"#f59e0b", ...}' --out-res <dir>

Exits non-zero if a mapped source tone is missing from the master (no silent
fallback to the unrecoloured logo).
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

ANDROID_SIZES = [
    ("mipmap-mdpi", 48),
    ("mipmap-hdpi", 72),
    ("mipmap-xhdpi", 96),
    ("mipmap-xxhdpi", 144),
    ("mipmap-xxxhdpi", 192),
]
ADAPTIVE_SAFE = 66 / 108
HEX = set("0123456789abcdefABCDEF")


def parse_hex(value: str):
    v = str(value).strip()
    if len(v) != 7 or v[0] != "#" or any(c not in HEX for c in v[1:]):
        raise SystemExit(f"not a #rrggbb colour: {value!r}")
    return tuple(int(v[i : i + 2], 16) for i in (1, 3, 5))


def recolour(img: Image.Image, plate: tuple, palette: dict) -> Image.Image:
    arr = np.asarray(img.convert("RGBA"), dtype=np.float64)
    rgb = arr[..., :3]
    alpha = arr[..., 3]
    p = np.array(plate, dtype=np.float64)

    flat = rgb.reshape(-1, 3)
    present = {tuple(int(x) for x in c) for c in np.unique(flat, axis=0)}
    for src in palette:
        if parse_hex(src) not in present:
            raise SystemExit(f"source tone {src} not found in master; refusing to guess")

    best_res = np.full(rgb.shape[:2], np.inf)
    best_out = rgb.copy()
    for src_hex, dst_hex in palette.items():
        s = np.array(parse_hex(src_hex), dtype=np.float64)
        t_vec = np.array(parse_hex(dst_hex), dtype=np.float64)
        d = s - p
        dd = float(d @ d)
        v = rgb - p
        t = np.clip((v @ d) / dd, 0.0, 1.0)
        proj = p + t[..., None] * d
        res = np.linalg.norm(rgb - proj, axis=-1)
        out = p + t[..., None] * (t_vec - p)
        better = res < best_res
        best_res = np.where(better, res, best_res)
        best_out = np.where(better[..., None], out, best_out)

    rgba = np.dstack([np.clip(np.rint(best_out), 0, 255), alpha]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def write_res(master: Image.Image, out_res: str) -> None:
    for folder, size in ANDROID_SIZES:
        base = os.path.join(out_res, folder)
        os.makedirs(base, exist_ok=True)
        legacy = master.resize((size, size), Image.Resampling.LANCZOS)
        legacy.save(os.path.join(base, "ic_launcher.png"), "PNG", optimize=True)
        legacy.save(os.path.join(base, "ic_launcher_round.png"), "PNG", optimize=True)

        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        content = max(1, int(round(size * ADAPTIVE_SAFE)))
        resized = master.resize((content, content), Image.Resampling.LANCZOS)
        off = (size - content) // 2
        canvas.paste(resized, (off, off), resized)
        canvas.save(os.path.join(base, "ic_launcher_foreground.png"), "PNG", optimize=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", required=True)
    ap.add_argument("--plate", required=True)
    ap.add_argument("--palette", required=True)
    ap.add_argument("--out-res", required=True)
    args = ap.parse_args()

    palette = json.loads(args.palette)
    if not isinstance(palette, dict) or not palette:
        raise SystemExit("palette must be a non-empty JSON object")
    plate = parse_hex(args.plate)
    master = Image.open(args.master).convert("RGBA")
    if master.size != (1024, 1024):
        raise SystemExit(f"master must be 1024x1024, got {master.size}")

    recoloured = recolour(master, plate, palette)
    write_res(recoloured, args.out_res)
    print(f"preview launcher glyph written: {args.out_res}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
