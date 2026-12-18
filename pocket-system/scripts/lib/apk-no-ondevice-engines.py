#!/usr/bin/env python3
"""Reject APK/AAB entries that must stay runtime downloads (engines + desktop natives)."""

from __future__ import annotations

import re
import sys
import zipfile
from io import BytesIO
from typing import Iterable, List

# Any lib*_{image,llm,needle}.so under lib/ (tip ships none; hosted as libsepzok_*).
ENGINE_SO = re.compile(r"(?:^|/)lib[^/]*_(?:image|llm|needle)\.so$")
DJL_SO = re.compile(r"(?:^|/)libdjl_tokenizer\.so$")
DESKTOP_JNA = re.compile(
    r"(?:^|/)com/sun/jna/(?:aix|darwin|freebsd|linux|openbsd|sunos|win32)-[^/]+/"
)
NESTED_APK = re.compile(r"(?:^|/)assets/.+\.apk$", re.IGNORECASE)


def entry_violation(name: str) -> str | None:
    norm = name.replace("\\", "/")
    if ENGINE_SO.search(norm):
        return f"runtime-download engine: {norm}"
    if DJL_SO.search(norm):
        return f"runtime-download DJL tokenizer: {norm}"
    if "/native/lib/" in norm or norm.startswith("native/lib/"):
        return f"desktop tokenizer native: {norm}"
    if DESKTOP_JNA.search(norm) and not norm.endswith(".class"):
        return f"desktop JNA native: {norm}"
    return None


def scan_zip(data: bytes, label: str) -> List[str]:
    hits: List[str] = []
    with zipfile.ZipFile(BytesIO(data)) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            name = info.filename
            why = entry_violation(name)
            if why:
                hits.append(f"{label}: {why}")
                continue
            if NESTED_APK.search(name.replace("\\", "/")):
                nested = zf.read(info)
                hits.extend(scan_zip(nested, f"{label}!{name}"))
    return hits


def check_archive(path: str) -> List[str]:
    with open(path, "rb") as fh:
        return scan_zip(fh.read(), path)


def main(argv: Iterable[str]) -> int:
    args = list(argv)
    if len(args) != 1:
        print("usage: apk-no-ondevice-engines.py <app.apk|app.aab>", file=sys.stderr)
        return 2
    path = args[0]
    try:
        hits = check_archive(path)
    except (OSError, zipfile.BadZipFile) as err:
        print(f"cannot read {path}: {err}", file=sys.stderr)
        return 2
    if hits:
        print(f"forbidden on-device payloads in {path}:", file=sys.stderr)
        for line in hits:
            print(f"  {line}", file=sys.stderr)
        return 1
    print(f"ok: no on-device engine/desktop native payloads in {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
