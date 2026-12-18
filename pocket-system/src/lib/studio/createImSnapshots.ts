import type {
  ChatChoiceChip,
  ChatChoiceSource,
  ChatMessage,
} from '../../types.ts'
import {
  createChoiceMessage,
  formatPrefsDeltaLine,
  formatPrefsSnapshotChips,
  lastVisibleTranscriptMessage,
} from './createImMessages.ts'

export function hasPrefsChoiceSnapshot(
  messages: readonly Pick<ChatMessage, 'kind' | 'choiceSource' | 'choiceSnapshot' | 'content'>[],
): boolean {
  return messages.some(
    (row) =>
      row.kind === 'choice' &&
      row.choiceSource === 'prefs' &&
      Boolean(row.choiceSnapshot?.length || row.content.trim()),
  )
}

export function isChoiceSourceMessage(
  message: Pick<ChatMessage, 'kind' | 'choiceSource'> | null | undefined,
  source: ChatChoiceSource,
): boolean {
  return message?.kind === 'choice' && message.choiceSource === source
}

export function isPrefsChoiceMessage(
  message: Pick<ChatMessage, 'kind' | 'choiceSource'> | null | undefined,
): boolean {
  return isChoiceSourceMessage(message, 'prefs')
}

export type ChoiceSnapshotWrite =
  | { action: 'skip' }
  | { action: 'upsert'; id: string; message: ChatMessage }
  | { action: 'append'; message: ChatMessage }

function choiceSnapshotsEqual(
  a: readonly ChatChoiceChip[] | undefined,
  b: readonly ChatChoiceChip[],
): boolean {
  const left = a ?? []
  if (left.length !== b.length) return false
  return left.every(
    (row, i) => row.id === b[i]?.id && row.label === b[i]?.label,
  )
}

export function planChoiceSnapshotWrite(
  messages: readonly ChatMessage[],
  input: {
    source: ChatChoiceSource
    snapshot: readonly ChatChoiceChip[]
    delta?: ChatChoiceChip
    locale?: 'zh-CN' | 'en'
  },
): ChoiceSnapshotWrite {
  const snapshot = input.snapshot.filter((row) => row.label.trim())
  if (!snapshot.length) return { action: 'skip' }
  const locale = input.locale ?? 'zh-CN'
  const content = formatPrefsSnapshotChips(snapshot, locale)
  const last = lastVisibleTranscriptMessage(messages)
  if (last && isChoiceSourceMessage(last, input.source)) {
    if (
      last.content === content &&
      last.choiceMode !== 'delta' &&
      choiceSnapshotsEqual(last.choiceSnapshot, snapshot)
    ) {
      return { action: 'skip' }
    }
    const next = createChoiceMessage({
      content,
      source: input.source,
      mode: 'snapshot',
      snapshot,
    })
    return {
      action: 'upsert',
      id: last.id,
      message: { ...next, id: last.id, createdAt: last.createdAt },
    }
  }
  const had = messages.some((row) => isChoiceSourceMessage(row, input.source))
  if (!had || !input.delta) {
    return {
      action: 'append',
      message: createChoiceMessage({
        content,
        source: input.source,
        mode: 'snapshot',
        snapshot,
      }),
    }
  }
  return {
    action: 'append',
    message: createChoiceMessage({
      content: formatPrefsDeltaLine(input.delta, locale),
      source: input.source,
      mode: 'delta',
      snapshot,
    }),
  }
}

export function applyChoiceSnapshotWrite(
  messages: readonly ChatMessage[],
  input: {
    source: ChatChoiceSource
    snapshot: readonly ChatChoiceChip[]
    delta?: ChatChoiceChip
    locale?: 'zh-CN' | 'en'
  },
): ChatMessage[] {
  const planned = planChoiceSnapshotWrite(messages, input)
  if (planned.action === 'skip') return messages as ChatMessage[]
  if (planned.action === 'upsert') {
    return messages.map((row) =>
      row.id === planned.id ? planned.message : row,
    )
  }
  return [...messages, planned.message]
}

export function planPrefsChoiceWrite(
  messages: readonly ChatMessage[],
  input: {
    snapshot: readonly ChatChoiceChip[]
    delta?: ChatChoiceChip
    locale?: 'zh-CN' | 'en'
  },
): ChoiceSnapshotWrite {
  return planChoiceSnapshotWrite(messages, { ...input, source: 'prefs' })
}

/** Apply the prefs write immediately so a second tap sees the first card. */
export function applyPrefsChoiceWrite(
  messages: readonly ChatMessage[],
  input: {
    snapshot: readonly ChatChoiceChip[]
    delta?: ChatChoiceChip
    locale?: 'zh-CN' | 'en'
  },
): ChatMessage[] {
  return applyChoiceSnapshotWrite(messages, { ...input, source: 'prefs' })
}

function lastChoiceSourceMessage(
  messages: readonly ChatMessage[],
  source: ChatChoiceSource,
): ChatMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (isChoiceSourceMessage(messages[i], source)) return messages[i]
  }
  return undefined
}

/** Purpose + capability + prefs as one transcript card. */
export function planScopeSnapshotWrite(
  messages: readonly ChatMessage[],
  input: {
    snapshot: readonly ChatChoiceChip[]
    locale?: 'zh-CN' | 'en'
  },
): ChoiceSnapshotWrite {
  const snapshot = input.snapshot.filter((row) => row.label.trim())
  if (!snapshot.length) return { action: 'skip' }
  const locale = input.locale ?? 'zh-CN'
  const content = formatPrefsSnapshotChips(snapshot, locale)
  const lastSame = lastChoiceSourceMessage(messages, 'scope')
  if (
    lastSame &&
    lastSame.choiceMode !== 'delta' &&
    lastSame.content === content &&
    choiceSnapshotsEqual(lastSame.choiceSnapshot, snapshot)
  ) {
    return { action: 'skip' }
  }
  const last = lastVisibleTranscriptMessage(messages)
  const next = createChoiceMessage({
    content,
    source: 'scope',
    mode: 'snapshot',
    snapshot,
  })
  if (last && isChoiceSourceMessage(last, 'scope')) {
    return {
      action: 'upsert',
      id: last.id,
      message: { ...next, id: last.id, createdAt: last.createdAt },
    }
  }
  return { action: 'append', message: next }
}

export function applyScopeSnapshotWrite(
  messages: readonly ChatMessage[],
  input: {
    snapshot: readonly ChatChoiceChip[]
    locale?: 'zh-CN' | 'en'
  },
): ChatMessage[] {
  const planned = planScopeSnapshotWrite(messages, input)
  if (planned.action === 'skip') return messages as ChatMessage[]
  if (planned.action === 'upsert') {
    return messages.map((row) =>
      row.id === planned.id ? planned.message : row,
    )
  }
  return [...messages, planned.message]
}
