import type {
  HarnessChatSession,
  HarnessRule,
  HarnessRuleAudience,
  HarnessSessionSource,
} from './types'

export interface HarnessRuleSearchHit {
  id: string
  title: string
  snippet: string
  score: number
}

const TOKEN_SPLIT = /[\s,，。；;：:]+/

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(TOKEN_SPLIT)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
}

function scoreRule(rule: HarnessRule, query: string): number {
  const q = query.trim().toLowerCase()
  if (!q) return 0
  const title = rule.title.toLowerCase()
  const body = rule.body.toLowerCase()
  let score = 0
  if (q.length >= 2) {
    if (title.includes(q)) score += 8
    if (body.includes(q)) score += 4
  }
  for (const token of tokenize(q)) {
    if (title.includes(token)) score += 4
    if (body.includes(token)) score += 2
  }
  // CJK substring grams (no whitespace tokenization)
  for (let i = 0; i + 2 <= q.length; i += 1) {
    const gram = q.slice(i, i + 2)
    if (title.includes(gram)) score += 2
    if (body.includes(gram)) score += 1
  }
  return score
}

function snippetFromBody(body: string, max = 120): string {
  const trimmed = body.trim().replace(/\s+/g, ' ')
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max - 1)}…`
}

/** Resolve missing audience from linked sessions; mixed / unknown → shared. */
export function normalizeRuleAudience(
  rule: HarnessRule,
  sessions?: Map<string, HarnessChatSession> | HarnessChatSession[],
): HarnessRuleAudience {
  if (
    rule.audience === 'studio' ||
    rule.audience === 'ai-chat' ||
    rule.audience === 'shared'
  ) {
    return rule.audience
  }
  const byId =
    sessions instanceof Map
      ? sessions
      : new Map((sessions ?? []).map((s) => [s.id, s]))
  const sources = new Set<HarnessSessionSource>()
  for (const sid of rule.sourceSessionIds) {
    const session = byId.get(sid)
    if (session?.source) sources.add(session.source)
  }
  if (sources.size === 1) {
    const only = [...sources][0]
    return only === 'studio' ? 'studio' : 'ai-chat'
  }
  return 'shared'
}

export function ruleMatchesAudience(
  rule: HarnessRule,
  audience: 'studio' | 'ai-chat',
  sessions?: Map<string, HarnessChatSession> | HarnessChatSession[],
): boolean {
  const resolved = normalizeRuleAudience(rule, sessions)
  return resolved === audience || resolved === 'shared'
}

/** Enabled rules visible to studio or ai-chat (includes shared). */
export function filterRulesForAudience(
  rules: HarnessRule[],
  audience: 'studio' | 'ai-chat',
  sessions?: Map<string, HarnessChatSession> | HarnessChatSession[],
): HarnessRule[] {
  return rules.filter(
    (r) => r.enabled && ruleMatchesAudience(r, audience, sessions),
  )
}

export function searchHarnessRules(options: {
  query: string
  audience: 'studio' | 'ai-chat'
  limit?: number
  rules: HarnessRule[]
  sessions?: Map<string, HarnessChatSession> | HarnessChatSession[]
}): HarnessRuleSearchHit[] {
  const limit = options.limit ?? 5
  const pool = filterRulesForAudience(
    options.rules,
    options.audience,
    options.sessions,
  )
  const scored = pool
    .map((rule) => ({
      rule,
      score: scoreRule(rule, options.query),
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || b.rule.updatedAt - a.rule.updatedAt)

  return scored.slice(0, limit).map(({ rule, score }) => ({
    id: rule.id,
    title: rule.title.trim() || rule.id,
    snippet: snippetFromBody(rule.body),
    score,
  }))
}

/** Build query from recent user turns and return Top-N relevant rules. */
export function selectRelevantHarnessRules(options: {
  messages: Array<{ role?: string; content?: string }>
  audience: 'studio' | 'ai-chat'
  limit?: number
  rules: HarnessRule[]
  sessions?: Map<string, HarnessChatSession> | HarnessChatSession[]
}): HarnessRule[] {
  const limit = options.limit ?? 3
  const userTexts = options.messages
    .filter((m) => m && m.role === 'user' && typeof m.content === 'string')
    .map((m) => String(m.content))
  const recent = userTexts.slice(-3).join('\n').trim()
  if (!recent) return []

  const hits = searchHarnessRules({
    query: recent,
    audience: options.audience,
    limit,
    rules: options.rules,
    sessions: options.sessions,
  })
  const byId = new Map(options.rules.map((r) => [r.id, r]))
  return hits
    .map((h) => byId.get(h.id))
    .filter((r): r is HarnessRule => Boolean(r))
}
