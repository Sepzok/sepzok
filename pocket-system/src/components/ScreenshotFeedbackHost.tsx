import { useCallback, useEffect, useRef, useState } from 'react'
import { addHostCustomEventListener } from '../lib/bridgeChannel.ts'
import { HostToast } from './HostToast'
import { FeedbackDiagnosticCodeToast } from './FeedbackDiagnosticCodeToast'
import { UserFeedbackModal } from './UserFeedbackModal'
import {
  SCREENSHOT_CHIP_DISMISS_MS,
  type UserFeedbackPrefill,
  SCREENSHOT_FEEDBACK_EVENT,
  bindUserFeedbackHost,
  captureCurrentScreen,
  parseScreenshotTakenDetail,
  peekScreenshotChipRoute,
  requestStudioScreenshotAttach,
  shouldAcceptScreenshotEvent,
  shouldCaptureOnOpen,
  type OpenUserFeedbackOpts,
  type ScreenshotChipRoute,
} from '../lib/diagnostics/screenshotFeedback'
import type { UserFeedbackSource } from '../lib/diagnostics/userFeedback'
import type { FeedbackDiagnosticSurface } from '../lib/diagnostics/feedbackDiagnosticSurface'
import type { FeedbackLocateIntent } from '../lib/diagnostics/feedbackLocatePack'
import type { FeedbackJournalIssue } from '../lib/diagnostics/journalFeedback'
import { useT } from '../lib/i18n/react'

type StudioChipRoute = Extract<
  ScreenshotChipRoute,
  { kind: 'studio' | 'studio-attach' }
>

interface ChipState {
  screenshotDataUrl: string | null
  route: StudioChipRoute
}

interface ModalState {
  source: UserFeedbackSource
  screenshotDataUrl: string | null
  sessionId?: string
  appId?: string
  prefill?: UserFeedbackPrefill
  journalIssues?: readonly FeedbackJournalIssue[]
  diagnosticSurface?: FeedbackDiagnosticSurface
  diagnosticIntent?: FeedbackLocateIntent
}

function chipCopyPrefix(
  kind: 'studio' | 'studio-attach',
): 'settings.userFeedback.chip.studio' | 'settings.userFeedback.chip.studioAttach' {
  return kind === 'studio-attach'
    ? 'settings.userFeedback.chip.studioAttach'
    : 'settings.userFeedback.chip.studio'
}

export function ScreenshotFeedbackHost({
  onOpenStudioFromScreenshot,
  onGoLogin,
}: {
  onOpenStudioFromScreenshot: (opts: {
    appId: string
    screenshotDataUrl: string | null
  }) => void
  onGoLogin: () => void
}) {
  const t = useT()
  const [chip, setChip] = useState<ChipState | null>(null)
  const [modal, setModal] = useState<ModalState | null>(null)
  const [toast, setToast] = useState<{
    message: string
    tone: 'ok' | 'error'
    diagnosticCode?: string
  } | null>(null)
  const modalOpenRef = useRef(false)
  modalOpenRef.current = modal != null

  const openComposer = useCallback(async (opts: OpenUserFeedbackOpts) => {
    setChip(null)
    const existing = opts.screenshotDataUrl ?? null
    setModal({
      source: opts.source,
      screenshotDataUrl: existing,
      sessionId: opts.sessionId,
      appId: opts.appId,
      prefill: opts.prefill,
      journalIssues: opts.journalIssues,
      diagnosticSurface: opts.diagnosticSurface,
      diagnosticIntent: opts.diagnosticIntent,
    })
    if (existing || !shouldCaptureOnOpen(opts.source)) return
    const shot = await captureCurrentScreen()
    if (!shot) return
    setModal((cur) =>
      cur && !cur.screenshotDataUrl ? { ...cur, screenshotDataUrl: shot } : cur,
    )
  }, [])

  useEffect(() => bindUserFeedbackHost((opts) => void openComposer(opts)), [openComposer])

  useEffect(() => {
    const onShot = (event: Event) => {
      if (modalOpenRef.current) return
      const route = peekScreenshotChipRoute()
      if (route.kind === 'none') return
      if (!shouldAcceptScreenshotEvent()) return
      const detail = parseScreenshotTakenDetail((event as CustomEvent).detail)
      setChip({
        screenshotDataUrl: detail.dataUrl,
        route,
      })
    }
    const stopShot = addHostCustomEventListener(SCREENSHOT_FEEDBACK_EVENT, onShot)
    return () => stopShot()
  }, [])

  useEffect(() => {
    if (!chip) return
    const timer = window.setTimeout(() => setChip(null), SCREENSHOT_CHIP_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [chip])

  const onChipGo = () => {
    if (!chip) return
    const { route, screenshotDataUrl } = chip
    setChip(null)
    if (route.kind === 'studio-attach') {
      if (!requestStudioScreenshotAttach(screenshotDataUrl)) {
        onOpenStudioFromScreenshot({ appId: route.appId, screenshotDataUrl })
      }
      return
    }
    if (route.kind === 'studio') {
      onOpenStudioFromScreenshot({ appId: route.appId, screenshotDataUrl })
    }
  }

  const copyPrefix = chip
    ? chipCopyPrefix(chip.route.kind)
    : 'settings.userFeedback.chip.studio'

  return (
    <>
      {chip ? (
        <div
          className="screenshot-feedback-chip"
          data-pocket-feedback-chrome=""
          role="status"
        >
          {chip.screenshotDataUrl ? (
            <img
              className="screenshot-feedback-chip-thumb"
              src={chip.screenshotDataUrl}
              alt=""
            />
          ) : (
            <span className="screenshot-feedback-chip-thumb is-empty" aria-hidden="true" />
          )}
          <div className="screenshot-feedback-chip-copy">
            <strong>{t(`${copyPrefix}.title`)}</strong>
            <span>{t(`${copyPrefix}.subtitle`)}</span>
          </div>
          <button
            type="button"
            className="screenshot-feedback-chip-go"
            onClick={onChipGo}
          >
            {t(`${copyPrefix}.action`)}
          </button>
          <button
            type="button"
            className="screenshot-feedback-chip-dismiss"
            aria-label={t('settings.userFeedback.chip.dismiss')}
            onClick={() => setChip(null)}
          >
            {t('settings.userFeedback.chip.dismiss')}
          </button>
        </div>
      ) : null}
      {modal ? (
        <UserFeedbackModal
          source={modal.source}
          screenshotDataUrl={modal.screenshotDataUrl}
          sessionId={modal.sessionId}
          appId={modal.appId}
          prefill={modal.prefill}
          journalIssues={modal.journalIssues}
          diagnosticSurface={modal.diagnosticSurface}
          diagnosticIntent={modal.diagnosticIntent}
          onClose={() => setModal(null)}
          onDone={(message, tone, extra) =>
            setToast({
              message,
              tone: tone ?? 'ok',
              diagnosticCode: extra?.diagnosticCode,
            })
          }
          onGoLogin={() => {
            setModal(null)
            onGoLogin()
          }}
        />
      ) : null}
      {toast?.diagnosticCode ? (
        <FeedbackDiagnosticCodeToast
          message={toast.message}
          diagnosticCode={toast.diagnosticCode}
          onDismiss={() => setToast(null)}
        />
      ) : toast ? (
        <HostToast
          message={toast.message}
          tone={toast.tone}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </>
  )
}
