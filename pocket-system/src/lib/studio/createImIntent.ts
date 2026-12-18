import type { ChatMessage, ChatMessageKind } from '../../types.ts'
import { parseSidecarJsonField } from '../llm/sidecarClassify.ts'
import type { CreateImResultKind } from './createImMessages.ts'
import {
  hasIdeaAdoptAfter,
  isIdeaCardPlaceholder,
} from './createImIdeaCards.ts'
import { isCreateImKind, parseCategoryAsk } from './createImScope.ts'
import { isImProcessMessage } from './imRows.ts'

/** Stable prefix — do not interpolate request-specific fields here. */
export const CREATE_IM_INTENT_SYSTEM = `你把用户这句话对应到当前选项。
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"id":"lucky"}
id 必须是选项里的一个 id，或 brief（用户在描述要做的应用）。
不要复述这些要求。`

export type CreateImIntentId =
  | 'pick_category'
  | 'pick_topic'
  | 'pick_capability'
  | 'pick_cap_group'
  | 'pick_pref'
  | 'pick_pref_dim'
  | 'pick_action'
  | 'other'
  | 'lucky'
  | 'use_idea'
  | 'use_direction'
  | 'fork_idea'
  | 'reselect_prefs'
  | 'reselect_scope'
  | 'start_making'
  | 'brief'

export type CreateImBarKind =
  | 'empty'
  | 'category'
  | 'topic'
  | 'prefs'
  | 'idea'
  | 'brief'

export type CreateImControlKind = 'command' | 'form'

export type CreateImBarAction = {
  id: string
  label: string
  kind?: CreateImControlKind
  ariaLabel?: string
}

export type CreateImBar = {
  kind: CreateImBarKind
  messageId: string | null
  actions: CreateImBarAction[]
}

export type ResolvedCreateImIntent = {
  intent: CreateImIntentId
  actionId: string
  label: string
  categoryId?: string
  topicId?: string
  capabilityId?: string
  comboId?: string
  prefId?: string
  prefValue?: string
}

const INTENT_ALIASES: ReadonlyArray<{ intent: CreateImIntentId; texts: string[] }> =
  [
    { intent: 'lucky', texts: ['丢弃', '出一个', '再出一个', '出多个', '再出一批', '出个点子', '再出个点子', '帮我想一个', '再想一个', '换个角度', '再大胆一点', '推出点子', '推出几个点子', '再推一批', '发散成点子', '找灵感', 'discard', 'one idea', 'suggest an idea', 'get an idea', 'another idea', 'another angle', 'something bolder', 'suggest ideas', 'find ideas', 'expand into ideas'] },
    { intent: 'start_making', texts: ['开始制作', '开始做', '按这个做', 'start making', 'use this'] },
    {
      intent: 'use_direction',
      texts: ['用这个方向', 'use this direction'],
    },
    {
      intent: 'use_idea',
      texts: [
        '就用这个',
        '用这个点子做应用',
        '用第一张',
        '用第一张做',
        '就用第一张',
        '用最新这个',
        '就用最新这个',
        '执行',
        'make this app',
        'use this idea',
        'use the first',
        'use the latest',
      ],
    },
    {
      intent: 'fork_idea',
      texts: [
        '去新对话里创建',
        '去新的对话里创建',
        '用这个点子另做一款',
        '另做一款',
        'create in a new chat',
        'make another from this',
      ],
    },
    { intent: 'other', texts: ['其他', 'other'] },
    { intent: 'reselect_prefs', texts: ['选偏好', '重新选择偏好', 'preferences'] },
    { intent: 'reselect_scope', texts: ['选题', 'scope'] },
  ]

export function barKindFromMessage(
  msg: Pick<ChatMessage, 'kind' | 'detail'> | null | undefined,
): CreateImBarKind {
  if (!msg) return 'empty'
  if (msg.kind === 'category') {
    return parseCategoryAsk(msg.detail).ask === 'topic' ? 'topic' : 'category'
  }
  if (msg.kind === 'prefs' || msg.kind === 'idea' || msg.kind === 'brief') {
    return msg.kind
  }
  return 'empty'
}

function isIdeaPlaceholderBar(
  row: Pick<ChatMessage, 'kind' | 'content'>,
): boolean {
  return row.kind === 'idea' && isIdeaCardPlaceholder(row.content)
}

export function isCreateImChoiceAsk(
  row: Pick<ChatMessage, 'role' | 'kind' | 'askPurpose'>,
): boolean {
  if (row.role !== 'assistant' || row.kind !== 'ask') return false
  return row.askPurpose === 'choice' || row.askPurpose == null
}

export function choiceAskYieldsToIdea(
  messages: readonly Pick<ChatMessage, 'role' | 'kind' | 'askPurpose'>[],
  fromIndex: number,
): boolean {
  for (let i = fromIndex - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (isImProcessMessage(row)) continue
    if (isCreateImChoiceAsk(row)) continue
    return row.role === 'assistant' && row.kind === 'idea'
  }
  return false
}

const CREATE_IM_LEAVE_BAR_INTENTS = new Set<CreateImIntentId>([
  'use_idea',
  'start_making',
])

export function isCreateImCommitLabel(text: string): boolean {
  const folded = normalizeIntentText(text)
  if (!folded) return false
  return INTENT_ALIASES.some(
    (row) =>
      CREATE_IM_LEAVE_BAR_INTENTS.has(row.intent) &&
      row.texts.some((alias) => normalizeIntentText(alias) === folded),
  )
}

/** User moved on from the current create-im choice bar. */
export function isCreateImLeaveBarUser(
  row: Pick<ChatMessage, 'role' | 'kind' | 'content' | 'choiceSource'>,
): boolean {
  if (row.role !== 'user') return false
  if (row.kind === 'choice' && row.choiceSource === 'idea') return true
  if (!row.kind || row.kind === 'chat') return true
  return isCreateImCommitLabel(row.content)
}

function hasLeaveBarAfter(
  messages: readonly Pick<
    ChatMessage,
    'id' | 'role' | 'kind' | 'content' | 'choiceSource'
  >[],
  afterId: string,
): boolean {
  const idx = messages.findIndex((row) => row.id === afterId)
  if (idx < 0) return false
  for (let i = idx + 1; i < messages.length; i += 1) {
    if (isCreateImLeaveBarUser(messages[i])) return true
  }
  return false
}

export function resolveCreateImBar(
  messages: readonly Pick<
    ChatMessage,
    'id' | 'role' | 'kind' | 'detail' | 'askPurpose' | 'content' | 'choiceSource'
  >[],
  selectedId: string | null,
): { kind: CreateImBarKind; messageId: string | null } {
  const selected = selectedId
    ? messages.find((row) => row.id === selectedId)
    : undefined
  if (
    selected &&
    selected.role === 'assistant' &&
    selected.kind === 'idea' &&
    !isIdeaPlaceholderBar(selected) &&
    !hasIdeaAdoptAfter(messages, selected.id)
  ) {
    return { kind: 'idea', messageId: selected.id }
  }
  if (
    selected &&
    selected.role === 'assistant' &&
    isCreateImKind(selected.kind) &&
    !isIdeaPlaceholderBar(selected) &&
    !hasLeaveBarAfter(messages, selected.id)
  ) {
    return { kind: barKindFromMessage(selected), messageId: selected.id }
  }
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i]
    if (isImProcessMessage(row)) continue
    if (isCreateImChoiceAsk(row) && choiceAskYieldsToIdea(messages, i)) {
      continue
    }
    if (
      row.role === 'assistant' &&
      isCreateImKind(row.kind) &&
      !isIdeaPlaceholderBar(row)
    ) {
      return { kind: barKindFromMessage(row), messageId: row.id }
    }
    if (isCreateImLeaveBarUser(row)) {
      return { kind: 'empty', messageId: null }
    }
    if (row.role === 'assistant' && !isCreateImKind(row.kind)) {
      return { kind: 'empty', messageId: null }
    }
  }
  return { kind: 'empty', messageId: null }
}

export function createImBarActions(
  kind: CreateImBarKind,
  opts: {
    categories?: CreateImBarAction[]
    topics?: CreateImBarAction[]
    prefs?: CreateImBarAction[]
    other: string
    lucky: string
    luckyAgain: string
    useIdea: string
    forkIdea: string
    reselectPrefs: string
    pickPrefs: string
    startMaking: string
    scopeTabs: string
    briefLoading?: boolean
  },
): CreateImBarAction[] {
  if (kind === 'category') {
    const topics = opts.topics ?? []
    return [
      ...(opts.categories ?? []).map((row) => barAction(row.id, row.label)),
      ...topics.map((row) => barAction(row.id, row.label)),
      topics.length
        ? barAction('topic:custom', opts.other)
        : barAction('other', opts.other),
      barAction('lucky', opts.lucky),
    ]
  }
  if (kind === 'topic') {
    return [
      ...(opts.topics ?? []).map((row) => barAction(row.id, row.label)),
      barAction('topic:custom', opts.other),
      barAction('lucky', opts.lucky),
    ]
  }
  if (kind === 'prefs') {
    return [
      ...(opts.prefs ?? []).map((row) => barAction(row.id, row.label)),
      barAction('other', opts.other),
      barAction('lucky', opts.lucky),
      barAction('reselect_prefs', opts.reselectPrefs),
    ]
  }
  if (kind === 'idea') {
    return [
      barAction('use_idea', opts.startMaking),
      barAction('fork_idea', opts.forkIdea),
      barAction('idea_scope', opts.scopeTabs),
      barAction('lucky', opts.luckyAgain),
    ]
  }
  if (kind === 'brief') {
    // Quiet brief: no start CTA until a session idea exists (foot commands).
    return [...(opts.prefs ?? []).map((row) => barAction(row.id, row.label))]
  }
  return [
    barAction('reselect_prefs', opts.pickPrefs),
    barAction('lucky', opts.lucky),
  ]
}

export function createImControlKind(actionId: string): CreateImControlKind {
  const id = actionId.trim()
  if (id.startsWith('example:')) return 'form'
  if (id === 'select_all_cats' || id === 'select_all_topics') return 'form'
  if (
    id === 'extra_notes' ||
    id === 'open_input' ||
    id === 'cancel_input' ||
    id === 'idea_scope' ||
    id === 'supplement_scope' ||
    id === 'close_inspire' ||
    id === 'open_kit' ||
    id === 'open_keeps' ||
    id === 'reshuffle_cloud'
  ) {
    return 'form'
  }
  if (id === 'iterate_confirm' || id === 'start_create') {
    return 'command'
  }
  // Batch browse is secondary; single lucky stays primary.
  if (id === 'push_ideas' || id === 'diverge_ideas') {
    return 'form'
  }
  const intent = intentFromActionId(id)
  if (intent === 'lucky' || intent === 'start_making' || intent === 'use_idea') {
    return 'command'
  }
  return 'form'
}

/** Category / topic / pref chips — not the reserved command dock. */
export function isCreateImChoiceChip(actionId: string): boolean {
  const id = actionId.trim()
  if (
    id.startsWith('cat:') ||
    id.startsWith('topic:') ||
    id.startsWith('cap:') ||
    id.startsWith('combo:') ||
    id.startsWith('capgroup:') ||
    id.startsWith('pref:') ||
    id.startsWith('prefdim:') ||
    id.startsWith('example:') ||
    id.startsWith('action:')
  ) {
    return true
  }
  return (
    id === 'other' ||
    id === 'select_all_cats' ||
    id === 'select_all_topics'
  )
}

function barAction(id: string, label: string): CreateImBarAction {
  return { id, label, kind: createImControlKind(id) }
}

export function intentFromActionId(actionId: string): CreateImIntentId {
  const id = actionId.trim()
  if (id === 'lucky' || id === 'lucky-again' || id === 'push_ideas' || id === 'diverge_ideas') {
    return 'lucky'
  }
  if (id === 'other' || id === 'cat:custom' || id === 'topic:custom') {
    return 'other'
  }
  if (id === 'use_idea') return 'use_idea'
  if (id === 'use_direction') return 'use_direction'
  if (id === 'fork_idea') return 'fork_idea'
  if (id === 'reselect_prefs') return 'reselect_prefs'
  if (id === 'idea_scope' || id === 'reselect_scope' || id === 'supplement_scope') {
    return 'reselect_scope'
  }
  if (id === 'start_making' || id === 'start_create') {
    return 'start_making'
  }
  if (id === 'brief') return 'brief'
  if (id.startsWith('cat:')) return 'pick_category'
  if (id.startsWith('topic:')) return 'pick_topic'
  if (id.startsWith('cap:') || id.startsWith('combo:')) return 'pick_capability'
  if (id.startsWith('capgroup:')) return 'pick_cap_group'
  if (id.startsWith('pref:')) return 'pick_pref'
  if (id.startsWith('prefdim:')) return 'pick_pref_dim'
  if (id.startsWith('action:')) return 'pick_action'
  return 'brief'
}

export function parseCreateImActionId(actionId: string): ResolvedCreateImIntent {
  const id = actionId.trim()
  const intent = intentFromActionId(id)
  const categoryId = id.startsWith('cat:') ? id.slice(4) : undefined
  const topicId = id.startsWith('topic:') ? id.slice(6) : undefined
  const capabilityId = id.startsWith('cap:') ? id.slice(4) : undefined
  const comboId = id.startsWith('combo:') ? id.slice(6) : undefined
  let prefId: string | undefined
  let prefValue: string | undefined
  if (id.startsWith('pref:')) {
    const rest = id.slice(5)
    const split = rest.indexOf(':')
    if (split > 0) {
      prefId = rest.slice(0, split)
      prefValue = rest.slice(split + 1)
    }
  }
  if (id === 'other') {
    return { intent, actionId: id, label: id, categoryId: 'custom' }
  }
  return {
    intent,
    actionId: id,
    label: id,
    categoryId: categoryId === 'custom' ? 'custom' : categoryId,
    topicId: topicId === 'custom' ? 'custom' : topicId,
    capabilityId,
    comboId,
    prefId,
    prefValue,
  }
}

function normalizeIntentText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase()
}

export function matchCreateImIntent(
  text: string,
  actions: readonly CreateImBarAction[],
): ResolvedCreateImIntent | null {
  const raw = text.trim()
  if (!raw) return null
  const folded = normalizeIntentText(raw)
  for (const action of actions) {
    if (action.id === raw || normalizeIntentText(action.label) === folded) {
      return { ...parseCreateImActionId(action.id), label: action.label }
    }
  }
  for (const row of INTENT_ALIASES) {
    if (row.texts.some((alias) => normalizeIntentText(alias) === folded)) {
      const action = actions.find((a) => intentFromActionId(a.id) === row.intent)
      if (action) {
        return { ...parseCreateImActionId(action.id), label: action.label }
      }
      return {
        ...parseCreateImActionId(row.intent),
        label: raw,
      }
    }
  }
  return null
}

export function parseIntentJson(raw: string): string | null {
  return parseSidecarJsonField(raw, 'id')
}

/** Button label / alias only. Unmatched typed text is a user message (brief). */
export function classifyCreateImIntent(opts: {
  text: string
  actions: readonly CreateImBarAction[]
}): ResolvedCreateImIntent {
  const local = matchCreateImIntent(opts.text, opts.actions)
  if (local) return local
  return { intent: 'brief', actionId: 'brief', label: opts.text.trim() }
}

export type ReplayNoToolsPhase =
  | 'intent'
  | 'idea'
  | 'brief'
  | 'brainstorm'
  | 'brainstorm_mix'
  | 'brainstorm_rewrite'

export function replayNoToolsPhase(
  messages:
    | ReadonlyArray<{ role?: string; content?: unknown }>
    | undefined,
): ReplayNoToolsPhase {
  const system = messages?.find((m) => m.role === 'system')
  const content = typeof system?.content === 'string' ? system.content : ''
  if (content.includes('对应到当前选项')) return 'intent'
  if (
    content.includes('想一条可立刻动手做的') ||
    content.includes('Invent one Sepzok light-app idea') ||
    content.includes('Invent one Sepzok standalone webpage idea')
  ) {
    return 'idea'
  }
  // Brainstorm stable prefixes (keyword board / mix ideas / crowded rewrite).
  if (
    content.includes('改写一批随造轻应用点子') ||
    content.includes('Rewrite a batch of Sepzok light-app ideas')
  ) {
    return 'brainstorm_rewrite'
  }
  if (
    content.includes('为随造轻应用搭配写点子') ||
    content.includes('Write ideas for Sepzok light-app mixes')
  ) {
    return 'brainstorm_mix'
  }
  if (
    content.includes('选题拆一批可组合的要素') ||
    content.includes('Break a Sepzok light-app brief into combinable parts') ||
    content.includes('方向词种子改由固定目录抽样') ||
    content.includes('Direction seeds come from the fixed app|game taxonomy')
  ) {
    return 'brainstorm'
  }
  return 'brief'
}

export function isCreateImBarKind(
  kind: ChatMessageKind | undefined,
): kind is CreateImResultKind {
  return isCreateImKind(kind)
}
