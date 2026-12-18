#!/usr/bin/env python3
"""
Reject product APK/AAB entries that must stay out when EditionCaps are off:
- unfinished host-module fingerprints in SPA assets (draw/voxel shell entry)
- download Service class names still declared in the merged AndroidManifest
- the pack template (`assets/player-template.apk`) when `--no-pack-template` is set
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from io import BytesIO
from pathlib import Path
from typing import Iterable, List, Optional

FORBIDDEN_MANIFEST_SERVICES = (
    "LlmDownloadService",
    "ImageDownloadService",
)

MODULE_FINGERPRINTS = (
    b"sepzok-draw/shell",
    b"sepzok-voxel/shell",
    b"vendor/sepzok-draw/src",
    b"vendor/sepzok-voxel/src",
)

EXTERNAL_CHECKOUT_FINGERPRINTS = (
    b"/v1/billing/checkout",
    b"/v1/billing/portal",
    b'"paddle"',
    b"'paddle'",
)

ASSET_JS = re.compile(r"(?:^|/)assets/.+\.js$", re.IGNORECASE)
NESTED_APK = re.compile(r"(?:^|/)assets/.+\.apk$", re.IGNORECASE)
PACK_TEMPLATE = re.compile(r"(?:^|/)assets/player-template\.apk$", re.IGNORECASE)


def find_aapt() -> Optional[str]:
    for name in ("aapt2", "aapt"):
        found = shutil.which(name)
        if found:
            return found
    sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if not sdk:
        return None
    build_tools = Path(sdk) / "build-tools"
    if not build_tools.is_dir():
        return None
    versions = sorted(
        [p for p in build_tools.iterdir() if p.is_dir()],
        key=lambda p: p.name,
        reverse=True,
    )
    for ver in versions:
        for name in ("aapt2", "aapt"):
            cand = ver / name
            if cand.is_file():
                return str(cand)
    return None


def manifest_external_file_import_hits(apk_path: str, label: str) -> List[str]:
    aapt = find_aapt()
    if not aapt:
        return [f"{label}: aapt not found, cannot verify external file import absence"]
    try:
        proc = subprocess.run(
            [aapt, "dump", "xmltree", apk_path, "AndroidManifest.xml"],
            check=False,
            capture_output=True,
            text=True,
            timeout=120,
        )
    except (OSError, subprocess.TimeoutExpired) as err:
        return [f"{label}: aapt dump failed: {err}"]
    out = (proc.stdout or "") + (proc.stderr or "")
    if proc.returncode != 0 and not out.strip():
        return [f"{label}: aapt dump exit {proc.returncode}"]
    lower = out.lower()
    if "android.intent.action.send" not in lower and "android.intent.action.view" not in lower:
        return []
    if "application/json" not in lower and "application/octet-stream" not in lower:
        return []
    if ".sepzok.json" not in lower:
        return []
    return [
        f"{label}: manifest still declares external light-app file import intent filters"
    ]


def manifest_service_hits(apk_path: str, label: str) -> List[str]:
    aapt = find_aapt()
    if not aapt:
        # No SDK tools — skip component check (module fingerprint still runs).
        return []
    try:
        proc = subprocess.run(
            [aapt, "dump", "xmltree", apk_path, "AndroidManifest.xml"],
            check=False,
            capture_output=True,
            text=True,
            timeout=120,
        )
    except (OSError, subprocess.TimeoutExpired) as err:
        return [f"{label}: aapt dump failed: {err}"]
    out = (proc.stdout or "") + (proc.stderr or "")
    if proc.returncode != 0 and not out.strip():
        return [f"{label}: aapt dump exit {proc.returncode}"]
    hits: List[str] = []
    for svc in FORBIDDEN_MANIFEST_SERVICES:
        if svc in out:
            hits.append(f"{label}: manifest still declares {svc}")
    return hits


def scan_asset_bytes(data: bytes, label: str) -> List[str]:
    hits: List[str] = []
    for fp in MODULE_FINGERPRINTS:
        if fp in data:
            hits.append(f"{label}: host-module fingerprint {fp.decode()}")
    return hits


def scan_external_checkout_bytes(data: bytes, label: str) -> List[str]:
    hits: List[str] = []
    for fp in EXTERNAL_CHECKOUT_FINGERPRINTS:
        if fp in data:
            hits.append(f"{label}: external-checkout fingerprint {fp.decode()}")
    return hits


def scan_zip(
    data: bytes,
    label: str,
    *,
    check_modules: bool,
    reject_pack_template: bool,
    reject_external_checkout: bool,
) -> List[str]:
    hits: List[str] = []
    with zipfile.ZipFile(BytesIO(data)) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            name = info.filename.replace("\\", "/")
            raw = zf.read(info)
            if reject_pack_template and PACK_TEMPLATE.search(name):
                hits.append(f"{label}!{name}: pack template must stay out of this edition")
            if ASSET_JS.search(name):
                if check_modules:
                    hits.extend(scan_asset_bytes(raw, f"{label}!{name}"))
                if reject_external_checkout:
                    hits.extend(scan_external_checkout_bytes(raw, f"{label}!{name}"))
            if NESTED_APK.search(name):
                hits.extend(
                    scan_zip(
                        raw,
                        f"{label}!{name}",
                        check_modules=check_modules,
                        reject_pack_template=reject_pack_template,
                        reject_external_checkout=reject_external_checkout,
                    )
                )
    return hits


def check_archive(
    path: str,
    *,
    check_modules: bool,
    reject_pack_template: bool,
    reject_external_checkout: bool,
    reject_external_file_import: bool,
) -> List[str]:
    hits: List[str] = []
    # aapt needs a real .apk path; for .aab extract base master apk if present.
    check_path = path
    tmp: Optional[tempfile.TemporaryDirectory[str]] = None
    try:
        if path.endswith(".aab"):
            tmp = tempfile.TemporaryDirectory(prefix="apk-absence-")
            with zipfile.ZipFile(path) as zf:
                # Universal AAB: base/manifest/AndroidManifest.xml is proto;
                # prefer dumping via extracted base-master.apk when present.
                names = zf.namelist()
                master = next(
                    (
                        n
                        for n in names
                        if n.endswith(".apk") and "master" in n.lower()
                    ),
                    None,
                )
                if master:
                    dest = Path(tmp.name) / "base.apk"
                    dest.write_bytes(zf.read(master))
                    check_path = str(dest)
                else:
                    # Fall back: only module fingerprints on the aab zip.
                    check_path = ""
        if check_path:
            hits.extend(manifest_service_hits(check_path, path))
            if reject_external_file_import:
                hits.extend(manifest_external_file_import_hits(check_path, path))
        with open(path, "rb") as fh:
            hits.extend(
                scan_zip(
                    fh.read(),
                    path,
                    check_modules=check_modules,
                    reject_pack_template=reject_pack_template,
                    reject_external_checkout=reject_external_checkout,
                )
            )
    finally:
        if tmp is not None:
            tmp.cleanup()
    return hits


def main(argv: Iterable[str]) -> int:
    args = list(argv)
    check_modules = True
    reject_pack_template = False
    reject_external_checkout = False
    reject_external_file_import = False
    path_args: List[str] = []
    for a in args:
        if a == "--no-modules":
            check_modules = False
        elif a == "--no-pack-template":
            reject_pack_template = True
        elif a == "--no-external-checkout":
            reject_external_checkout = True
        elif a == "--no-external-file-import":
            reject_external_file_import = True
        else:
            path_args.append(a)
    if len(path_args) != 1:
        print(
            "usage: apk-shipping-absence.py [--no-modules] [--no-pack-template] [--no-external-checkout] [--no-external-file-import] <app.apk|app.aab>",
            file=sys.stderr,
        )
        return 2
    path = path_args[0]
    try:
        hits = check_archive(
            path,
            check_modules=check_modules,
            reject_pack_template=reject_pack_template,
            reject_external_checkout=reject_external_checkout,
            reject_external_file_import=reject_external_file_import,
        )
    except (OSError, zipfile.BadZipFile) as err:
        print(f"cannot read {path}: {err}", file=sys.stderr)
        return 2
    if hits:
        print(f"forbidden shipping payloads in {path}:", file=sys.stderr)
        for line in hits:
            print(f"  {line}", file=sys.stderr)
        return 1
    print(
        f"ok: shipping absence checks passed for {path}"
        + (" (modules skipped)" if not check_modules else "")
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
