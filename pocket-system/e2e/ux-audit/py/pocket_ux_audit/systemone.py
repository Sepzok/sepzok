"""TypeSafe / Open-Jev / Kev compatible SystemOne client."""

from __future__ import annotations

from typing import Any

import httpx


class SystemOneError(RuntimeError):
    pass


class SystemOneClient:
    def __init__(self, base_url: str, api_key: str | None = None, timeout: float = 60.0):
        self.base_url = base_url.rstrip("/")
        self.api_key = (api_key or "").strip() or None
        self.timeout = timeout

    def decide(self, state: str | dict[str, Any], questions: dict[str, Any]) -> dict[str, Any]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        url = f"{self.base_url}/v1/systemone"
        payload = {"state": state, "questions": questions}
        # Some servers also accept model; leave optional via env in caller.
        try:
            with httpx.Client(timeout=self.timeout) as client:
                res = client.post(url, json=payload, headers=headers)
        except httpx.HTTPError as e:
            raise SystemOneError(f"SystemOne request failed: {e}") from e
        if res.status_code >= 400:
            raise SystemOneError(
                f"SystemOne HTTP {res.status_code}: {res.text[:500]}"
            )
        data = res.json()
        if not isinstance(data, dict):
            raise SystemOneError("SystemOne response is not an object")
        return data

    def choice(
        self,
        state: str,
        name: str,
        instructions: str,
        criteria: dict[str, str],
        *,
        speculative: bool = False,
    ) -> tuple[str, float | None]:
        q: dict[str, Any] = {
            "type": "choice",
            "instructions": instructions,
            "criteria": criteria,
        }
        if speculative:
            q["speculative"] = True
        data = self.decide(state, {name: q})
        answers = data.get("answers") or data.get("results") or data
        block = answers.get(name) if isinstance(answers, dict) else None
        if not isinstance(block, dict):
            # Flat: { name: { choice, confidence } } or { choice }
            if isinstance(data.get(name), dict):
                block = data[name]
            else:
                raise SystemOneError(f"SystemOne missing answer for {name}: keys={list(data)[:12]}")
        choice = block.get("choice") or block.get("selected") or block.get("value")
        if not isinstance(choice, str) or not choice:
            raise SystemOneError(f"SystemOne choice empty for {name}: {block!r}")
        conf = block.get("confidence")
        if conf is not None:
            try:
                conf = float(conf)
            except (TypeError, ValueError):
                conf = None
        return choice, conf
