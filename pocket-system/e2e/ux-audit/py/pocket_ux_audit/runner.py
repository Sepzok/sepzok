"""Run all scenarios: Playwright Chrome + video + SystemOne nav + browser-use judge."""

from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from playwright.async_api import async_playwright

from .judge import judge_with_llm
from .navigator import NavResult, probe_success, run_navigator
from .op_surface import load_op_surface
from .systemone import SystemOneClient


def default_op_surface_path() -> Path:
    return Path(__file__).resolve().parents[3] / "guided-docs" / "op-surface.json"


def _require_browser_use() -> str:
    try:
        import browser_use  # type: ignore

        return getattr(browser_use, "__version__", "installed")
    except ImportError:
        # Core judge uses OpenAI-compatible LLM on the same Playwright session.
        # Optional: pip install browser-use for the fuller agent stack.
        return "optional-not-installed"



async def run_job(job: dict[str, Any]) -> dict[str, Any]:
    bu_ver = _require_browser_use()
    out_dir = Path(job["outDir"])
    out_dir.mkdir(parents=True, exist_ok=True)
    video_enabled = bool(job.get("videoEnabled"))
    system_one = SystemOneClient(
        job["systemOne"]["baseUrl"],
        job["systemOne"].get("key"),
    )
    llm = job["llm"]
    if not job.get("opSurface"):
        job["opSurface"] = load_op_surface(default_op_surface_path())
    started = datetime.now(timezone.utc).isoformat()
    results: list[dict[str, Any]] = []

    async with async_playwright() as p:
        # Prefer system Chrome (matches e2e channel:'chrome'); fall back to bundled chromium.
        try:
            browser = await p.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = await p.chromium.launch(headless=True)

        for scenario in job.get("scenarios") or []:
            try:
                results.append(
                    await _run_one(
                        browser,
                        scenario,
                        job=job,
                        system_one=system_one,
                        llm=llm,
                        out_dir=out_dir,
                        video_enabled=video_enabled,
                    )
                )
            except Exception as e:  # noqa: BLE001 — keep remaining scenarios
                results.append(
                    {
                        "id": scenario.get("id"),
                        "surface": scenario.get("surface"),
                        "expectStatus": scenario.get("expectStatus"),
                        "status": "fail",
                        "video": None,
                        "nav_trace": [f"run_error:{e}"],
                        "nav_reason": str(e),
                        "findings": [],
                        "scores": None,
                    }
                )

        try:
            await browser.close()
        except Exception:
            pass

    finished = datetime.now(timezone.utc).isoformat()
    report = {
        "runId": job["runId"],
        "startedAt": started,
        "finishedAt": finished,
        "videoEnabled": video_enabled,
        "browserUse": bu_ver,
        "scenarios": results,
    }
    (out_dir / "result.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return report


async def _run_one(
    browser,
    scenario: dict[str, Any],
    *,
    job: dict[str, Any],
    system_one: SystemOneClient,
    llm: dict[str, str],
    out_dir: Path,
    video_enabled: bool,
) -> dict[str, Any]:
    sid = scenario["id"]
    expect_blocked = scenario.get("expectStatus") == "blocked"
    vp = scenario.get("viewport") or {"width": 390, "height": 844}
    video_dir = out_dir / "videos" / sid
    if video_dir.exists():
        shutil.rmtree(video_dir)
    video_dir.mkdir(parents=True, exist_ok=True)

    context_kwargs: dict[str, Any] = {
        "viewport": {"width": int(vp["width"]), "height": int(vp["height"])},
        "locale": "zh-CN",
    }
    if video_enabled:
        context_kwargs["record_video_dir"] = str(video_dir)
        context_kwargs["record_video_size"] = {
            "width": int(vp["width"]),
            "height": int(vp["height"]),
        }

    video_meta: Any = None
    context = await browser.new_context(**context_kwargs)
    page = await context.new_page()

    origin = (
        job["hostOrigin"]
        if scenario.get("surface") == "host"
        else job["marketingOrigin"]
    )
    path = scenario.get("path") or "/"
    url = origin.rstrip("/") + (path if path.startswith("/") else "/" + path)

    max_actions = int(
        scenario.get("maxActions")
        or (job.get("defaults") or {}).get("maxActions")
        or 24
    )

    nav = NavResult(status="fail", reason="not_started")
    judge_out: dict[str, Any] = {"scores": None, "findings": []}
    status = "fail"

    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=60_000)
        await page.wait_for_timeout(800)
        if scenario.get("surface") == "host":
            try:
                await page.wait_for_function(
                    "() => document.documentElement.dataset.pocketE2e === '1'",
                    timeout=30_000,
                )
            except Exception:
                pass

        nav = await run_navigator(
            page,
            system_one,
            goal=scenario["goal"],
            hints=list(scenario.get("hints") or []),
            soft_hints=list(scenario.get("softHints") or []),
            nav_contract=scenario.get("navContract"),
            max_actions=max_actions,
            expect_blocked=expect_blocked,
            op_surface=job.get("opSurface"),
        )

        probed = await probe_success(page, scenario.get("successProbe") or {"type": "none"})

        if expect_blocked:
            status = "blocked" if nav.status == "blocked" else "fail"
            if status == "fail":
                judge_out["findings"] = [
                    {
                        "severity": "P1",
                        "title": "iframe 负例未拦截",
                        "evidence": f"nav.status={nav.status}",
                        "heuristic": "other",
                    }
                ]
        elif nav.status == "blocked":
            status = "blocked"
        elif nav.status == "done" or probed:
            status = "pass" if (probed or nav.status == "done") else "fail"
            if nav.status == "done" and not probed:
                # Model claimed done but probe failed
                status = "fail"
                nav.reason = (nav.reason or "") + "+probe_failed"
            elif probed and nav.status != "done":
                status = "pass"
        else:
            status = "fail"

        if not expect_blocked:
            try:
                judge_out = await judge_with_llm(
                    page,
                    goal=scenario["goal"],
                    nav_status=nav.status,
                    nav_trace=nav.trace,
                    llm_base=llm["base"],
                    llm_key=llm["key"],
                    llm_model=llm["model"],
                )
            except Exception as e:  # noqa: BLE001
                judge_out = {
                    "scores": {
                        "clarity": 1,
                        "stepBurden": 1,
                        "errorRecovery": 1,
                        "rationale": f"judge failed: {e}",
                    },
                    "findings": [
                        {
                            "severity": "P1",
                            "title": "Judge failed",
                            "evidence": str(e),
                            "heuristic": "other",
                        }
                    ],
                }
                if status == "pass":
                    status = "fail"

    except Exception as e:  # noqa: BLE001
        status = "fail"
        nav = NavResult(status="fail", reason=str(e), trace=nav.trace + [f"page_error:{e}"])
    finally:
        try:
            await context.close()
        except Exception:
            pass
        if video_enabled:
            video_meta = _collect_video(video_dir, out_dir, sid)
        else:
            video_meta = None

    return {
        "id": sid,
        "surface": scenario.get("surface"),
        "expectStatus": scenario.get("expectStatus"),
        "status": status,
        "video": video_meta,
        "nav_trace": nav.trace,
        "nav_reason": nav.reason,
        "findings": judge_out.get("findings") or [],
        "scores": judge_out.get("scores"),
    }


def _collect_video(video_dir: Path, out_dir: Path, sid: str) -> Any:
    webs = list(video_dir.glob("*.webm"))
    if not webs:
        return {"failed": True, "reason": "no webm written"}
    dest = out_dir / f"{sid}.webm"
    try:
        shutil.move(str(webs[0]), str(dest))
        # cleanup extras
        for extra in webs[1:]:
            try:
                extra.unlink()
            except OSError:
                pass
        try:
            video_dir.rmdir()
        except OSError:
            pass
        return dest.name
    except OSError as e:
        return {"failed": True, "reason": str(e)}
