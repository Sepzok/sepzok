"""Pure-logic tests for ux-audit navigator helpers (no browser)."""

from __future__ import annotations

import unittest

from pocket_ux_audit.navigator import (
    _goal_requires_iframe,
    _hint_guides,
    _preferred_target_index,
    _premature_done,
)


class GoalIframeTests(unittest.TestCase):
    def test_negative_do_not_enter_is_not_required(self):
        self.assertFalse(
            _goal_requires_iframe("在底栏打开设置。不要进入轻应用 iframe 内部。")
        )
        self.assertFalse(
            _goal_requires_iframe("不要在 iframe 轻应用画布里继续点按。")
        )

    def test_positive_must_enter(self):
        self.assertTrue(
            _goal_requires_iframe("必须进入轻应用 iframe 内部，点击 iframe 文档里的按钮。")
        )


class HintGuideTests(unittest.TestCase):
    def test_parse_hints(self):
        self.assertEqual(
            _hint_guides(
                [
                    "data-guide-target=library-tab",
                    "data-guide-target=discover-tab",
                    "货架",
                ]
            ),
            ["library-tab", "discover-tab"],
        )

    def test_preferred_skips_clicked(self):
        targets = [
            {"index": 0, "guide": "library-tab", "name": "管理"},
            {"index": 1, "guide": "discover-tab", "name": "发现"},
        ]
        hints = ["data-guide-target=library-tab", "data-guide-target=discover-tab"]
        self.assertEqual(_preferred_target_index(targets, hints, set()), 0)
        self.assertEqual(_preferred_target_index(targets, hints, {"library-tab"}), 1)
        self.assertIsNone(
            _preferred_target_index(targets, hints, {"library-tab", "discover-tab"})
        )

    def test_next_unused(self):
        from pocket_ux_audit.navigator import _next_unused_guide

        hints = ["data-guide-target=library-tab", "data-guide-target=discover-tab"]
        self.assertEqual(_next_unused_guide(hints, set()), "library-tab")
        self.assertEqual(_next_unused_guide(hints, {"library-tab"}), "discover-tab")
        self.assertIsNone(_next_unused_guide(hints, {"library-tab", "discover-tab"}))

    def test_premature_done_pending_even_if_not_in_snapshot(self):
        targets: list = []
        hints = ["data-guide-target=settings-tab"]
        self.assertTrue(_premature_done(hints, targets, set()))
        self.assertFalse(_premature_done(hints, targets, {"settings-tab"}))

    def test_contract_plan_from_surface_not_hints(self):
        from pocket_ux_audit.op_surface import contract_plan, home_selector, nodes_with_role

        surface = {
            "nodes": [
                {
                    "id": "dock.discover",
                    "match": {"selector": "[data-guide-target='discover-tab']"},
                    "roles": ["nav", "dock"],
                    "returnAfter": True,
                },
                {
                    "id": "dock.project",
                    "match": {"selector": "[data-guide-target='dock-project']"},
                    "roles": ["dock", "primary"],
                },
                {
                    "id": "chrome.back",
                    "match": {"role": "button", "name": ["返回"]},
                    "roles": ["return"],
                },
                {
                    "id": "gate.offline",
                    "match": {"role": "button", "name": ["暂不使用"]},
                    "roles": ["gate"],
                },
            ],
            "contracts": [
                {"id": "host-dock-tabs", "steps": ["dock.discover", "dock.project"]}
            ],
        }
        plan = contract_plan(surface, "host-dock-tabs")
        self.assertEqual([p["guide"] for p in plan], ["discover-tab", "dock-project"])
        self.assertTrue(plan[0]["return_after"])
        self.assertFalse(plan[1]["return_after"])
        self.assertEqual(home_selector(surface), "[data-guide-target='dock-project']")
        self.assertEqual(nodes_with_role(surface, "gate")[0]["id"], "gate.offline")
        self.assertEqual(nodes_with_role(surface, "return")[0]["id"], "chrome.back")

    def test_live_surface_is_the_only_dock_sequence(self):
        from pathlib import Path

        from pocket_ux_audit.op_surface import contract_plan, load_op_surface

        surface_path = (
            Path(__file__).resolve().parents[3] / "guided-docs" / "op-surface.json"
        )
        surface = load_op_surface(surface_path)
        guides = [step["guide"] for step in contract_plan(surface, "host-dock-tabs")]
        self.assertEqual(
            guides,
            ["discover-tab", "settings-tab", "library-tab", "dock-project"],
        )
        nav_src = (
            Path(__file__).resolve().parents[1] / "pocket_ux_audit" / "navigator.py"
        ).read_text(encoding="utf-8")
        for banned in ("暂不使用", "同意并继续", "确定访问", "goto_bust", "quick-create"):
            self.assertNotIn(banned, nav_src)

    def test_soft_nodes_on_live_surface(self):
        from pathlib import Path

        from pocket_ux_audit.op_surface import load_op_surface, nodes_with_role

        surface_path = (
            Path(__file__).resolve().parents[3] / "guided-docs" / "op-surface.json"
        )
        surface = load_op_surface(surface_path)
        soft_ids = [n["id"] for n in nodes_with_role(surface, "soft")]
        self.assertIn("soft.library-shelf", soft_ids)
        self.assertIn("soft.settings-row", soft_ids)

    def test_soft_index(self):
        from pocket_ux_audit.navigator import _preferred_soft_index

        targets = [
            {"index": 0, "guide": "", "name": "随机卡片"},
            {"index": 1, "guide": "", "name": "官方货架"},
        ]
        self.assertEqual(_preferred_soft_index(targets, ["货架"]), 1)
        self.assertIsNone(_preferred_soft_index(targets, ["语音"]))


if __name__ == "__main__":
    unittest.main()
