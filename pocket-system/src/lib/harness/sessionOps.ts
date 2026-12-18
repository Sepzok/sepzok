import type { ChatMessage, PocketApp, TokenUsage } from '../../types'
import { newId } from '../id'
import { evolveSessionDelta, type EvolveResult } from './evolve'
import {
  sessionTitleFromMessages,
  toHarnessMessages,
} from './messages'
import { rememberSessionModelList } from '../llm/sessionInspector'
import {
  capInspectorMessages,
  mergeSessionDiagnostics,
  sessionDiagnosticsHasPayload,
  toInspectorMessages,
  type SessionDiagnostics,
} from '../llm/sessionDiagnostics'
import { getHarnessSession, listHarnessRules, putHarnessSession } from './store'
import type {
  HarnessChatSession,
  HarnessSessionSource,
  PocketAppHarnessSession,
} from './types'
import { reportSessionStat } from '../cloud/index.ts'
import { buildSessionStatPayload } from '../cloud/sessionStats.ts'

export function ensureStudioHarnessPointer(
  pointer: PocketAppHarnessSession | undefined,
): PocketAppHarnessSession {
  if (pointer?.id) {
    return {
      id: pointer.id,
      analyzedThrough: Math.max(0, pointer.analyzedThrough || 0),
    }
  }
  return { id: newId('hsess'), analyzedThrough: 0 }
}

export type StoredHarnessSessionInput = {
  id: string
  source: HarnessSessionSource
  appId: string
  appName?: string
  messages: ChatMessage[] | Array<{ role: string; content: string }>
  analyzedThrough: number
  status: 'completed' | 'archived'
  title?: string
  usage?: TokenUsage
  model?: string
  models?: string[]
  providerId?: string
  diagnostics?: SessionDiagnostics
  now?: number
}

/** Disk record for one Studio / ai-chat session. Does not write. */
export function buildStoredHarnessSession(
  options: StoredHarnessSessionInput,
  prev?: HarnessChatSession,
): HarnessChatSession {
  const now = options.now ?? Date.now()
  const harnessMessages = toHarnessMessages(
    options.messages as ChatMessage[],
  )
  const title =
    options.title?.trim() ||
    sessionTitleFromMessages(harnessMessages, '') ||
    options.appName?.trim() ||
    prev?.title?.trim() ||
    ''
  const model = options.model?.trim() || prev?.model
  const providerId = options.providerId?.trim() || prev?.providerId
  const models = rememberSessionModelList(prev?.models, options.models, model)
  const usage = options.usage ?? prev?.usage
  const inspectorMessages = capInspectorMessages(
    toInspectorMessages(
      (options.messages as ChatMessage[]).length
        ? (options.messages as ChatMessage[])
        : prev?.inspectorMessages || [],
    ),
  )
  const diagnostics = mergeSessionDiagnostics(
    prev?.diagnostics,
    options.diagnostics,
  )

  return {
    id: options.id,
    source: options.source,
    appId: options.appId,
    title,
    messages: harnessMessages,
    status: options.status,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
    analyzedThrough: Math.min(
      options.analyzedThrough,
      harnessMessages.length,
    ),
    completedAt:
      options.status === 'completed'
        ? (prev?.completedAt ?? now)
        : prev?.completedAt,
    archivedAt:
      options.status === 'archived' ? now : prev?.archivedAt,
    ...(usage ? { usage } : {}),
    ...(model ? { model } : {}),
    ...(models ? { models } : {}),
    ...(providerId ? { providerId } : {}),
    ...(diagnostics ? { diagnostics } : {}),
    ...(inspectorMessages.length ? { inspectorMessages } : {}),
    ...((options.messages as ChatMessage[]).length
      ? { transcript: options.messages as ChatMessage[] }
      : prev?.transcript
        ? { transcript: prev.transcript }
        : {}),
  }
}

async function upsertSession(
  options: StoredHarnessSessionInput,
): Promise<HarnessChatSession> {
  const prev = await getHarnessSession(options.id)
  const session = buildStoredHarnessSession(options, prev)
  await putHarnessSession(session)
  return session
}

export async function reportSessionAfterEvolve(
  session: HarnessChatSession,
  appName?: string,
): Promise<void> {
  let rules: Awaited<ReturnType<typeof listHarnessRules>> = []
  try {
    rules = await listHarnessRules()
  } catch {
    rules = []
  }
  reportSessionStat(
    buildSessionStatPayload({
      sessionId: session.id,
      appId: session.appId,
      appName,
      source: session.source,
      status: session.status,
      providerId: session.providerId,
      model: session.model,
      models: session.models,
      usage: session.usage,
      messages: session.messages,
      inspectorMessages: session.inspectorMessages,
      diagnostics: session.diagnostics,
      rules,
      startedAt: session.createdAt,
      endedAt: session.archivedAt || session.completedAt,
    }),
  )
}

/** Mark Studio session completed and evolve unanalyzed delta. */
export async function completeStudioSession(
  app: PocketApp,
): Promise<{ appPatch: Pick<PocketApp, 'harnessSession'>; evolve: EvolveResult }> {
  const chatRows = toHarnessMessages(app.messages)
  const hasDiagnostics = sessionDiagnosticsHasPayload(app.sessionDiagnostics)
  if (!chatRows.length && !hasDiagnostics) {
    return {
      appPatch: { harnessSession: app.harnessSession },
      evolve: {
        session: {
          id: app.harnessSession?.id || 'none',
          source: 'studio',
          appId: app.id,
          title: '空会话',
          messages: [],
          status: 'completed',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          analyzedThrough: 0,
        },
        analyzed: false,
        addedOrMerged: 0,
      },
    }
  }
  const pointer = ensureStudioHarnessPointer(app.harnessSession)
  const session = await upsertSession({
    id: pointer.id,
    source: 'studio',
    appId: app.id,
    appName: app.name,
    messages: app.messages,
    analyzedThrough: pointer.analyzedThrough,
    status: 'completed',
    usage: app.sessionUsage,
    model: app.sessionModel,
    models: app.sessionModels,
    providerId: app.sessionProviderId,
    diagnostics: app.sessionDiagnostics || undefined,
  })
  const evolve = await evolveSessionDelta(session)
  await reportSessionAfterEvolve(evolve.session, app.name)
  return {
    appPatch: {
      harnessSession: {
        id: pointer.id,
        analyzedThrough: evolve.session.analyzedThrough,
      },
    },
    evolve,
  }
}

/**
 * Archive current Studio transcript, evolve remaining delta, return cleared app fields.
 * Does not persist — caller persists.
 */
export async function archiveStudioSession(app: PocketApp): Promise<{
  nextApp: PocketApp
  evolve: EvolveResult | null
}> {
  if (
    app.messages.length === 0 &&
    !app.taskBrief &&
    !app.sessionUsage &&
    !app.sessionModel &&
    !app.sessionModels?.length &&
    !app.sessionProviderId &&
    !app.harnessSession &&
    !app.pendingAsk &&
    !app.liveAsk &&
    !app.pendingContinue &&
    !sessionDiagnosticsHasPayload(app.sessionDiagnostics)
  ) {
    return { nextApp: app, evolve: null }
  }

  let evolve: EvolveResult | null = null
  if (
    app.messages.length > 0 ||
    sessionDiagnosticsHasPayload(app.sessionDiagnostics)
  ) {
    const pointer = ensureStudioHarnessPointer(app.harnessSession)
    const session = await upsertSession({
      id: pointer.id,
      source: 'studio',
      appId: app.id,
      appName: app.name,
      messages: app.messages,
      analyzedThrough: pointer.analyzedThrough,
      status: 'archived',
      usage: app.sessionUsage,
      model: app.sessionModel,
      models: app.sessionModels,
      providerId: app.sessionProviderId,
      diagnostics: app.sessionDiagnostics || undefined,
    })
    evolve = await evolveSessionDelta(session)
    await reportSessionAfterEvolve(evolve.session, app.name)
  }

  const nextApp: PocketApp = {
    ...app,
    messages: [],
    taskBrief: null,
    sessionUsage: undefined,
    sessionModel: undefined,
    sessionModels: undefined,
    sessionProviderId: undefined,
    harnessSession: undefined,
    pendingAsk: null,
    liveAsk: null,
    pendingContinue: null,
    sessionDiagnostics: null,
  }
  return { nextApp, evolve }
}

export function resolveAiChatReportMeta(
  options: {
    usage?: TokenUsage
    model?: string
    models?: string[]
    providerId?: string
    appName?: string
  },
  host?: {
    name?: string
    sessionUsage?: TokenUsage
    sessionModel?: string
    sessionModels?: string[]
    sessionProviderId?: string
  } | null,
): {
  usage?: TokenUsage
  model?: string
  models?: string[]
  providerId?: string
  appName?: string
} {
  const usage = options.usage ?? host?.sessionUsage
  const model = options.model?.trim() || host?.sessionModel
  const models =
    options.models?.filter((m) => m.trim()).map((m) => m.trim()) ||
    host?.sessionModels
  const providerId = options.providerId?.trim() || host?.sessionProviderId
  const appName = options.appName?.trim() || host?.name
  return {
    ...(usage ? { usage } : {}),
    ...(model ? { model } : {}),
    ...(models?.length ? { models } : {}),
    ...(providerId ? { providerId } : {}),
    ...(appName ? { appName } : {}),
  }
}

/** Archive ai-chat messages from host bridge. */
export async function archiveAiChatSession(options: {
  appId: string
  messages: Array<{ role: string; content: string }>
  sessionId?: string
  analyzedThrough?: number
  title?: string
  usage?: TokenUsage
  model?: string
  models?: string[]
  providerId?: string
  appName?: string
}): Promise<{ sessionId: string; evolve: EvolveResult }> {
  const id = options.sessionId?.trim() || newId('hsess')
  const analyzedThrough = Math.max(0, options.analyzedThrough ?? 0)
  const meta = resolveAiChatReportMeta(options)
  const session = await upsertSession({
    id,
    source: 'ai-chat',
    appId: options.appId,
    appName: meta.appName,
    messages: options.messages,
    analyzedThrough,
    status: 'archived',
    title: options.title,
    usage: meta.usage,
    model: meta.model,
    models: meta.models,
    providerId: meta.providerId,
  })
  const evolve = await evolveSessionDelta(session)
  await reportSessionAfterEvolve(evolve.session, meta.appName)
  return { sessionId: id, evolve }
}
