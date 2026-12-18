import type { HarnessRule } from './types'

export const HARNESS_RULES_MARKER = '本机 Harness 习得规则'

/** Build system-prompt block from enabled rules; empty string if none. */
export function buildHarnessRulesBlock(rules: HarnessRule[]): string {
  const enabled = rules.filter((r) => r.enabled && r.body.trim())
  if (!enabled.length) return ''
  const lines = enabled.map((r, i) => {
    const title = r.title.trim() || `规则 ${i + 1}`
    return `${i + 1}. ${title}\n${r.body.trim()}`
  })
  return `## ${HARNESS_RULES_MARKER}（按需注入；用户可在设置→开发者选项→自动化规则中管理）
以下规则来自历史对话蒸馏，与当前上下文相关。与平台硬约束冲突时以平台约束为准。

${lines.join('\n\n')}`
}

export function isHarnessSystemMessage(content: string): boolean {
  return content.includes(HARNESS_RULES_MARKER)
}

/**
 * Insert harness rules near the end of the message list (before last user turn).
 * Strips prior harness-marked system rows first. Never unshift — keeps LLM prefix stable.
 */
export function insertHarnessSystemMessageBeforeLastUser<
  T extends { role: string; content: unknown },
>(messages: T[], rulesBlock: string): T[] {
  const block = rulesBlock.trim()
  const withoutHarness = messages.filter(
    (m) =>
      !(
        m.role === 'system' &&
        typeof m.content === 'string' &&
        isHarnessSystemMessage(m.content)
      ),
  )
  if (!block) return withoutHarness

  const sys = { role: 'system', content: block } as T
  let lastUserIdx = -1
  for (let i = withoutHarness.length - 1; i >= 0; i -= 1) {
    if (withoutHarness[i]?.role === 'user') {
      lastUserIdx = i
      break
    }
  }
  if (lastUserIdx < 0) {
    return [...withoutHarness, sys]
  }
  return [
    ...withoutHarness.slice(0, lastUserIdx),
    sys,
    ...withoutHarness.slice(lastUserIdx),
  ]
}

export const VISION_UNAVAILABLE_MARKER = '当前对话模型不能识图'

export function visionUnavailableBlock(locale = 'zh-CN'): string {
  if (locale.toLowerCase().startsWith('en')) {
    return `## ${VISION_UNAVAILABLE_MARKER}
This dialogue model cannot read images. User photos are captioned or omitted; tool screenshots are omitted. Continue from the text only. Do not call check_preview / interact_preview / run_tests again just to look at pictures.`
  }
  return `## ${VISION_UNAVAILABLE_MARKER}
当前对话模型不能识图。用户附图已改成文字说明或省略；测试截图已省略。请只根据文字继续。不要为了看图反复调用 check_preview / interact_preview / run_tests。`
}

export function isVisionUnavailableMessage(content: string): boolean {
  return content.includes(`## ${VISION_UNAVAILABLE_MARKER}`)
}

/**
 * Near-last-user hint when the dialogue model cannot see. Strips a prior
 * copy first. Never unshift — keeps the fixed Agent system prefix stable.
 */
export function applyVisionUnavailableHint<
  T extends { role: string; content: unknown },
>(messages: T[], canReadImages: boolean, locale = 'zh-CN'): T[] {
  const without = messages.filter(
    (m) =>
      !(
        m.role === 'system' &&
        typeof m.content === 'string' &&
        isVisionUnavailableMessage(m.content)
      ),
  )
  if (canReadImages) return without
  const block = visionUnavailableBlock(locale)
  const sys = { role: 'system', content: block } as T
  let lastUserIdx = -1
  for (let i = without.length - 1; i >= 0; i -= 1) {
    if (without[i]?.role === 'user') {
      lastUserIdx = i
      break
    }
  }
  if (lastUserIdx < 0) return [...without, sys]
  return [
    ...without.slice(0, lastUserIdx),
    sys,
    ...without.slice(lastUserIdx),
  ]
}

/** @deprecated Prefer insertHarnessSystemMessageBeforeLastUser (unshift breaks prefix cache). */
export function prependHarnessSystemMessage<T extends { role: string; content: unknown }>(
  messages: T[],
  rulesBlock: string,
): T[] {
  const block = rulesBlock.trim()
  if (!block) return messages
  const sys = { role: 'system', content: block } as T
  return [sys, ...messages]
}
