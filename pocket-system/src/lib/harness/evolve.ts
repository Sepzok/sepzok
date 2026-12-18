import type { ApiSettings } from '../../types'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import { chatCompletions } from '../chatClient'
import { hasApiKey, loadSettings } from '../settings'
import { applyRuleProposals, parseEvolveProposals } from './merge'
import { sliceUnanalyzed } from './messages'
import { buildEvolveUserPrompt, HARNESS_EVOLVE_SYSTEM } from './prompts'
import { filterRulesForAudience } from './search'
import {
  listHarnessRules,
  putHarnessRule,
  putHarnessSession,
  replaceHarnessRules,
} from './store'
import type { HarnessChatSession, HarnessRule, HarnessRuleAudience } from './types'

export interface EvolveResult {
  session: HarnessChatSession
  /** True when LLM was invoked */
  analyzed: boolean
  addedOrMerged: number
  error?: string
}

/**
 * Incrementally distill rules from session.messages.slice(analyzedThrough).
 * Advances watermark even when proposals are empty; on LLM failure keeps watermark.
 */
export async function evolveSessionDelta(
  session: HarnessChatSession,
  options?: {
    settings?: ApiSettings
    /** Injected for tests — skip network */
    distill?: (deltaText: string, rules: HarnessRule[]) => Promise<string>
  },
): Promise<EvolveResult> {
  const delta = sliceUnanalyzed(session.messages, session.analyzedThrough)
  if (delta.length === 0) {
    return { session, analyzed: false, addedOrMerged: 0 }
  }

  const allRules = await listHarnessRules()
  const audience: HarnessRuleAudience =
    session.source === 'studio' ? 'studio' : 'ai-chat'
  const existing = filterRulesForAudience(allRules, audience, [session])
  const settings = options?.settings ?? loadSettings()

  let raw: string
  try {
    if (options?.distill) {
      raw = await options.distill(
        delta.map((m) => m.content).join('\n'),
        existing,
      )
    } else {
      if (!hasApiKey(settings)) {
        // Persist session as-is; do not advance watermark so Settings can retry.
        await putHarnessSession(session)
        return {
          session,
          analyzed: false,
          addedOrMerged: 0,
          error: '未配置可用 AI，已归档会话但未蒸馏规则。可在设置→开发者选项→自动化规则中重试。',
        }
      }
      assertPointsAvailable({ surface: 'create' })
      const response = await chatCompletions({
        settings,
        messages: [
          { role: 'system', content: HARNESS_EVOLVE_SYSTEM },
          {
            role: 'user',
            content: buildEvolveUserPrompt({ delta, existingRules: existing }),
          },
        ],
        maxTokens: 2048,
        thinking: 'disabled',
        capability: 'text',
      })
      raw = response.message.content || ''
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      session,
      analyzed: false,
      addedOrMerged: 0,
      error: message,
    }
  }

  const proposals = parseEvolveProposals(raw)
  const beforeIds = new Set(allRules.map((r) => r.id))
  const beforeBodies = new Map(allRules.map((r) => [r.id, r.body]))
  const nextRules = applyRuleProposals(allRules, proposals, session.id, {
    sourceAppId: session.appId,
    audience,
  })

  let addedOrMerged = 0
  for (const r of nextRules) {
    if (!beforeIds.has(r.id)) {
      addedOrMerged += 1
      continue
    }
    if (beforeBodies.get(r.id) !== r.body) addedOrMerged += 1
  }

  if (nextRules.length !== allRules.length || addedOrMerged > 0) {
    // Prefer granular puts when only additions; replace when count shrinks (shouldn't)
    if (nextRules.length >= allRules.length) {
      for (const r of nextRules) {
        const prev = allRules.find((e) => e.id === r.id)
        if (
          !prev ||
          prev.body !== r.body ||
          prev.title !== r.title ||
          prev.updatedAt !== r.updatedAt ||
          prev.sourceSessionIds.join() !== r.sourceSessionIds.join()
        ) {
          await putHarnessRule(r)
        }
      }
    } else {
      await replaceHarnessRules(nextRules)
    }
  }

  const nextSession: HarnessChatSession = {
    ...session,
    analyzedThrough: session.messages.length,
    updatedAt: Date.now(),
  }
  await putHarnessSession(nextSession)

  return {
    session: nextSession,
    analyzed: true,
    addedOrMerged,
  }
}
