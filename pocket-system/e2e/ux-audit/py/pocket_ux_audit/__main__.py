#!/usr/bin/env python3
"""CLI entry: python -m pocket_ux_audit --job path/to/job.json"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Sepzok UX audit runner")
    parser.add_argument("--job", required=True, help="Path to job.json from run.mjs")
    args = parser.parse_args(argv)
    job_path = Path(args.job)
    if not job_path.is_file():
        print(f"job file missing: {job_path}", file=sys.stderr)
        return 2
    job = json.loads(job_path.read_text(encoding="utf-8"))

    # Allow running as script path or module
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from pocket_ux_audit.runner import run_job

    try:
        report = asyncio.run(run_job(job))
    except Exception as e:  # noqa: BLE001
        print(f"ux-audit python failed: {e}", file=sys.stderr)
        return 1

    # Exit non-zero if any unexpected failure
    bad = False
    for s in report.get("scenarios") or []:
        if s.get("expectStatus") == "blocked":
            if s.get("status") != "blocked":
                bad = True
        elif s.get("status") == "fail":
            bad = True
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
