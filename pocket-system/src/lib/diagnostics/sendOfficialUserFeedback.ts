/**
 * Official user-feedback send: close the composer first, then pack and upload.
 * Packing (session redact + LLM traces) and intake must not hold the dialog open.
 */

import {
  cloudGrantDiagnosticConsent,
  cloudSubmitDiagnostic,
  hasDiagnosticConsent,
} from '../cloud/index.ts'
import { t } from '../i18n/runtime.ts'
import { readLlmTraceForInspector, type LlmTraceSidecar } from '../llm/agentEventLog.ts'
import {
  llmTraceCandidateIds,
  type SessionInspectorRow,
} from '../llm/sessionInspector.ts'
import {
  attachFeedbackLlmTrace,
  buildFeedbackSessionSnapshot,
} from './feedbackSession.ts'
import { recordCloudUpload } from './cloudUploadLedger.ts'
import {
  recordSentFeedback,
  sentFeedbackDoneKey,
} from './sentFeedback.ts'
import {
  buildUserFeedbackPack,
  formatFeedbackSendError,
  type UserFeedbackPackCategory,
  type UserFeedbackPack,
  type UserFeedbackSource,
} from './userFeedback.ts'
import type { FeedbackDiagnosticSurface } from './feedbackDiagnosticSurface.ts'
import {
  buildFeedbackLocatePack,
  type FeedbackLocateIntent,
  type FeedbackLocatePack,
} from './feedbackLocatePack.ts'
import {
  enqueueFeedbackLocateOutbox,
  removeFeedbackLocateOutbox,
} from './feedbackLocateOutbox.ts'
import type { FeedbackJournalIssue } from './journalFeedback.ts'

export type OfficialFeedbackDraft = {
  category: UserFeedbackPackCategory
  message: string
  source: UserFeedbackSource
  imageDataUrls: string[]
  sessionRow?: SessionInspectorRow | null
  sameAppSessionIds?: readonly string[]
  journalIssues?: readonly FeedbackJournalIssue[]
  locate?: {
    surface: FeedbackDiagnosticSurface
    intent: FeedbackLocateIntent
    diagnosticCode: string
    diagnosticCodeIssuedAt: number
    errorCode?: string | null
    appVersion: string
  }
}

export type OfficialFeedbackSendHooks = {
  close: () => void
  onDone?: (
    message: string,
    tone?: 'ok' | 'error',
    extra?: { diagnosticCode?: string },
  ) => void
  yieldForPaint?: () => Promise<void>
  readLlmTrace?: (ids: readonly string[]) => Promise<LlmTraceSidecar | null>
  hasConsent?: () => boolean
  grantConsent?: () => Promise<void>
  submit?: (
    pack: UserFeedbackPack | FeedbackLocatePack,
  ) => Promise<{ id?: string }>
  record?: typeof recordSentFeedback
}

export function yieldFeedbackComposerPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      return
    }
    setTimeout(resolve, 0)
  })
}

export function startOfficialUserFeedbackSend(
  draft: OfficialFeedbackDraft,
  hooks: OfficialFeedbackSendHooks,
): Promise<void> {
  hooks.close()
  return finishOfficialUserFeedbackSend(draft, hooks)
}

async function finishOfficialUserFeedbackSend(
  draft: OfficialFeedbackDraft,
  hooks: OfficialFeedbackSendHooks,
): Promise<void> {
  try {
    await (hooks.yieldForPaint ?? yieldFeedbackComposerPaint)()
    const hasSupplementalData = Boolean(
      draft.sessionRow ||
        draft.imageDataUrls.length > 0 ||
        (draft.journalIssues && draft.journalIssues.length > 0),
    )
    const sendLocateOnly = Boolean(draft.locate && !hasSupplementalData)
    let session = !sendLocateOnly && draft.sessionRow
      ? buildFeedbackSessionSnapshot(draft.sessionRow)
      : undefined
    if (session) {
      const read = hooks.readLlmTrace ?? readLlmTraceForInspector
      try {
        session = attachFeedbackLlmTrace(
          session,
          await read(
            llmTraceCandidateIds(
              {
                id: session.sessionId,
                appId: session.appId,
              },
              draft.sameAppSessionIds ?? [],
            ),
          ),
        )
      } catch {
        /* sidecar optional */
      }
    }
    const pack: UserFeedbackPack | FeedbackLocatePack =
      sendLocateOnly && draft.locate
        ? buildFeedbackLocatePack({
            diagnosticCode: draft.locate.diagnosticCode,
            diagnosticCodeIssuedAt: draft.locate.diagnosticCodeIssuedAt,
            surface: draft.locate.surface,
            intent: draft.locate.intent,
            errorCode: draft.locate.errorCode ?? null,
            appVersion: draft.locate.appVersion,
            category: draft.category,
            message: draft.message,
          })
        : buildUserFeedbackPack({
            category: draft.category,
            message: draft.message,
            source: draft.source,
            imageDataUrls: draft.imageDataUrls,
            session,
            journalIssues: draft.journalIssues,
            diagnosticCode: draft.locate?.diagnosticCode,
            diagnosticSurface: draft.locate?.surface,
            diagnosticIntent: draft.locate?.intent,
          })
    const hasConsent = hooks.hasConsent ?? hasDiagnosticConsent
    const grantConsent = hooks.grantConsent ?? cloudGrantDiagnosticConsent
    if (!hasConsent()) {
      await grantConsent()
    }
    const submit = hooks.submit ?? cloudSubmitDiagnostic
    let submitted: { id?: string } | undefined
    try {
      submitted = await submit(pack)
      if (draft.locate) removeFeedbackLocateOutbox(draft.locate.diagnosticCode)
    } catch (err) {
      if (draft.locate && sendLocateOnly) {
        enqueueFeedbackLocateOutbox(pack as FeedbackLocatePack)
      }
      throw err
    }
    const record = hooks.record ?? recordSentFeedback
    const saved = Boolean(
      record(
        sendLocateOnly ? { ...pack, source: draft.source } : pack,
        'official',
        Date.now(),
        {
          cloudId: submitted?.id,
        },
      ),
    )
    const normalPack = sendLocateOnly ? null : (pack as UserFeedbackPack)
    const categories: Array<
      'messages' | 'thinking' | 'images' | 'errors' | 'code'
    > = []
    if (normalPack?.session?.messages?.length) {
      categories.push('messages')
      if (normalPack.session.messages.some((m) => m.kind === 'thinking')) {
        categories.push('thinking')
      }
      if (normalPack.session.diagnostics?.errors?.length) categories.push('errors')
    }
    if (normalPack?.screenshot || normalPack?.images?.length) categories.push('images')
    try {
      recordCloudUpload({
        channel: 'feedback',
        cloudId: submitted?.id,
        appId: normalPack?.session?.appId,
        appName: normalPack?.session?.appName,
        sessionId: normalPack?.session?.sessionId,
        categories: categories.length ? categories : ['messages'],
        summary: (normalPack?.title || pack.message || '').slice(0, 160),
        truncated: normalPack?.session?.truncated === true,
      })
    } catch {
      /* ledger must not fail send */
    }
    hooks.onDone?.(t(sentFeedbackDoneKey('official', saved)), 'ok', {
      diagnosticCode: draft.locate?.diagnosticCode,
    })
  } catch (err) {
    hooks.onDone?.(formatFeedbackSendError(err), 'error', {
      diagnosticCode: draft.locate?.diagnosticCode,
    })
  }
}
