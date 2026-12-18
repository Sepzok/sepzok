"""Load guided-docs/op-surface.json. No product button copy lives here."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

_GUIDE_IN_SELECTOR = re.compile(
    r"""data-(?:guide-target|op)\s*=\s*['"]([^'"]+)['"]"""
)


def load_op_surface(path: str | Path) -> dict[str, Any]:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("op-surface: root must be object")
    nodes = raw.get("nodes")
    if not isinstance(nodes, list) or not nodes:
        raise ValueError("op-surface: nodes[] required")
    return raw


def nodes_by_id(surface: dict[str, Any]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for node in surface.get("nodes") or []:
        if isinstance(node, dict) and node.get("id"):
            out[str(node["id"])] = node
    return out


def contract_step_ids(surface: dict[str, Any], contract_id: str) -> list[str]:
    for contract in surface.get("contracts") or []:
        if isinstance(contract, dict) and contract.get("id") == contract_id:
            steps = contract.get("steps") or []
            if not isinstance(steps, list) or not steps:
                raise ValueError(f"op-surface: contract {contract_id} has no steps")
            return [str(s) for s in steps]
    raise ValueError(f"op-surface: unknown contract {contract_id}")


def guide_key(node: dict[str, Any]) -> str | None:
    match = node.get("match") if isinstance(node.get("match"), dict) else {}
    selector = str(match.get("selector") or "")
    found = _GUIDE_IN_SELECTOR.search(selector)
    if found:
        return found.group(1)
    return None


def _roles(node: dict[str, Any]) -> set[str]:
    roles = node.get("roles") or []
    if not isinstance(roles, list):
        return set()
    return {str(r) for r in roles}


def nodes_with_role(surface: dict[str, Any], *roles: str) -> list[dict[str, Any]]:
    want = set(roles)
    return [n for n in (surface.get("nodes") or []) if isinstance(n, dict) and _roles(n) & want]


def contract_plan(surface: dict[str, Any], contract_id: str) -> list[dict[str, Any]]:
    """Ordered click steps. Return-only nodes are not guides."""
    by_id = nodes_by_id(surface)
    plan: list[dict[str, Any]] = []
    for step_id in contract_step_ids(surface, contract_id):
        node = by_id.get(step_id)
        if node is None:
            raise ValueError(f"op-surface: contract step {step_id} is not a node")
        roles = _roles(node)
        if "return" in roles and "dock" not in roles and "primary" not in roles:
            continue
        key = guide_key(node) or step_id
        plan.append(
            {
                "id": step_id,
                "guide": key,
                "return_after": bool(node.get("returnAfter")),
                "node": node,
            }
        )
    return plan


def home_selector(surface: dict[str, Any]) -> str | None:
    """Selector for the dock primary control, used to see whether chrome is back."""
    for node in surface.get("nodes") or []:
        if not isinstance(node, dict):
            continue
        roles = _roles(node)
        if "dock" in roles and "primary" in roles:
            match = node.get("match") if isinstance(node.get("match"), dict) else {}
            selector = match.get("selector")
            if isinstance(selector, str) and selector.strip():
                return selector.strip()
    return None


def match_names(node: dict[str, Any]) -> list[str]:
    match = node.get("match") if isinstance(node.get("match"), dict) else {}
    name = match.get("name")
    if isinstance(name, str) and name.strip():
        return [name.strip()]
    if isinstance(name, list):
        return [str(n).strip() for n in name if str(n).strip()]
    return []
