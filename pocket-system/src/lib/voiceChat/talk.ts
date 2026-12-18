/**
 * 语音对话一轮：写入用户话 → 生成回复 → 写入回复。
 * 同一时刻只跑一轮；回复期间新说的话只留最后一句，当前轮结束后接着答。
 */
import type { ChatMessage } from '../../types.ts'
import {
  publishDockHoldHeard,
} from '../launcher/dockHoldHeard.ts'
import type { PickedImage } from '../pickImageFiles.ts'
import {
  appendVoiceChatAssistant,
  appendVoiceChatUser,
  loadVoiceChatMessages,
  readVoiceChatCarryOver,
} from './store.ts'
import { carryOverPromptText } from './thread.ts'
import { hostActionsToRemember } from '../hostAssistant/history.ts'
import { t } from '../i18n/runtime.ts'
import { isPointsUnavailableError } from '../cloud/pointsSpendGuard.ts'
import {
  generateVoiceChatReply,
  toVoiceChatReplyError,
  voiceChatTurnsFromMessages,
  type VoiceChatFailure,
  type VoiceChatReplyDeps,
  type VoiceChatReplyPhase,
} from './reply.ts'
import { resolveHostVoiceChatRoute } from './route.ts'

let busy = false
let replyPhase: VoiceChatReplyPhase = 'thinking'
let pending: VoiceChatQueued | null = null
/** Bumped on workspace/account switch so in-flight replies do not append after abort. */
let sessionEpoch = 0
const busyListeners = new Set<() => void>()

export type VoiceChatQueued = {
  text: string
  attachments?: ChatMessage['attachments']
}

export type VoiceChatTalkInput = {
  text: string
  images?: PickedImage[]
}

export type { VoiceChatFailure } from './reply.ts'

export function isVoiceChatBusy(): boolean {
  return busy
}

export function subscribeVoiceChatBusy(onChange: () => void): () => void {
  busyListeners.add(onChange)
  return () => {
    busyListeners.delete(onChange)
  }
}

/** 等待回复时界面显示的阶段；每一轮回复开始时回到 thinking。 */
export function readVoiceChatReplyPhase(): VoiceChatReplyPhase {
  return replyPhase
}

function setReplyPhase(next: VoiceChatReplyPhase): void {
  if (replyPhase === next) return
  replyPhase = next
  for (const fn of busyListeners) fn()
}

function setBusy(next: boolean): void {
  if (busy === next) return
  busy = next
  for (const fn of busyListeners) fn()
}

/** 回复失败要让人看见：沿用按住说话的提示条，片刻后收回。 */
function showReplyFailure(failure: VoiceChatFailure): void {
  publishDockHoldHeard({
    userText: '',
    assistantText: failure.message,
    recognizing: false,
    active: true,
  })
  if (typeof window === 'undefined') return
  window.setTimeout(() => {
    publishDockHoldHeard({
      userText: '',
      assistantText: '',
      recognizing: false,
      active: false,
    })
  }, 2400)
}

function normalizeQueued(
  incoming: VoiceChatQueued | string,
): VoiceChatQueued | null {
  const turn: VoiceChatQueued =
    typeof incoming === 'string' ? { text: incoming } : incoming
  const spoken = turn.text.trim()
  const images = turn.attachments?.filter((a) => a?.dataUrl?.trim()) ?? []
  if (!spoken && !images.length) return null
  return {
    text: spoken,
    ...(images.length ? { attachments: images } : {}),
  }
}

export function enqueueVoiceChatTurn(
  incoming: VoiceChatQueued | string,
  isBusy: boolean,
  waiting: VoiceChatQueued | null,
): { play: VoiceChatQueued | null; pending: VoiceChatQueued | null } {
  const turn = normalizeQueued(incoming)
  if (!turn) return { play: null, pending: waiting }
  if (isBusy) return { play: null, pending: turn }
  return { play: turn, pending: null }
}

function attachmentsFromImages(
  images?: PickedImage[],
): ChatMessage['attachments'] | undefined {
  const rows =
    images
      ?.filter((img) => img?.dataUrl?.trim())
      .map((img) => ({
        id: img.id,
        mime: img.mime,
        dataUrl: img.dataUrl,
        ...(img.name ? { name: img.name } : {}),
      })) ?? []
  return rows.length ? rows : undefined
}

function queuedFromInput(
  textOrInput: string | VoiceChatTalkInput,
): VoiceChatQueued {
  if (typeof textOrInput === 'string') return { text: textOrInput }
  return {
    text: textOrInput.text,
    attachments: attachmentsFromImages(textOrInput.images),
  }
}

/** 「已开始创作」之类的交接行不是对话轮次，判断待回复时跳过它。 */
function lastUserTurnPendingReply(): boolean {
  const rows = loadVoiceChatMessages().filter((row) => row.kind !== 'handoff')
  const last = rows.at(-1)
  return Boolean(last && last.role === 'user')
}

async function completePendingReply(
  deps: VoiceChatTalkDeps,
  epoch: number,
): Promise<boolean> {
  if (!lastUserTurnPendingReply()) return false
  const turns = voiceChatTurnsFromMessages(loadVoiceChatMessages())
  const carryOver = carryOverPromptText(readVoiceChatCarryOver())
  setReplyPhase('thinking')
  const reply = await generateVoiceChatReply(turns, {
    ...deps,
    carryOver,
    onPhase: (phase) => {
      if (epoch === sessionEpoch) setReplyPhase(phase)
    },
  })
  if (epoch !== sessionEpoch) return false
  appendVoiceChatAssistant(
    reply.text,
    reply.nextSteps,
    hostActionsToRemember(reply.executedActions),
    reply.ask,
  )
  return true
}

function deliverFailure(err: unknown, deps: VoiceChatTalkDeps): void {
  const failure = toVoiceChatReplyError(err).toFailure()
  if (isPointsUnavailableError(err)) {
    failure.gateSnapshot = err.snapshot
  }
  ;(deps.onFailure ?? showReplyFailure)(failure)
}

export type VoiceChatTalkDeps = VoiceChatReplyDeps & {
  onFailure?: (failure: VoiceChatFailure) => void
}

export async function talkVoiceChat(
  textOrInput: string | VoiceChatTalkInput,
  deps: VoiceChatTalkDeps = {},
): Promise<void> {
  const step = enqueueVoiceChatTurn(queuedFromInput(textOrInput), busy, pending)
  pending = step.pending
  if (!step.play) return
  const route = resolveHostVoiceChatRoute({
    ready: deps.ready,
    officialReady: deps.officialReady,
    pinLocal: deps.pinLocal,
    prefs: deps.prefs,
  })
  if (route === 'none') {
    const failure = {
      message: t('voiceChat.reply.unavailable'),
      reason: 'route_unavailable' as const,
      action: 'none' as const,
    }
    ;(deps.onFailure ?? showReplyFailure)(failure)
    return
  }
  let spoken: VoiceChatQueued | null = step.play
  const epoch = sessionEpoch
  setBusy(true)
  try {
    while (spoken) {
      if (epoch !== sessionEpoch) return
      appendVoiceChatUser(spoken.text, spoken.attachments)
      try {
        await completePendingReply(deps, epoch)
      } catch (err) {
        if (epoch !== sessionEpoch) return
        deliverFailure(err, deps)
      }
      if (epoch !== sessionEpoch) return
      spoken = pending
      pending = null
    }
  } finally {
    if (epoch === sessionEpoch) setBusy(false)
  }
}

/** 失败重试：不重复写入用户行，只对最后一条用户话再要回复。 */
export async function retryVoiceChatReply(
  deps: VoiceChatTalkDeps = {},
): Promise<boolean> {
  if (busy) return false
  if (!lastUserTurnPendingReply()) return false
  const route = resolveHostVoiceChatRoute({
    ready: deps.ready,
    officialReady: deps.officialReady,
    pinLocal: deps.pinLocal,
    prefs: deps.prefs,
  })
  if (route === 'none') {
    const failure = {
      message: t('voiceChat.reply.unavailable'),
      reason: 'route_unavailable' as const,
      action: 'none' as const,
    }
    ;(deps.onFailure ?? showReplyFailure)(failure)
    return false
  }
  const epoch = sessionEpoch
  setBusy(true)
  try {
    const ok = await completePendingReply(deps, epoch)
    return ok
  } catch (err) {
    if (epoch !== sessionEpoch) return false
    deliverFailure(err, deps)
    return false
  } finally {
    if (epoch === sessionEpoch) setBusy(false)
  }
}

/** Stop in-flight / queued turns when the cloud workspace changes. */
export function abortVoiceChatTalkForSessionChange(): void {
  sessionEpoch += 1
  const wasBusy = busy
  busy = false
  replyPhase = 'thinking'
  pending = null
  if (wasBusy) {
    for (const fn of busyListeners) fn()
  }
}

export function setVoiceChatBusyForTests(next: boolean): void {
  setBusy(next)
}

export function resetVoiceChatTalkForTests(): void {
  abortVoiceChatTalkForSessionChange()
  busyListeners.clear()
}
