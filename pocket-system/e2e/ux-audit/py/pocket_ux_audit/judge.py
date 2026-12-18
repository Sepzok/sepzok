"""Usability judge over the live Playwright page (requires browser-use installed).

browser-use is a hard dependency of this package (import-checked in runner). Scoring uses
the same OpenAI-compatible endpoint browser-use agents use, with a fixed JSON schema so
results stay machine-readable. The judge does not spawn a second browser.
"""

from __future__ import annotations

import json
import re
from typing import Any

from openai import OpenAI
from playwright.async_api import Page

JUDGE_SCHEMA_HINT = """
Return ONLY a JSON object with this shape:
{
  "clarity": 1-5,
  "stepBurden": 1-5,
  "errorRecovery": 1-5,
  "rationale": "short Chinese reason",
  "findings": [
    {"severity": "P0|P1|P2|P3", "title": "...", "evidence": "...", "heuristic": "naming|dead_end|extra_steps|affordance|focus|other"}
  ]
}
Higher scores are better. Prefer concrete evidence from the page text.
"""


async def collect_evidence(page: Page) -> dict[str, Any]:
    title = await page.title()
    url = page.url
    text = await page.evaluate(
        """() => {
      const body = document.body ? document.body.innerText : '';
      return String(body || '').replace(/\\s+/g, ' ').trim().slice(0, 6000);
    }"""
    )
    controls = await page.evaluate(
        """() => {
      const names = [];
      document.querySelectorAll('button, a[href], [role="button"], [data-guide-target]').forEach((el) => {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return;
        const n = el.getAttribute('aria-label')
          || el.getAttribute('data-guide-target')
          || (el.innerText || '').trim().slice(0, 60);
        if (n) names.push(String(n).replace(/\\s+/g, ' ').slice(0, 80));
      });
      return names.slice(0, 40);
    }"""
    )
    return {"url": url, "title": title, "text": text, "controls": controls}


def _openai_client(base: str, key: str) -> OpenAI:
    root = base.rstrip("/")
    if not root.endswith("/v1"):
        root = root + "/v1"
    return OpenAI(base_url=root, api_key=key)


async def judge_with_llm(
    page: Page,
    *,
    goal: str,
    nav_status: str,
    nav_trace: list[str],
    llm_base: str,
    llm_key: str,
    llm_model: str,
) -> dict[str, Any]:
    evidence = await collect_evidence(page)
    client = _openai_client(llm_base, llm_key)
    prompt = (
        f"You are auditing product usability (易用性), not visual polish.\n"
        f"Goal: {goal}\n"
        f"Nav status: {nav_status}\n"
        f"Nav trace (tail): {json.dumps(nav_trace[-12:], ensure_ascii=False)}\n"
        f"URL: {evidence['url']}\n"
        f"Title: {evidence['title']}\n"
        f"Visible controls: {json.dumps(evidence['controls'], ensure_ascii=False)}\n"
        f"Page text excerpt: {evidence['text'][:4000]}\n"
        f"{JUDGE_SCHEMA_HINT}"
    )
    resp = client.chat.completions.create(
        model=llm_model,
        messages=[
            {"role": "system", "content": "You evaluate web UX. Output JSON only."},
            {"role": "user", "content": prompt},
        ],
        temperature=0.2,
    )
    content = (resp.choices[0].message.content or "").strip()
    return _parse_judge_json(content)


def _parse_judge_json(content: str) -> dict[str, Any]:
    raw = content.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{[\s\S]*\}", raw)
        if not m:
            return {
                "scores": {
                    "clarity": 1,
                    "stepBurden": 1,
                    "errorRecovery": 1,
                    "rationale": f"judge JSON parse failed: {raw[:200]}",
                },
                "findings": [
                    {
                        "severity": "P1",
                        "title": "Judge output not JSON",
                        "evidence": raw[:300],
                        "heuristic": "other",
                    }
                ],
            }
        data = json.loads(m.group(0))
    scores = {
        "clarity": int(data.get("clarity") or 1),
        "stepBurden": int(data.get("stepBurden") or data.get("step_burden") or 1),
        "errorRecovery": int(data.get("errorRecovery") or data.get("error_recovery") or 1),
        "rationale": str(data.get("rationale") or ""),
    }
    findings = []
    for f in data.get("findings") or []:
        if not isinstance(f, dict):
            continue
        findings.append(
            {
                "severity": str(f.get("severity") or "P2"),
                "title": str(f.get("title") or "finding"),
                "evidence": str(f.get("evidence") or ""),
                "heuristic": str(f.get("heuristic") or "other"),
            }
        )
    return {"scores": scores, "findings": findings}
