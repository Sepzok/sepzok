import type { ApiSettings } from '../../types'
import { scrubText } from '../appAccess/scrub'
import { t } from '../i18n/runtime.ts'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import { chatCompletions } from '../chatClient'
import { hasApiKey, loadSettings } from '../settings'
import {
  buildGroomUserPrompt,
  HARNESS_GROOM_SYSTEM,
} from './prompts'
import { reportSessionStat } from '../cloud/index.ts'
import { buildHarnessRulesSnapshotPayload } from '../cloud/sessionStats.ts'
import { listHarnessRules, replaceHarnessRules } from './store'
import {
  parseRuleCategory,
  type GroomProposal,
  type HarnessRule,
} from './types'

const HAN_RE = /\p{Script=Han}/u
const WS_RE = /\s/u

export const GROOM_MAX_TOKENS_MIN = 2048
export const GROOM_MAX_TOKENS_MAX = 8192
export const GROOM_MAX_TOKENS_PER_RULE = 180

export interface GroomTokenBudget {
  inputTokens: number
  outputTokens: number
  system: string
  user: string
}

export interface ApplyGroomResult {
  rules: HarnessRule[]
  dropped: number
  merged: number
  applied: number
}

export interface GroomResult {
  analyzed: boolean
  kept: number
  merged: number
  dropped: number
  error?: string
}

export function estimateTextTokens(text: string): number {
  let han = 0
  let other = 0
  for (const ch of text) {
    if (WS_RE.test(ch)) continue
    if (HAN_RE.test(ch)) han += 1
    else other += 1
  }
  return han + (other === 0 ? 0 : Math.ceil(other / 4))
}

export function planGroomMaxTokens(ruleCount: number): number {
  const n = Number.isFinite(ruleCount) ? Math.max(0, Math.floor(ruleCount)) : 0
  return Math.min(
    GROOM_MAX_TOKENS_MAX,
    Math.max(GROOM_MAX_TOKENS_MIN, n * GROOM_MAX_TOKENS_PER_RULE),
  )
}

export function estimateGroomTokenBudget(rules: HarnessRule[]): GroomTokenBudget {
  const system = HARNESS_GROOM_SYSTEM
  const user = buildGroomUserPrompt(rules)
  return {
    inputTokens: estimateTextTokens(system) + estimateTextTokens(user),
    outputTokens: planGroomMaxTokens(rules.length),
    system,
    user,
  }
}

export function parseGroomProposals(raw: string): GroomProposal[] | null {
  const text = raw.trim()
  if (!text) return null
  let jsonText = text
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence?.[1]) jsonText = fence[1].trim()
  try {
    const data = JSON.parse(jsonText) as { proposals?: unknown }
    if (!Array.isArray(data.proposals)) return null
    const out: GroomProposal[] = []
    for (const item of data.proposals) {
      if (!item || typeof item !== 'object') continue
      const o = item as Record<string, unknown>
      const action = o.action
      if (action !== 'update' && action !== 'merge' && action !== 'drop') {
        continue
      }
      const id = typeof o.id === 'string' ? o.id.trim() : ''
      if (!id) continue
      out.push({
        action,
        id,
        title: typeof o.title === 'string' ? o.title : undefined,
        body: typeof o.body === 'string' ? o.body : undefined,
        category: parseRuleCategory(o.category),
        mergeRuleId:
          typeof o.mergeRuleId === 'string' ? o.mergeRuleId : undefined,
      })
    }
    return out
  } catch {
    return null
  }
}

/**
 * Apply groom proposals. Unmentioned ids are kept as-is.
 * merge: `id` is absorbed and deleted; `mergeRuleId` is the kept rule.
 */
export function applyGroomProposals(
  existing: HarnessRule[],
  proposals: GroomProposal[],
  now = Date.now(),
): ApplyGroomResult {
  const rules = existing.map((r) => ({
    ...r,
    sourceSessionIds: [...r.sourceSessionIds],
  }))
  const byId = new Map(rules.map((r) => [r.id, r]))
  let dropped = 0
  let merged = 0
  let applied = 0

  const remove = (id: string) => {
    const idx = rules.findIndex((r) => r.id === id)
    if (idx >= 0) rules.splice(idx, 1)
    byId.delete(id)
  }

  for (const p of proposals) {
    const id = p.id.trim()
    if (!id) continue
    const current = byId.get(id)
    if (!current) continue

    if (p.action === 'drop') {
      remove(id)
      dropped += 1
      applied += 1
      continue
    }

    if (p.action === 'update') {
      const title = (p.title || '').trim()
      const body = scrubText((p.body || '').trim())
      if (!title && !body && !p.category) continue
      if (title) current.title = title
      if (body) current.body = body
      if (p.category) current.category = p.category
      current.updatedAt = now
      applied += 1
      continue
    }

    const keepId = p.mergeRuleId?.trim()
    if (!keepId || keepId === id) continue
    const keep = byId.get(keepId)
    if (!keep) continue

    const title = (p.title || '').trim()
    const body = scrubText((p.body || '').trim())
    if (title) keep.title = title
    if (body) keep.body = body
    if (p.category) keep.category = p.category
    for (const sid of current.sourceSessionIds) {
      if (!keep.sourceSessionIds.includes(sid)) keep.sourceSessionIds.push(sid)
    }
    if (current.sourceAppId && !keep.sourceAppId) {
      keep.sourceAppId = current.sourceAppId
    }
    keep.updatedAt = now
    remove(id)
    merged += 1
    applied += 1
  }

  return { rules, dropped, merged, applied }
}

/** Keep rules written to the store after the groom snapshot (unmentioned new ids). */
export function mergeUnexpectedLiveRules(
  snapshot: HarnessRule[],
  next: HarnessRule[],
  live: HarnessRule[],
): HarnessRule[] {
  const snapshotIds = new Set(snapshot.map((r) => r.id))
  const nextIds = new Set(next.map((r) => r.id))
  const extras = live.filter(
    (r) => !snapshotIds.has(r.id) && !nextIds.has(r.id),
  )
  if (extras.length === 0) return next
  return [...next, ...extras]
}

export async function groomHarnessRules(options?: {
  settings?: ApiSettings
  rules?: HarnessRule[]
  distill?: (prompt: string, rules: HarnessRule[]) => Promise<string>
  now?: number
}): Promise<GroomResult> {
  const existing = options?.rules ?? (await listHarnessRules())
  const settings = options?.settings ?? loadSettings()
  const budget = estimateGroomTokenBudget(existing)

  let raw: string
  try {
    if (options?.distill) {
      raw = await options.distill(`${budget.system}\n${budget.user}`, existing)
    } else {
      if (!hasApiKey(settings)) {
        return {
          analyzed: false,
          kept: existing.length,
          merged: 0,
          dropped: 0,
          error: t('settings.harness.err.groomNoApi'),
        }
      }
      assertPointsAvailable({ surface: 'create' })
      const response = await chatCompletions({
        settings,
        messages: [
          { role: 'system', content: budget.system },
          { role: 'user', content: budget.user },
        ],
        maxTokens: budget.outputTokens,
        thinking: 'disabled',
        capability: 'text',
      })
      raw = response.message.content || ''
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      analyzed: false,
      kept: existing.length,
      merged: 0,
      dropped: 0,
      error: message,
    }
  }

  const proposals = parseGroomProposals(raw)
  if (!proposals) {
    return {
      analyzed: false,
      kept: existing.length,
      merged: 0,
      dropped: 0,
      error: t('settings.harness.err.groomInvalid'),
    }
  }
  if (proposals.length === 0) {
    return {
      analyzed: false,
      kept: existing.length,
      merged: 0,
      dropped: 0,
      error: t('settings.harness.err.groomEmpty'),
    }
  }

  const applied = applyGroomProposals(existing, proposals, options?.now)
  if (applied.applied === 0) {
    return {
      analyzed: false,
      kept: existing.length,
      merged: 0,
      dropped: 0,
      error: t('settings.harness.err.groomEmpty'),
    }
  }

  const live = await listHarnessRules()
  const nextRules = mergeUnexpectedLiveRules(existing, applied.rules, live)
  await replaceHarnessRules(nextRules)
  reportSessionStat(buildHarnessRulesSnapshotPayload(nextRules))
  return {
    analyzed: true,
    kept: nextRules.length,
    merged: applied.merged,
    dropped: applied.dropped,
  }
}
