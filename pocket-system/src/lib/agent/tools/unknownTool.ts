/** Keep in sync with StudioUnknownTool.kt. */
import { getLocale } from '../../i18n/runtime.ts'
import type { Locale } from '../../i18n/types.ts'
import { isEnglishAgentLocale, type AgentLocale } from '../agentLocale.ts'

function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j]
      prev[j] = Math.min(
        prev[j] + 1,
        prev[j - 1] + 1,
        diag + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      diag = up
    }
  }
  return prev[b.length]
}

/**
 * Closest offered tool name: containment first (grep → grep_file), then small
 * edit distance (typos). Null when nothing is plausibly the same tool.
 */
export function closestToolName(
  name: string,
  candidates: Iterable<string>,
): string | null {
  const raw = String(name || '').trim().toLowerCase()
  if (!raw) return null
  let best: { name: string; tier: number; score: number } | null = null
  for (const candidate of candidates) {
    const c = candidate.toLowerCase()
    if (!c || c === raw) continue
    let tier: number
    let score: number
    if (raw.length >= 3 && (c.includes(raw) || raw.includes(c))) {
      tier = 0
      score = Math.abs(c.length - raw.length)
    } else {
      const d = editDistance(raw, c)
      if (d > Math.max(2, Math.floor(raw.length / 3))) continue
      tier = 1
      score = d
    }
    if (
      !best ||
      tier < best.tier ||
      (tier === best.tier && score < best.score) ||
      (tier === best.tier && score === best.score && candidate < best.name)
    ) {
      best = { name: candidate, tier, score }
    }
  }
  return best?.name ?? null
}

export function unknownToolMessage(
  name: string,
  candidates: Iterable<string>,
  locale: AgentLocale | Locale = getLocale(),
): string {
  const closest = closestToolName(name, candidates)
  if (isEnglishAgentLocale(locale)) {
    return closest
      ? `Unknown tool: ${name}. The closest tool is ${closest}; use it instead.`
      : `Unknown tool: ${name}`
  }
  return closest
    ? `未知工具：${name}。最接近的工具是 ${closest}，请改用它。`
    : `未知工具：${name}`
}
