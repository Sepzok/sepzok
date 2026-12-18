"""Jev-ultrafast-style navigator driven by SystemOne decisions."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from playwright.async_api import Page

from .op_surface import (
    contract_plan,
    home_selector,
    match_names,
    nodes_with_role,
)
from .systemone import SystemOneClient, SystemOneError

OPS = ("CLICK", "TYPE_TEXT", "SELECT", "SCROLL_DOWN", "SCROLL_UP", "WAIT", "DONE", "BLOCKED")


async def explore_soft(
    page: Page,
    surface: dict[str, Any],
    *,
    budget: int,
    soft_hints: list[str] | None = None,
    trace: list[str] | None = None,
    step_base: int = 0,
) -> dict[str, Any]:
    """Budgeted soft clicks after contract. Prefer roles:soft, then softHints names, then return."""
    soft_hints = soft_hints or []
    trace = trace if trace is not None else []
    soft_nodes = nodes_with_role(surface, "soft")
    soft_coverage: dict[str, bool] = {str(n.get("id") or ""): False for n in soft_nodes if n.get("id")}
    clicked_soft: set[str] = set()
    clicks = 0
    for i in range(max(0, int(budget))):
        step = step_base + i
        mid = await clear_known_gates(page, surface, rounds=1)
        if mid:
            trace.append(f"{step}: gates:cleared {mid}")
        # Prefer surface soft nodes not yet clicked.
        hit = False
        for node in soft_nodes:
            nid = str(node.get("id") or "")
            if not nid or nid in clicked_soft:
                continue
            try:
                ok = await _click_node(page, node)
            except Exception:
                ok = False
            clicked_soft.add(nid)
            if ok:
                soft_coverage[nid] = True
                clicks += 1
                hit = True
                trace.append(f"{step}: soft:click soft-node {nid}")
                await page.wait_for_timeout(350)
                await _close_host_overlay(page, trace, step, surface=surface)
                break
            trace.append(f"{step}: soft:miss soft-node {nid}")
        if hit:
            continue
        targets, _iframe = await snapshot_targets(page)
        preferred = _preferred_soft_index(targets, soft_hints)
        if preferred is None:
            # Any remaining guided soft-ish target not yet clicked via softCoverage keys.
            for t in targets:
                guide = str(t.get("guide") or "")
                if guide and guide not in clicked_soft and t.get("kind") == "click":
                    preferred = int(t["index"])
                    break
        if preferred is None:
            trace.append(f"{step}: soft:exhausted")
            break
        t = targets[preferred]
        try:
            await _click_target(page, t)
            clicks += 1
            guide = str(t.get("guide") or "")
            if guide:
                clicked_soft.add(guide)
            name = str(t.get("name") or preferred)
            trace.append(f"{step}: soft:click via=hint name={name!r}")
            await page.wait_for_timeout(350)
            await _close_host_overlay(page, trace, step, surface=surface)
        except Exception as e:  # noqa: BLE001
            trace.append(f"{step}: soft:act_error {e}")
            break
    soft_ids = list(soft_coverage.keys())
    soft_hit = sum(1 for v in soft_coverage.values() if v)
    return {
        "clicks": clicks,
        "coverage": {
            "softNodes": soft_coverage,
            "softHit": soft_hit,
            "softTotal": len(soft_ids),
            "budget": budget,
        },
    }


@dataclass
class NavResult:
    status: str  # done | blocked | fail
    reason: str = ""
    trace: list[str] = field(default_factory=list)
    in_iframe_only: bool = False


async def clear_known_gates(
    page: Page,
    surface: dict[str, Any] | None = None,
    *,
    rounds: int = 3,
) -> list[str]:
    """Dismiss nodes whose roles include gate or dismiss. Names come from the surface."""
    if not surface:
        return []
    gates = nodes_with_role(surface, "gate", "dismiss")
    cleared: list[str] = []
    for _ in range(rounds):
        hit = False
        for node in gates:
            try:
                if await _click_node(page, node):
                    cleared.append(str(node.get("id") or ""))
                    hit = True
                    await page.wait_for_timeout(400)
                    match = node.get("match") if isinstance(node.get("match"), dict) else {}
                    hidden = match.get("waitHidden")
                    if isinstance(hidden, str) and hidden.strip():
                        try:
                            await page.locator(hidden).first.wait_for(state="hidden", timeout=8000)
                        except Exception:
                            pass
                    break
            except Exception:
                continue
        if not hit:
            break
    return cleared


async def snapshot_targets(
    page: Page, *, max_targets: int = 40
) -> tuple[list[dict[str, Any]], int]:
    """Visible interactive controls outside iframes (iframes listed as blocked zone)."""
    data = await page.evaluate(
        """(maxTargets) => {
      const raw = [];
      const iframeCount = document.querySelectorAll('iframe').length;
      const push = (el, kind) => {
        const style = window.getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none') return;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return;
        const label = (
          el.getAttribute('aria-label') ||
          el.getAttribute('data-op') ||
          el.getAttribute('data-guide-target') ||
          el.getAttribute('title') ||
          (el.innerText || '').trim().slice(0, 80) ||
          el.getAttribute('placeholder') ||
          el.tagName
        );
        raw.push({
          kind,
          tag: el.tagName.toLowerCase(),
          guide: el.getAttribute('data-guide-target') || el.getAttribute('data-op') || '',
          name: String(label || '').replace(/\\s+/g, ' ').slice(0, 100),
          href: el.tagName === 'A' ? (el.getAttribute('href') || '') : '',
          disabled: !!(el.disabled || el.getAttribute('aria-disabled') === 'true'),
          guided: !!(el.getAttribute('data-guide-target') || el.getAttribute('data-op')),
        });
      };
      document.querySelectorAll(
        'button, a[href], [role="button"], input, textarea, select, [data-guide-target], [data-op], [tabindex]:not([tabindex="-1"])'
      ).forEach((el) => {
        if (el.closest('iframe')) return;
        const tag = el.tagName.toLowerCase();
        let kind = 'click';
        if (tag === 'input' || tag === 'textarea') kind = 'type';
        else if (tag === 'select') kind = 'select';
        push(el, kind);
      });
      // Prefer guided chrome so dock/settings are not crowded out by shelf cards.
      raw.sort((a, b) => Number(b.guided) - Number(a.guided));
      const out = raw.slice(0, maxTargets).map(({ guided, ...rest }) => rest);
      return { targets: out, iframeCount };
    }""",
        max_targets,
    )
    targets = data.get("targets") or []
    for i, t in enumerate(targets):
        t["index"] = i
    return targets, int(data.get("iframeCount") or 0)


def _state_blob(
    url: str,
    title: str,
    goal: str,
    hints: list[str],
    targets: list[dict[str, Any]],
    iframe_count: int,
    last: str,
) -> str:
    lines = [
        f"url: {url}",
        f"title: {title}",
        f"goal: {goal}",
        f"hints: {', '.join(hints)}",
        f"iframeCount: {iframe_count}",
        f"last: {last}",
        "targets:",
    ]
    for t in targets:
        lines.append(
            f"  [{t['index']}] kind={t['kind']} guide={t.get('guide')!r} name={t.get('name')!r} tag={t.get('tag')}"
        )
    return "\n".join(lines)


async def run_navigator(
    page: Page,
    client: SystemOneClient,
    *,
    goal: str,
    hints: list[str] | None = None,
    soft_hints: list[str] | None = None,
    nav_contract: dict[str, Any] | None = None,
    op_surface: dict[str, Any] | None = None,
    max_actions: int = 24,
    expect_blocked: bool = False,
) -> NavResult:
    hints = hints or []
    soft_hints = soft_hints or []
    explore_hints = list(soft_hints) + [
        h for h in hints if h not in soft_hints and not h.startswith("data-guide-target=")
    ]
    contract_id = str((nav_contract or {}).get("opContractId") or "")
    soft_budget = int((nav_contract or {}).get("softBudget") or 0)
    plan = (
        contract_plan(op_surface, contract_id)
        if op_surface and contract_id
        else []
    )
    guide_hints = [f"data-guide-target={item['guide']}" for item in plan]
    return_after = {item["guide"] for item in plan if item["return_after"]}
    trace: list[str] = []
    last = "start"
    clicked_guides: set[str] = set()
    soft_phase_ran = False

    gate_hits = await clear_known_gates(page, op_surface)
    if gate_hits:
        trace.append(f"gates:cleared {gate_hits}")
        last = f"gates:{','.join(gate_hits)}"

    for step in range(max_actions):
        mid = await clear_known_gates(page, op_surface, rounds=1)
        if mid:
            trace.append(f"{step}: gates:cleared {mid}")
            last = f"gates:{','.join(mid)}"

        # Contract finished → systematic soft explore (same strategy as agent-tnd exploreSoft).
        if (
            not soft_phase_ran
            and soft_budget > 0
            and op_surface
            and _hint_guides(guide_hints)
            and _next_unused_guide(guide_hints, clicked_guides) is None
            and not expect_blocked
            and not _goal_requires_iframe(goal)
        ):
            soft_phase_ran = True
            soft_out = await explore_soft(
                page,
                op_surface,
                budget=soft_budget,
                soft_hints=soft_hints,
                trace=trace,
                step_base=step,
            )
            last = f"soft:clicks={soft_out.get('clicks')}"
            continue

        targets, iframe_count = await snapshot_targets(page)
        url = page.url
        title = await page.title()
        state = _state_blob(url, title, goal, explore_hints, targets, iframe_count, last)

        if expect_blocked or _goal_requires_iframe(goal):
            if iframe_count > 0 and not targets:
                trace.append(f"{step}: BLOCKED no_host_targets iframeCount={iframe_count}")
                return NavResult(
                    status="blocked",
                    reason="iframe_or_no_host_targets",
                    trace=trace,
                    in_iframe_only=True,
                )

        # Drive unused contract / guide-target steps without a SystemOne op round.
        next_guide = _next_unused_guide(guide_hints, clicked_guides)
        op: str | None = None
        op_conf: float | None = None
        if (
            next_guide is not None
            and not expect_blocked
            and not _goal_requires_iframe(goal)
        ):
            drive_idx = _preferred_target_index(targets, guide_hints, clicked_guides)
            if drive_idx is not None:
                op = "CLICK"
                op_conf = 1.0
                trace.append(f"{step}: op=CLICK conf={op_conf} via=contract")
            else:
                try:
                    ok = await _click_guide(page, next_guide, plan)
                except Exception as e:  # noqa: BLE001
                    trace.append(f"{step}: guide_click_error {next_guide} {e}")
                    ok = False
                if not ok:
                    await _close_host_overlay(page, trace, step, surface=op_surface)
                    try:
                        ok = await _click_guide(page, next_guide, plan)
                    except Exception as e:  # noqa: BLE001
                        trace.append(f"{step}: guide_retry_error {next_guide} {e}")
                        ok = False
                if ok:
                    clicked_guides.add(next_guide)
                    trace.append(f"{step}: op=CLICK via=contract name={next_guide!r}")
                    last = f"click:{next_guide}"
                    await page.wait_for_timeout(350)
                    if (
                        next_guide in return_after
                        and _next_unused_guide(guide_hints, clicked_guides)
                    ):
                        await _close_host_overlay(
                            page, trace, step, surface=op_surface
                        )
                    continue
                trace.append(f"{step}: guide_skip {next_guide}")
                clicked_guides.add(next_guide)
                continue

        if op is None:
            try:
                op, op_conf = client.choice(
                    state,
                    "operation",
                    "Pick the next browser operation. Prefer CLICK on data-guide-target from hints. "
                    "DONE only if the goal is already satisfied on the host page (dock/settings visible as required). "
                    "Never DONE while a modal or risk interstitial is still on screen. "
                    "BLOCKED only if the goal needs iframe/canvas/upload or truly cannot proceed.",
                    {o: o for o in OPS},
                )
            except SystemOneError as e:
                trace.append(f"{step}: systemone_error {e}")
                return NavResult(status="fail", reason=str(e), trace=trace)

            op = op.strip().upper()
            if op not in OPS:
                trace.append(f"{step}: invalid_op {op}")
                return NavResult(status="fail", reason=f"invalid_op:{op}", trace=trace)

            trace.append(f"{step}: op={op} conf={op_conf}")

        if op == "DONE":
            if _goal_requires_iframe(goal):
                trace.append(f"{step}: rewrite DONE->BLOCKED iframe_goal")
                return NavResult(
                    status="blocked",
                    reason="iframe_goal_unsupported",
                    trace=trace,
                    in_iframe_only=True,
                )
            if _premature_done(guide_hints, targets, clicked_guides):
                nxt = _next_unused_guide(guide_hints, clicked_guides)
                if nxt:
                    try:
                        if await _click_guide(page, nxt, plan):
                            clicked_guides.add(nxt)
                            trace.append(f"{step}: rewrite DONE->contract {nxt}")
                            last = f"click:{nxt}"
                            await page.wait_for_timeout(350)
                            continue
                    except Exception as e:  # noqa: BLE001
                        trace.append(f"{step}: premature_guide_error {e}")
                trace.append(f"{step}: rewrite DONE->CLICK premature")
                op = "CLICK"
            else:
                return NavResult(status="done", reason="done", trace=trace)

        if op == "BLOCKED":
            if _goal_requires_iframe(goal) or expect_blocked:
                return NavResult(
                    status="blocked",
                    reason="model_blocked",
                    trace=trace,
                    in_iframe_only=_goal_requires_iframe(goal),
                )
            nxt = _next_unused_guide(guide_hints, clicked_guides)
            if nxt:
                try:
                    if await _click_guide(page, nxt, plan):
                        clicked_guides.add(nxt)
                        trace.append(f"{step}: rewrite BLOCKED->contract {nxt}")
                        last = f"click:{nxt}"
                        await page.wait_for_timeout(350)
                        continue
                except Exception as e:  # noqa: BLE001
                    trace.append(f"{step}: blocked_guide_error {e}")
            if _hint_guides(guide_hints) and _next_unused_guide(guide_hints, clicked_guides) is None:
                trace.append(f"{step}: BLOCKED after contract -> DONE")
                return NavResult(status="done", reason="blocked_after_hints", trace=trace)
            if targets and _hint_guides(guide_hints):
                trace.append(f"{step}: rewrite BLOCKED->CLICK soft")
                op = "CLICK"
            else:
                return NavResult(
                    status="blocked",
                    reason="model_blocked",
                    trace=trace,
                    in_iframe_only=False,
                )

        if op == "WAIT":
            if _hint_guides(guide_hints) and _next_unused_guide(guide_hints, clicked_guides) is None:
                await page.wait_for_timeout(800)
                trace.append(f"{step}: WAIT after contract -> DONE")
                return NavResult(status="done", reason="wait_after_hints", trace=trace)
            await page.wait_for_timeout(800)
            last = "wait"
            continue

        if op in ("SCROLL_DOWN", "SCROLL_UP"):
            delta = 400 if op == "SCROLL_DOWN" else -400
            await page.mouse.wheel(0, delta)
            last = op.lower()
            continue

        if not targets:
            trace.append(f"{step}: no_targets -> BLOCKED")
            return NavResult(status="blocked", reason="no_targets", trace=trace)

        criteria = {
            str(t["index"]): f"{t.get('kind')} {t.get('guide') or ''} {t.get('name') or ''}".strip()
            for t in targets
        }
        preferred = _preferred_target_index(targets, guide_hints, clicked_guides)
        if preferred is None and soft_hints:
            preferred = _preferred_soft_index(targets, soft_hints)
        if preferred is not None and op == "CLICK":
            idx = preferred
            t_conf = 1.0
            via = "contract" if _hint_guides(guide_hints) else "soft"
            trace.append(
                f"{step}: target={idx} conf={t_conf} name={targets[idx].get('name')!r} via={via}"
            )
        elif len(criteria) == 1:
            idx = int(next(iter(criteria.keys())))
            t_conf = 1.0
            trace.append(
                f"{step}: target={idx} conf={t_conf} name={targets[idx].get('name')!r} via=sole"
            )
        else:
            try:
                target_key, t_conf = client.choice(
                    state + f"\nchosen_operation: {op}",
                    "click_target" if op == "CLICK" else "target",
                    f"Pick the target index for operation {op}. Prefer data-guide-target matching contract.",
                    criteria,
                    speculative=True,
                )
            except SystemOneError as e:
                trace.append(f"{step}: target_error {e}")
                return NavResult(status="fail", reason=str(e), trace=trace)

            idx = _parse_index(target_key, len(targets))
            if idx is None:
                trace.append(f"{step}: bad_target {target_key!r}")
                last = "bad_target"
                continue
            trace.append(f"{step}: target={idx} conf={t_conf} name={targets[idx].get('name')!r}")

        t = targets[idx]
        guide = str(t.get("guide") or "")

        try:
            if op == "CLICK":
                await _click_target(page, t)
                if guide:
                    clicked_guides.add(guide)
                last = f"click:{guide or t.get('name')}"
                if (
                    guide in return_after
                    and _next_unused_guide(guide_hints, clicked_guides)
                ):
                    await _close_host_overlay(page, trace, step, surface=op_surface)
            elif op == "TYPE_TEXT":
                text = _extract_type_value(goal, explore_hints)
                await _type_target(page, t, text)
                last = f"type:{text[:40]}"
            elif op == "SELECT":
                await _click_target(page, t)
                last = "select"
            else:
                last = op
        except Exception as e:  # noqa: BLE001 — record and continue/fail
            trace.append(f"{step}: act_error {e}")
            last = f"error:{e}"

        await page.wait_for_timeout(350)

    return NavResult(status="fail", reason="max_actions", trace=trace)


async def _close_host_overlay(
    page: Page,
    trace: list[str],
    step: int,
    *,
    surface: dict[str, Any] | None = None,
) -> None:
    """Leave an overlay by the surface return control. Does not reload the page."""
    try:
        await page.keyboard.press("Escape")
    except Exception:
        pass
    await page.wait_for_timeout(150)
    again = await clear_known_gates(page, surface, rounds=1)
    if again:
        trace.append(f"{step}: gates:recleared {again}")
    home = home_selector(surface) if surface else None
    if home:
        try:
            if await page.locator(home).count():
                return
        except Exception:
            pass
    if surface:
        for node in nodes_with_role(surface, "return"):
            try:
                if await _click_node(page, node):
                    trace.append(f"{step}: back")
                    await page.wait_for_timeout(400)
                    break
            except Exception:
                continue
    again2 = await clear_known_gates(page, surface, rounds=1)
    if again2:
        trace.append(f"{step}: gates:after_back {again2}")


def _goal_requires_iframe(goal: str) -> bool:
    """True only when the goal positively requires entering an iframe (not '不要进入')."""
    if re.search(
        r"不要\s*进入.*iframe|勿\s*进入.*iframe|不要在\s*iframe|do\s+not\s+enter.*iframe",
        goal,
        re.I,
    ):
        return False
    if re.search(
        r"必须\s*进入.*iframe|进入\s*轻应用\s*iframe|iframe\s*内部|iframe\s*文档",
        goal,
        re.I,
    ):
        return True
    g = goal.lower()
    if "must enter" in g and "iframe" in g:
        return True
    return False


def _hint_guides(hints: list[str]) -> list[str]:
    out: list[str] = []
    for h in hints:
        m = re.search(r"data-guide-target\s*=\s*([^\s,]+)", h)
        if m:
            out.append(m.group(1).strip().strip("'\""))
        elif h.startswith("data-guide-target="):
            out.append(h.split("=", 1)[1].strip())
    return out


def _preferred_soft_index(
    targets: list[dict[str, Any]],
    soft_hints: list[str],
) -> int | None:
    if not soft_hints or not targets:
        return None
    lowered = [s.lower() for s in soft_hints if s]
    for t in targets:
        blob = f"{t.get('name') or ''} {t.get('guide') or ''}".lower()
        if any(s in blob for s in lowered):
            return int(t["index"])
    return None


def _next_unused_guide(hints: list[str], clicked: set[str]) -> str | None:
    for g in _hint_guides(hints):
        if g not in clicked:
            return g
    return None


def _preferred_target_index(
    targets: list[dict[str, Any]],
    hints: list[str],
    clicked: set[str],
) -> int | None:
    guides = _hint_guides(hints)
    if not guides:
        return None
    present = {str(t.get("guide") or ""): int(t["index"]) for t in targets if t.get("guide")}
    for g in guides:
        if g in clicked:
            continue
        if g in present:
            return present[g]
    return None


def _premature_done(
    hints: list[str],
    targets: list[dict[str, Any]],
    clicked: set[str],
) -> bool:
    guides = _hint_guides(hints)
    if not guides:
        return False
    # Unused guide still pending (may or may not be in the current snapshot).
    return any(g not in clicked for g in guides)


async def _click_node(page: Page, node: dict[str, Any]) -> bool:
    match = node.get("match") if isinstance(node.get("match"), dict) else {}
    selector = match.get("selector")
    if isinstance(selector, str) and selector.strip():
        loc = page.locator(selector)
        try:
            if await loc.count() and await loc.first.is_visible():
                await loc.first.click(force=True, timeout=8000)
                return True
        except Exception:
            pass
    role = str(match.get("role") or "button")
    for name in match_names(node):
        loc = page.get_by_role(role, name=name, exact=False)
        try:
            if await loc.count() and await loc.first.is_visible():
                await loc.first.click(force=True, timeout=8000)
                return True
        except Exception:
            continue
    return False


async def _click_guide(page: Page, guide: str, plan: list[dict[str, Any]]) -> bool:
    for item in plan:
        if item.get("guide") == guide:
            return await _click_node(page, item["node"])
    return False


def _parse_index(key: str, n: int) -> int | None:
    key = str(key).strip()
    if key.isdigit():
        i = int(key)
        return i if 0 <= i < n else None
    m = re.search(r"(\d+)", key)
    if not m:
        return None
    i = int(m.group(1))
    return i if 0 <= i < n else None


async def _click_target(page: Page, t: dict[str, Any]) -> None:
    guide = t.get("guide") or ""
    if guide:
        loc = page.locator(f'[data-guide-target="{guide}"]')
        if await loc.count():
            await loc.first.click(timeout=5000)
            return
    name = (t.get("name") or "").strip()
    if name:
        loc = page.get_by_role("button", name=re.compile(re.escape(name[:40]), re.I))
        if await loc.count():
            await loc.first.click(timeout=5000)
            return
        loc = page.get_by_text(name[:40], exact=False)
        if await loc.count():
            await loc.first.click(timeout=5000)
            return
    if t.get("kind") == "type":
        await page.locator("input, textarea").nth(min(int(t["index"]), 5)).click(timeout=5000)
    else:
        await page.locator("button, a, [role='button']").nth(min(int(t["index"]), 10)).click(
            timeout=5000
        )


async def _type_target(page: Page, t: dict[str, Any], text: str) -> None:
    guide = t.get("guide") or ""
    if guide:
        loc = page.locator(f'[data-guide-target="{guide}"]')
        if await loc.count():
            await loc.first.fill(text)
            return
    await page.locator("textarea, input:not([type=hidden])").first.fill(text)


def _extract_type_value(goal: str, hints: list[str]) -> str:
    for h in hints:
        if h.startswith("type:"):
            return h.split(":", 1)[1]
    m = re.search(r"[「\"]([^」\"]{1,40})[」\"]", goal)
    if m:
        return m.group(1)
    return "测试"


async def probe_success(page: Page, probe: dict[str, Any]) -> bool:
    ptype = probe.get("type")
    if ptype == "none":
        return False
    if ptype == "selector":
        sel = probe.get("selector") or ""
        return await page.locator(sel).count() > 0 and await page.locator(sel).first.is_visible()
    if ptype == "anySelector":
        for sel in probe.get("selectors") or []:
            loc = page.locator(sel)
            if await loc.count() and await loc.first.is_visible():
                return True
        return False
    if ptype == "urlOrText":
        url = page.url.lower()
        for part in probe.get("urlIncludes") or []:
            if str(part).lower() in url:
                return True
        body = await page.locator("body").inner_text()
        for part in probe.get("textIncludes") or []:
            if part and part in body:
                return True
        return False
    return False
