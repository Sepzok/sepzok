/** 语音对话回复：带最近历史，失败抛错（不拿固定句子顶替）。 */
import type { ChatMessage } from '../../types.ts'
import { t } from '../i18n/runtime.ts'
import {
  chatOnDeviceLlm,
  readOnDeviceLlmRuntimeStatus,
} from '../llm/ondevice/infer.ts'
import { loadOnDeviceLlmPrefs, type OnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import { resolveOnDeviceChatModelId } from '../llm/ondevice/resolveChatModel.ts'
import {
  buildUserContentWithImages,
  messagesHaveImages,
  type MessageContent,
} from '../llm/messageContent.ts'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import {
  hostChatActionsFromUnknown,
  type HostChatActionRecord,
} from '../hostAssistant/history.ts'
import { chatNetworkSettings, chatUsesOfficialPoints, resolveHostVoiceChatRoute } from './route.ts'
import {
  toVoiceChatReplyError,
  VoiceChatReplyError,
} from './replyErrors.ts'
import {
  buildVoiceChatSystemPrompt,
  VOICE_CHAT_ONDEVICE_HISTORY_TURNS,
  type VoiceChatPromptTier,
} from './systemPrompt.ts'

export {
  type VoiceChatFailure,
  type VoiceChatFailureAction,
  type VoiceChatReplyReasonCode,
  toVoiceChatReplyError,
  VoiceChatReplyError,
} from './replyErrors.ts'

export const VOICE_CHAT_REPLY_MAX_TOKENS = 320
/** 官方宿主助手工具环最终回复上限（本机路线仍用 VOICE_CHAT_REPLY_MAX_TOKENS）。 */
export const VOICE_CHAT_OFFICIAL_ASSISTANT_MAX_TOKENS = 768
export const VOICE_CHAT_HISTORY_TURNS = 12
/** 单轮口语回复总预算；节点侧轮询另有上限，这里防在线请求挂起界面。 */
export const VOICE_CHAT_REPLY_TIMEOUT_MS = 60_000

export type VoiceChatTurn = {
  role: 'user' | 'assistant'
  content: MessageContent
  /** Tools that actually ran for this assistant bubble. Official history replays them. */
  hostActions?: HostChatActionRecord[]
}

export function voiceChatTurnsFromMessages(
  messages: readonly ChatMessage[],
  limit = VOICE_CHAT_HISTORY_TURNS,
): VoiceChatTurn[] {
  const turns: VoiceChatTurn[] = []
  for (const row of messages) {
    if (row.role !== 'user' && row.role !== 'assistant') continue
    if (row.kind === 'handoff') continue
    const text = typeof row.content === 'string' ? row.content.trim() : ''
    const urls =
      row.role === 'user' && row.attachments?.length
        ? row.attachments.map((a) => a.dataUrl).filter(Boolean)
        : []
    if (urls.length) {
      turns.push({
        role: row.role,
        content: buildUserContentWithImages(text, urls),
      })
      continue
    }
    if (!text) continue
    const hostActions =
      row.role === 'assistant' ? hostChatActionsFromUnknown(row.hostActions) : undefined
    turns.push({
      role: row.role,
      content: text,
      ...(hostActions ? { hostActions } : {}),
    })
  }
  return turns.slice(-limit)
}

export function buildVoiceChatMessages(
  turns: readonly VoiceChatTurn[],
  tier: VoiceChatPromptTier = 'official',
  carryOver = '',
): Array<{ role: 'system' | 'user' | 'assistant'; content: MessageContent }> {
  const kept =
    tier === 'ondevice' ? turns.slice(-VOICE_CHAT_ONDEVICE_HISTORY_TURNS) : turns
  return [
    { role: 'system', content: buildVoiceChatSystemPrompt(tier, carryOver) },
    ...kept.map((turn) => ({ role: turn.role, content: turn.content })),
  ]
}

/** 对话气泡展示：保留正文与代码块，只做换行与首尾空白整理。 */
export function normalizeVoiceChatDisplayReply(raw: string): string {
  return raw.replace(/\r\n/g, '\n').trim()
}

/** 口语播报（TTS）：去掉代码块与 Markdown 记号。 */
export function sanitizeVoiceChatReplyForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#>`]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 回复进行到哪一步：界面据此显示等待提示。 */
export type VoiceChatReplyPhase = 'thinking' | 'continuing'

export type VoiceChatReplyDeps = {
  /** 官方路线每次向模型发起请求时报告当前阶段。 */
  onPhase?: (phase: VoiceChatReplyPhase) => void
  ready?: boolean
  officialReady?: boolean
  pinLocal?: boolean
  prefs?: OnDeviceLlmPrefs
  loadedModelId?: string
  signal?: AbortSignal
  timeoutMs?: number
  /** 上一段对话的要点，附在系统提示末尾（见 thread.ts `carryOverPromptText`）。 */
  carryOver?: string
  chat?: typeof chatOnDeviceLlm
  officialChat?: (input: {
    messages: ReturnType<typeof buildVoiceChatMessages>
    maxTokens: number
    signal: AbortSignal
  }) => Promise<string>
}

export async function generateVoiceChatReply(
  turns: readonly VoiceChatTurn[],
  deps: VoiceChatReplyDeps = {},
): Promise<{
  text: string
  source: 'ondevice' | 'official'
  ask?: { question: string; options: string[] }
  nextSteps?: string[]
  executedActions?: HostChatActionRecord[]
}> {
  const prefs = deps.prefs ?? loadOnDeviceLlmPrefs()
  const route = resolveHostVoiceChatRoute({
    ready: deps.ready,
    officialReady: deps.officialReady,
    prefs,
    pinLocal: deps.pinLocal,
  })
  if (route === 'none') {
    throw new VoiceChatReplyError(
      'route_unavailable',
      t('voiceChat.reply.unavailable'),
      'none',
    )
  }
  if (
    messagesHaveImages(turns.map((turn) => ({ content: turn.content }))) &&
    route === 'ondevice'
  ) {
    throw new VoiceChatReplyError(
      'image_needs_online',
      t('voiceChat.reply.imageNeedsOnline'),
      'none',
    )
  }
  const budget = new AbortController()
  const timeoutMs = deps.timeoutMs ?? VOICE_CHAT_REPLY_TIMEOUT_MS
  const budgetTimer = setTimeout(() => budget.abort(), timeoutMs)
  let unlinkExternalSignal = () => {}
  if (deps.signal) {
    if (deps.signal.aborted) budget.abort()
    else {
      const onAbort = () => budget.abort()
      deps.signal.addEventListener('abort', onAbort, { once: true })
      unlinkExternalSignal = () =>
        deps.signal?.removeEventListener('abort', onAbort)
    }
  }
  try {
    if (route === 'official') {
      let raw = ''
      let ask: { question: string; options: string[] } | undefined
      let nextSteps: string[] | undefined
      let executedActions: HostChatActionRecord[] | undefined
      if (deps.officialChat) {
        const messages = buildVoiceChatMessages(
          turns,
          'official',
          deps.carryOver ?? '',
        )
        raw = await deps.officialChat({
          messages,
          maxTokens: VOICE_CHAT_OFFICIAL_ASSISTANT_MAX_TOKENS,
          signal: budget.signal,
        })
      } else {
        const settings = chatNetworkSettings()
        assertPointsAvailable({ surface: 'chat', official: chatUsesOfficialPoints(settings) })
        const { runHostAssistant } = await import('../hostAssistant/run.ts')
        const result = await runHostAssistant({
          settings,
          turns,
          carryOver: deps.carryOver ?? '',
          signal: budget.signal,
          onEvent: (event) => {
            if (event.type === 'status') deps.onPhase?.(event.phase)
          },
        })
        raw = result.assistantText
        ask = result.ask
        nextSteps = result.nextSteps
        executedActions = result.executedActions
      }
      const text = normalizeVoiceChatDisplayReply(raw)
      if (!text) {
        throw new VoiceChatReplyError(
          'reply_empty',
          t('voiceChat.reply.empty'),
          'retry',
        )
      }
      return {
        text,
        source: 'official',
        ...(ask ? { ask } : {}),
        ...(!ask && nextSteps?.length ? { nextSteps } : {}),
        ...(executedActions?.length ? { executedActions } : {}),
      }
    }
    const messages = buildVoiceChatMessages(
      turns,
      'ondevice',
      deps.carryOver ?? '',
    )
    const loadedModelId =
      deps.loadedModelId !== undefined
        ? deps.loadedModelId
        : (readOnDeviceLlmRuntimeStatus()?.loadedModelId ?? '')
    const modelId = resolveOnDeviceChatModelId({
      activeModelId: prefs.activeModelId,
      installedModelIds: prefs.installedModelIds,
      loadedModelId,
    })
    if (!modelId) {
      throw new VoiceChatReplyError(
        'route_unavailable',
        t('voiceChat.reply.unavailable'),
        'none',
      )
    }
    const chat = deps.chat ?? chatOnDeviceLlm
    const out = await chat({
      modelId,
      maxTokens: VOICE_CHAT_REPLY_MAX_TOKENS,
      messages: messages.map((m) => ({
        role: m.role,
        content: typeof m.content === 'string' ? m.content : '',
      })),
    })
    const text = normalizeVoiceChatDisplayReply(out.text)
    if (!text) {
      throw new VoiceChatReplyError(
        'reply_empty',
        t('voiceChat.reply.empty'),
        'retry',
      )
    }
    return { text, source: 'ondevice' }
  } catch (err) {
    if (err instanceof VoiceChatReplyError) throw err
    throw toVoiceChatReplyError(err)
  } finally {
    clearTimeout(budgetTimer)
    unlinkExternalSignal()
  }
}
