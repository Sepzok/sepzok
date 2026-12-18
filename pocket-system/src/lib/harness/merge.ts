import { scrubText } from '../appAccess/scrub'
import { newId } from '../id'
import {
  parseRuleCategory,
  type HarnessRule,
  type HarnessRuleAudience,
  type HarnessRuleProposal,
} from './types'

function normKey(title: string, body: string): string {
  return `${title.trim().toLowerCase()}\n${body.trim().toLowerCase()}`
}

function similarTitle(a: string, b: string): boolean {
  const x = a.trim().toLowerCase()
  const y = b.trim().toLowerCase()
  if (!x || !y) return false
  return x === y || x.includes(y) || y.includes(x)
}

export interface ApplyRuleProposalsOptions {
  sourceAppId?: string
  /** Default audience for new rules (from session.source). */
  audience?: HarnessRuleAudience
  now?: number
}

/**
 * Apply LLM proposals onto existing rules. Pure; returns next rule list.
 * Unknown merge ids / empty bodies are skipped.
 * Bodies are scrubbed so secrets from a session are not stored in global rules.
 */
export function applyRuleProposals(
  existing: HarnessRule[],
  proposals: HarnessRuleProposal[],
  sourceSessionId: string,
  options?: ApplyRuleProposalsOptions | number,
): HarnessRule[] {
  const opts: ApplyRuleProposalsOptions =
    typeof options === 'number' ? { now: options } : options || {}
  const now = opts.now ?? Date.now()
  const sourceAppId = opts.sourceAppId
  const defaultAudience = opts.audience ?? 'shared'
  const rules = existing.map((r) => ({ ...r, sourceSessionIds: [...r.sourceSessionIds] }))
  const byId = new Map(rules.map((r) => [r.id, r]))
  const keys = new Set(rules.map((r) => normKey(r.title, r.body)))

  for (const p of proposals) {
    const title = (p.title || '').trim()
    const body = scrubText((p.body || '').trim())
    if (p.action === 'skip') continue
    if (!title || !body) continue

    if (p.action === 'merge') {
      const id = p.mergeRuleId?.trim()
      if (!id) continue
      const target = byId.get(id)
      if (!target) continue
      const oldKey = normKey(target.title, target.body)
      keys.delete(oldKey)
      target.title = title
      target.body = body
      target.updatedAt = now
      if (p.category) target.category = p.category
      if (sourceAppId && !target.sourceAppId) {
        target.sourceAppId = sourceAppId
      }
      if (!target.sourceSessionIds.includes(sourceSessionId)) {
        target.sourceSessionIds.push(sourceSessionId)
      }
      keys.add(normKey(target.title, target.body))
      continue
    }

    // add — dedupe exact + similar title with same body prefix
    const key = normKey(title, body)
    if (keys.has(key)) continue
    const dup = rules.find(
      (r) => similarTitle(r.title, title) && r.body.trim() === body,
    )
    if (dup) {
      if (!dup.sourceSessionIds.includes(sourceSessionId)) {
        dup.sourceSessionIds.push(sourceSessionId)
        dup.updatedAt = now
      }
      if (sourceAppId && !dup.sourceAppId) {
        dup.sourceAppId = sourceAppId
      }
      continue
    }

    const rule: HarnessRule = {
      id: newId('hrule'),
      title,
      body,
      enabled: true,
      audience: defaultAudience,
      category: p.category,
      sourceSessionIds: [sourceSessionId],
      sourceAppId,
      createdAt: now,
      updatedAt: now,
    }
    rules.push(rule)
    byId.set(rule.id, rule)
    keys.add(key)
  }

  return rules
}

/** Parse model JSON into proposals; invalid → empty. */
export function parseEvolveProposals(raw: string): HarnessRuleProposal[] {
  const text = raw.trim()
  if (!text) return []
  let jsonText = text
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence?.[1]) jsonText = fence[1].trim()
  try {
    const data = JSON.parse(jsonText) as {
      proposals?: unknown
    }
    if (!Array.isArray(data.proposals)) return []
    const out: HarnessRuleProposal[] = []
    for (const item of data.proposals) {
      if (!item || typeof item !== 'object') continue
      const o = item as Record<string, unknown>
      const action = o.action
      if (action !== 'add' && action !== 'skip' && action !== 'merge') continue
      out.push({
        action,
        title: typeof o.title === 'string' ? o.title : '',
        body: typeof o.body === 'string' ? o.body : '',
        mergeRuleId:
          typeof o.mergeRuleId === 'string' ? o.mergeRuleId : undefined,
        category: parseRuleCategory(o.category),
      })
    }
    return out
  } catch {
    return []
  }
}
