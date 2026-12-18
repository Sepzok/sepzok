#!/usr/bin/env python3
"""Reject APK/AAB entries that ship node payloads (runtime paths + host mesh tokens)."""

from __future__ import annotations

import re
import sys
import zipfile
from io import BytesIO
from typing import Iterable, List

FORBIDDEN_TOKENS = (
    "runtime/lan",
    "runtime/display",
    "OpenAppReplica",
    "MineHostCapabilityMesh",
    "PackageTransfer",
)

NESTED_APK = re.compile(r"(?:^|/)assets/.+\.apk$", re.IGNORECASE)


def _ident_byte(value: int) -> bool:
    return (
        48 <= value <= 57
        or 65 <= value <= 90
        or 97 <= value <= 122
        or value == 95
    )


def token_present(hay: bytes, token: str) -> bool:
    """True when the token starts an identifier. A longer name that only contains it does not count."""
    needle = token.encode("ascii")
    start = 0
    while True:
        index = hay.find(needle, start)
        if index < 0:
            return False
        if index == 0 or not _ident_byte(hay[index - 1]):
            return True
        start = index + 1


def entry_hits(name: str, raw: bytes, label: str) -> List[str]:
    hits: List[str] = []
    norm = name.replace("\\", "/")
    for token in FORBIDDEN_TOKENS:
        if token_present(norm.encode("utf-8"), token) or token_present(raw, token):
            hits.append(f"{label}: token {token} in entry {norm}")
    return hits


def scan_zip(data: bytes, label: str) -> List[str]:
    hits: List[str] = []
    with zipfile.ZipFile(BytesIO(data)) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            name = info.filename
            raw = zf.read(info)
            hits.extend(entry_hits(name, raw, label))
            norm = name.replace("\\", "/")
            if NESTED_APK.search(norm):
                hits.extend(scan_zip(raw, f"{label}!{norm}"))
    return hits


def check_archive(path: str) -> List[str]:
    with open(path, "rb") as fh:
        return scan_zip(fh.read(), path)


def main(argv: Iterable[str]) -> int:
    args = list(argv)
    if len(args) != 1:
        print("usage: apk-no-node.py <app.apk|app.aab>", file=sys.stderr)
        return 2
    path = args[0]
    try:
        hits = check_archive(path)
    except FileNotFoundError:
        print(f"missing {path}", file=sys.stderr)
        return 2
    except (OSError, zipfile.BadZipFile) as err:
        print(f"cannot read {path}: {err}", file=sys.stderr)
        return 2
    if hits:
        for line in hits:
            print(line, file=sys.stderr)
        return 1
    print(f"ok: no node payloads in {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))