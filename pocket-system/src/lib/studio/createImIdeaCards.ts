import type { ChatMessage } from '../../types.ts'
import { createImResult } from './createImMessages.ts'

export function buildIdeaCardText(title: string, goal: string): string {
  const head = title.trim()
  const body = goal.trim()
  if (head && body) return `${head}\n${body}`
  return body || head
}

const USE_IDEA_HEADS = [
  '开始制作',
  '就用这个',
  '用这个点子做应用',
  'start making',
  'use this idea',
  'make this app',
]

const START_MAKING_HEADS = ['开始制作', 'start making']

export function formatUseIdeaTranscript(
  label: string,
  title: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const head = label.trim() || (locale === 'en' ? 'Start making' : '开始制作')
  const name = title.trim()
  if (!name) return head
  return locale === 'en' ? `${head}: ${name}` : `${head}：${name}`
}

/** User bubble for inspire adopt+make: label + title, then idea body (no second idea card). */
export function formatUseIdeaWithBodyTranscript(
  label: string,
  ideaContent: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const title = ideaTitleFromCard(ideaContent)
  const body = ideaGoalFromCard(ideaContent)
  const head = formatUseIdeaTranscript(label, title, locale)
  if (!body) return head
  return `${head}\n${body}`
}

export function formatUseIdeaAgentText(
  ideaContent: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const idea = ideaContent.trim()
  if (locale === 'en') {
    return `The user chose this idea (do not use a later idea in the chat):\n${idea}`
  }
  return `用户选定下面这个想法做应用（不要用对话里更晚的想法）：\n${idea}`
}

/** Transcript shows the label + title; the agent gets the chosen card. */
export function planUseIdeaSend(input: {
  ideaContent: string
  useIdeaLabel: string
  locale?: 'zh-CN' | 'en'
}): { transcript: string; agentText: string } {
  const idea = input.ideaContent.trim()
  const locale = input.locale ?? 'zh-CN'
  return {
    transcript: formatUseIdeaTranscript(
      input.useIdeaLabel,
      ideaTitleFromCard(idea),
      locale,
    ),
    agentText: formatUseIdeaAgentText(idea, locale),
  }
}

export function isUseIdeaTranscript(content: string): boolean {
  const folded = content.trim().toLowerCase()
  if (!folded) return false
  return USE_IDEA_HEADS.some((head) => {
    const prefix = head.toLowerCase()
    return (
      folded === prefix ||
      folded.startsWith(`${prefix}：`) ||
      folded.startsWith(`${prefix}:`)
    )
  })
}

export function isCreateImAdoptUser(
  row: Pick<ChatMessage, 'role' | 'kind' | 'content' | 'choiceSource'>,
): boolean {
  if (row.role !== 'user') return false
  if (isUseIdeaTranscript(row.content)) return true
  const folded = row.content.trim().toLowerCase()
  if (!folded) return false
  if (
    (row.kind === 'choice' && row.choiceSource === 'brief') ||
    row.kind === 'brief'
  ) {
    return START_MAKING_HEADS.some(
      (head) => folded === head || folded.startsWith(`${head} `),
    )
  }
  return false
}

/** Title after「就用这个：…」/「Use this idea: …」on the first line. */
export function titleFromUseIdeaTranscript(content: string): string {
  const line = content.trim().split('\n')[0]?.trim() ?? ''
  if (!line) return ''
  for (const head of USE_IDEA_HEADS) {
    const zh = `${head}：`
    if (line.startsWith(zh)) return line.slice(zh.length).trim()
    const enSpaced = `${head}: `
    if (line.toLowerCase().startsWith(enSpaced.toLowerCase())) {
      return line.slice(enSpaced.length).trim()
    }
    const en = `${head}:`
    if (line.toLowerCase().startsWith(en.toLowerCase())) {
      return line.slice(en.length).trim()
    }
  }
  return ''
}

export function hasIdeaAdoptAfter(
  messages: readonly Pick<
    ChatMessage,
    'id' | 'role' | 'kind' | 'content' | 'choiceSource'
  >[],
  afterId: string,
): boolean {
  const idx = messages.findIndex((row) => row.id === afterId)
  if (idx < 0) return false
  for (let i = idx + 1; i < messages.length; i += 1) {
    if (isCreateImAdoptUser(messages[i])) return true
  }
  // Inspire adoptSeed paints「就用这个：标题」before the idea card; still counts.
  const title = ideaTitleFromCard(messages[idx]?.content ?? '')
  for (let i = idx - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (isCompletedIdeaCard(row)) break
    if (!isCreateImAdoptUser(row)) continue
    if (!title) return true
    const adoptTitle = titleFromUseIdeaTranscript(row.content)
    if (adoptTitle && adoptTitle === title) return true
    // Different adopt belongs to an earlier idea.
    return false
  }
  return false
}

export function resolveUseIdeaMessage(
  messages: readonly Pick<
    ChatMessage,
    'id' | 'role' | 'kind' | 'content' | 'choiceSource'
  >[],
  selectedId: string | null,
): (typeof messages)[number] | undefined {
  const selected = selectedId
    ? messages.find((row) => row.id === selectedId)
    : undefined
  if (
    selected &&
    isCompletedIdeaCard(selected) &&
    !hasIdeaAdoptAfter(messages, selected.id)
  ) {
    return selected
  }
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (isCompletedIdeaCard(messages[i])) return messages[i]
  }
  return undefined
}

/** Completed idea cards still available to adopt (newest last). */
export function listAdoptableIdeaCards(
  messages: readonly Pick<
    ChatMessage,
    'id' | 'role' | 'kind' | 'content' | 'choiceSource'
  >[],
): (typeof messages)[number][] {
  const out: (typeof messages)[number][] = []
  for (const row of messages) {
    if (isCompletedIdeaCard(row) && !hasIdeaAdoptAfter(messages, row.id)) {
      out.push(row)
    }
  }
  return out
}

/**
 * Free-text parity with the use-idea chip: ordinal / title / selection / latest.
 */
export function resolveUseIdeaFromComposer(
  messages: readonly Pick<
    ChatMessage,
    'id' | 'role' | 'kind' | 'content' | 'choiceSource'
  >[],
  selectedId: string | null,
  composerText: string,
): (typeof messages)[number] | undefined {
  const ideas = listAdoptableIdeaCards(messages)
  if (!ideas.length) return undefined
  const folded = foldIdeaChatText(composerText)
  if (folded) {
    if (
      /第一张|第一个|最早|用第一|first idea|the first|use the first/.test(
        folded,
      )
    ) {
      return ideas[0]
    }
    if (
      /最新|最后一张|最后一张点子|就用最新|用最新|latest|newest|the latest/.test(
        folded,
      )
    ) {
      return ideas[ideas.length - 1]
    }
    for (const idea of ideas) {
      const title = foldIdeaChatText(ideaTitleFromCard(idea.content))
      if (title.length >= 2 && folded.includes(title)) return idea
    }
  }
  return resolveUseIdeaMessage(messages, selectedId)
}

/** Typed text that means adopt an idea (chip parity), not a new brief. */
export function looksLikeAdoptIdeaText(text: string): boolean {
  const folded = foldIdeaChatText(text)
  if (!folded) return false
  return /就用|用这个|用第一|用最新|make this|use this|use the first|use the latest/.test(
    folded,
  )
}

export function ideaTitleFromCard(content: string): string {
  return content.split('\n')[0]?.trim() ?? ''
}

function foldIdeaChatText(text: string): string {
  return String(text || '')
    .replace(/[*`#_]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function ideaGoalChunks(goal: string): string[] {
  return foldIdeaChatText(goal)
    .split(/[，。；、,.!！？:：—\-–/]+/)
    .map((row) => row.trim())
    .filter((row) => row.length >= 2)
}

function ideaLineOverlapsGoal(line: string, goal: string): boolean {
  const folded = foldIdeaChatText(line)
  const foldedGoal = foldIdeaChatText(goal)
  if (!folded || !foldedGoal) return false
  if (foldedGoal.includes(folded) || folded.includes(foldedGoal)) return true
  const chunks = ideaGoalChunks(goal)
  if (!chunks.length) return false
  const hits = chunks.filter((chunk) => folded.includes(chunk)).length
  return hits / chunks.length >= 0.45
}

/**
 * Finish chat after an idea card: drop title/goal restatement, keep wrap-up.
 * Empty → host should not post a second bubble.
 */
export function uniqueIdeaFollowUpChat(
  ideaContent: string,
  chat: string,
): string {
  const idea = ideaContent.trim()
  const raw = chat.trim()
  if (!raw) return ''
  if (!idea) return raw
  const title = ideaTitleFromCard(idea)
  const goal = ideaGoalFromCard(idea)
  const foldedTitle = foldIdeaChatText(title)
  if (!foldedTitle || !foldIdeaChatText(raw).includes(foldedTitle)) return raw
  const kept = raw
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false
      const folded = foldIdeaChatText(line)
      if (folded.includes(foldedTitle)) return false
      if (goal && ideaLineOverlapsGoal(line, goal)) return false
      return true
    })
  return kept
    .join('\n')
    .replace(
      /^(给你换了一条|给你换一条|换了一条|here(?:'|’)s another|i swapped in one)[:：]?\s*/i,
      '',
    )
    .trim()
}

/** Completed idea card in this user turn — not an older card above. */
export function ideaCardPostedAfterLastUser(
  messages: readonly Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
): (typeof messages)[number] | undefined {
  let lastUser = -1
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'user') {
      lastUser = i
      break
    }
  }
  for (let i = messages.length - 1; i > lastUser; i -= 1) {
    if (isCompletedIdeaCard(messages[i])) return messages[i]
  }
  return undefined
}

export function ideaGoalFromCard(content: string): string {
  return content.split('\n').slice(1).join('\n').trim()
}

/**
 * Refresh on the idea page. A chosen direction wins; when no direction is
 * selected, return null so the caller samples a fresh random primary direction
 * instead of locking onto the previous card's title.
 */
export function resolveIdeaRefreshPrimary(opts: {
  scopePrimary: string | null
  spotText: string
  notes?: string
}): { primary: string; notes: string } | null {
  const extra = (opts.notes ?? '').trim()
  const scoped = opts.scopePrimary?.trim() ?? ''
  if (scoped) return { primary: scoped, notes: extra }
  return null
}

export function isIdeaCardPlaceholder(content: string): boolean {
  const title = ideaTitleFromCard(content)
  if (!title) return true
  return /正在出点子|正在想|Finding an idea|Suggesting an idea|Getting an idea/i.test(
    title,
  )
}

/** Real idea card — not the in-flight「正在想…」placeholder. */
export function isCompletedIdeaCard(
  message: Pick<ChatMessage, 'role' | 'kind' | 'content'>,
): boolean {
  return (
    message.role === 'assistant' &&
    message.kind === 'idea' &&
    !isIdeaCardPlaceholder(message.content)
  )
}

export function hasCompletedIdeaCard(
  messages: readonly Pick<ChatMessage, 'role' | 'kind' | 'content'>[],
): boolean {
  return messages.some(isCompletedIdeaCard)
}

export function ideaPlaceholderTitle(locale: 'zh-CN' | 'en'): string {
  return locale === 'en' ? 'Getting an idea…' : '正在想…'
}

export function buildIdeaPlaceholderCard(locale: 'zh-CN' | 'en'): ChatMessage {
  return createImResult('idea', ideaPlaceholderTitle(locale))
}

export function paintIdeaPlaceholder(
  messages: readonly ChatMessage[],
  locale: 'zh-CN' | 'en',
): { messages: ChatMessage[]; card: ChatMessage } {
  const card = buildIdeaPlaceholderCard(locale)
  return { messages: [...messages, card], card }
}

export function dropIdeaPlaceholder(
  messages: readonly ChatMessage[],
  cardId: string,
): ChatMessage[] {
  const id = cardId.trim()
  if (!id) return [...messages]
  return messages.filter((row) => row.id !== id)
}

export function buildBriefCardText(recap: string, etaLine: string): string {
  const head = recap.trim()
  const eta = etaLine.trim()
  if (head && eta) return `${head}\n${eta}`
  return head || eta
}

export function briefFollowUpsDetail(ids: readonly string[]): string | undefined {
  const followUps = ids.map((id) => id.trim()).filter(Boolean)
  if (!followUps.length) return undefined
  return JSON.stringify({ followUps })
}

export function parseBriefFollowUps(detail?: string): string[] {
  const raw = detail?.trim()
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as { followUps?: unknown }
    if (!Array.isArray(parsed.followUps)) return []
    return parsed.followUps.filter(
      (id): id is string => typeof id === 'string' && Boolean(id.trim()),
    )
  } catch {
    return []
  }
}
