import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import { Field, TextArea } from './Field'
import { SettingsToggleRow } from './SettingsToggleRow'
import {
  getCloudApiBase,
  getCloudSessionToken,
  isCloudEnabled,
} from '../lib/cloud/index.ts'
import {
  getServiceProfile,
  resolveServiceApiBase,
} from '../lib/cloud/serviceProfile.ts'
import { listApps } from '../lib/db'
import {
  attachFeedbackLlmTrace,
  feedbackLockedAppId,
  feedbackSessionAttachStartsOn,
  feedbackSessionPickerManual,
  pickFeedbackSessionRowForApp,
  resolveFeedbackSessionForPack,
  resolveFeedbackSessionPick,
} from '../lib/diagnostics/feedbackSession'
import { readDiagnosticPocketVersion } from '../lib/diagnostics/diagnosticPack.ts'
import { startOfficialUserFeedbackSend } from '../lib/diagnostics/sendOfficialUserFeedback'
import { readLlmTraceForInspector } from '../lib/llm/agentEventLog'
import { llmTraceCandidateIds } from '../lib/llm/sessionInspector'
import { listIssues } from '../lib/diagnostics/issueJournal'
import {
  USER_FEEDBACK_CATEGORIES,
  USER_FEEDBACK_IMAGE_MAX,
  USER_FEEDBACK_MESSAGE_MAX,
  buildUserFeedbackPack,
  feedbackImageDownscaleOptions,
  formatFeedbackSendError,
  prepareFeedbackImage,
  resolveUserFeedbackSendPath,
  serializeUserFeedbackPack,
  validateFeedbackMessage,
  type UserFeedbackPackCategory,
  type UserFeedbackSource,
} from '../lib/diagnostics/userFeedback'
import type { UserFeedbackPrefill } from '../lib/diagnostics/screenshotFeedback'
import type { FeedbackDiagnosticSurface } from '../lib/diagnostics/feedbackDiagnosticSurface'
import type { FeedbackLocateIntent } from '../lib/diagnostics/feedbackLocatePack'
import type { FeedbackJournalIssue } from '../lib/diagnostics/journalFeedback'
import { generateFeedbackDiagnosticCode } from '../lib/diagnostics/feedbackDiagnosticCode'
import { removeFeedbackLocateOutbox } from '../lib/diagnostics/feedbackLocateOutbox'
import {
  recordSentFeedback,
  sentFeedbackDoneKey,
} from '../lib/diagnostics/sentFeedback'
import { captureCurrentScreen } from '../lib/diagnostics/screenshotFeedback'
import { PickImageError, pickImageFiles } from '../lib/pickImageFiles'
import { downloadText } from '../lib/exportImport'
import { listHarnessSessions } from '../lib/harness/store'
import { shareTextFile } from '../lib/shareOutbound'
import { HostModalBackdrop } from './HostModalBackdrop'
import { useT } from '../lib/i18n/react'
import {
  collectSessionInspectorRows,
  formatInspectorSessionTitle,
  type SessionInspectorRow,
} from '../lib/llm/sessionInspector'

function sessionPickerTitle(
  row: SessionInspectorRow,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  return formatInspectorSessionTitle(
    { appDeleted: row.appDeleted, appName: row.appName },
    row.title,
    t,
  )
}

interface Props {
  source: UserFeedbackSource
  screenshotDataUrl?: string | null
  sessionId?: string
  appId?: string
  prefill?: UserFeedbackPrefill
  journalIssues?: readonly FeedbackJournalIssue[]
  diagnosticSurface?: FeedbackDiagnosticSurface
  diagnosticIntent?: FeedbackLocateIntent
  onClose: () => void
  onDone?: (
    message: string,
    tone?: 'ok' | 'error',
    extra?: { diagnosticCode?: string },
  ) => void
  onGoLogin: () => void
}

export function UserFeedbackModal({
  source,
  screenshotDataUrl,
  sessionId,
  appId,
  prefill,
  journalIssues,
  diagnosticSurface,
  diagnosticIntent,
  onClose,
  onDone,
  onGoLogin,
}: Props) {
  const t = useT()
  const lockedAppId = useMemo(
    () => feedbackLockedAppId(appId, sessionId),
    [appId, sessionId],
  )
  const manualSessionPicker = feedbackSessionPickerManual(lockedAppId)
  const locateMode = Boolean(diagnosticSurface)
  const issuedCode = useMemo(
    () => (locateMode ? generateFeedbackDiagnosticCode() : null),
    [locateMode],
  )
  const chipCategories = prefill?.chipCategories ?? USER_FEEDBACK_CATEGORIES
  const [category, setCategory] = useState<UserFeedbackPackCategory>(
    prefill?.category ?? 'problem',
  )
  const [message, setMessage] = useState(prefill?.message ?? '')
  const [images, setImages] = useState<string[]>([])
  const [attachedJournalIssues, setAttachedJournalIssues] = useState<
    FeedbackJournalIssue[]
  >(() => (journalIssues ? journalIssues.slice() : []))
  const [busy, setBusy] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [picking, setPicking] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [attachSession, setAttachSession] = useState(
    () => !locateMode && feedbackSessionAttachStartsOn(sessionId, appId),
  )
  const [selectedSessionId, setSelectedSessionId] = useState(
    () => sessionId?.trim() || '',
  )
  const [sessionRows, setSessionRows] = useState<SessionInspectorRow[]>([])
  const [sessionsLoaded, setSessionsLoaded] = useState(false)
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const albumInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!screenshotDataUrl) return
    let cancelled = false
    void prepareFeedbackImage(screenshotDataUrl)
      .then((url) => {
        if (cancelled) return
        setImages((cur) => {
          if (cur.includes(url) || cur.length >= USER_FEEDBACK_IMAGE_MAX) return cur
          return [url, ...cur]
        })
      })
      .catch(() => {
        if (!cancelled) setFormError(t('settings.userFeedback.err.pickFailed'))
      })
    return () => {
      cancelled = true
    }
  }, [screenshotDataUrl, t])

  const sendPath = resolveUserFeedbackSendPath({
    cloudEnabled: isCloudEnabled(),
    loggedIn: Boolean(getCloudSessionToken()),
    apiBase: resolveServiceApiBase() || getCloudApiBase(),
    profile: getServiceProfile(),
  })

  useEffect(() => {
    if (!attachSession || sessionsLoaded) return
    let cancelled = false
    setSessionsLoading(true)
    void (async () => {
      try {
        const [apps, sessions] = await Promise.all([
          listApps(),
          listHarnessSessions(),
        ])
        let issues: ReturnType<typeof listIssues> = []
        try {
          issues = listIssues()
        } catch {
          issues = []
        }
        if (cancelled) return
        setSessionRows(collectSessionInspectorRows({ apps, sessions, issues }))
      } catch {
        if (!cancelled) setSessionRows([])
      } finally {
        if (!cancelled) {
          setSessionsLoaded(true)
          setSessionsLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
      setSessionsLoading(false)
    }
  }, [attachSession, sessionsLoaded])

  useEffect(() => {
    if (!attachSession || !sessionsLoaded || !lockedAppId) return
    const picked = pickFeedbackSessionRowForApp(
      sessionRows,
      lockedAppId,
      selectedSessionId || sessionId,
    )
    if (picked && picked.id !== selectedSessionId) {
      setSelectedSessionId(picked.id)
    }
  }, [
    attachSession,
    sessionsLoaded,
    lockedAppId,
    sessionRows,
    selectedSessionId,
    sessionId,
  ])

  const selectedSession =
    sessionRows.find((row) => row.id === selectedSessionId) || null

  const addImage = (dataUrl: string) => {
    setImages((cur) => {
      if (cur.includes(dataUrl) || cur.length >= USER_FEEDBACK_IMAGE_MAX) return cur
      return [...cur, dataUrl]
    })
  }

  const recapture = async () => {
    if (images.length >= USER_FEEDBACK_IMAGE_MAX) {
      setFormError(t('settings.userFeedback.err.imagesFull', {
        max: USER_FEEDBACK_IMAGE_MAX,
      }))
      return
    }
    setCapturing(true)
    try {
      const next = await captureCurrentScreen()
      if (next) {
        addImage(await prepareFeedbackImage(next))
        setFormError(null)
      } else {
        setFormError(t('settings.userFeedback.err.captureFailed'))
      }
    } finally {
      setCapturing(false)
    }
  }

  const pickFromAlbum = async () => {
    const input = albumInputRef.current
    if (!input) return
    const remain = USER_FEEDBACK_IMAGE_MAX - images.length
    if (remain <= 0) {
      setFormError(t('settings.userFeedback.err.imagesFull', {
        max: USER_FEEDBACK_IMAGE_MAX,
      }))
      return
    }
    setPicking(true)
    try {
      const picked = await pickImageFiles({
        mode: 'album',
        inputEl: input,
        maxCount: remain,
        downscale: feedbackImageDownscaleOptions(),
      })
      if (!picked.length) return
      setImages((cur) => {
        const next = cur.slice()
        for (const item of picked) {
          if (next.includes(item.dataUrl) || next.length >= USER_FEEDBACK_IMAGE_MAX) {
            continue
          }
          next.push(item.dataUrl)
        }
        return next
      })
      setFormError(null)
    } catch (err) {
      if (err instanceof PickImageError) setFormError(err.message)
      else setFormError(t('settings.userFeedback.err.pickFailed'))
    } finally {
      setPicking(false)
    }
  }

  const packOrError = async () => {
    const check = validateFeedbackMessage(message)
    if (check.ok === false) {
      setFormError(check.error)
      return null
    }
    if (attachSession && !sessionsLoaded) return null
    const resolved = resolveFeedbackSessionForPack({
      attach: attachSession,
      selectedId: selectedSessionId,
      rows: sessionRows,
      appId: lockedAppId || undefined,
    })
    if (resolved.ok === false) {
      setFormError(t(`settings.userFeedback.session.err.${resolved.error}`))
      return null
    }
    let session = resolved.session
    if (session) {
      try {
        session = attachFeedbackLlmTrace(
          session,
          await readLlmTraceForInspector(
            llmTraceCandidateIds(
              {
                id: session.sessionId,
                appId: session.appId,
              },
              sessionRows
                .filter((row) => row.appId === session.appId)
                .map((row) => row.id),
            ),
          ),
        )
      } catch {
        /* sidecar optional */
      }
    }
    return buildUserFeedbackPack({
      category,
      message,
      source,
      imageDataUrls: images,
      session,
      journalIssues: attachedJournalIssues.length
        ? attachedJournalIssues
        : undefined,
    })
  }

  const exportLocal = async () => {
    const built = await packOrError()
    if (!built) return
    setBusy(true)
    setFormError(null)
    try {
      const text = serializeUserFeedbackPack(built)
      const name = `pocket-feedback-${new Date().toISOString().slice(0, 10)}.json`
      try {
        await shareTextFile({
          name,
          mimeType: 'application/json',
          text,
          title: t('settings.userFeedback.shareTitle'),
        })
      } catch {
        downloadText(name, text)
      }
      const saved = Boolean(recordSentFeedback(built, 'local'))
      onDone?.(t(sentFeedbackDoneKey('local', saved)))
      onClose()
    } catch (err) {
      setFormError(formatFeedbackSendError(err))
    } finally {
      setBusy(false)
    }
  }

  const sendOfficial = () => {
    if (sendPath !== 'official') {
      setFormError(t('settings.userFeedback.err.officialOff'))
      return
    }
    const check = validateFeedbackMessage(message)
    if (check.ok === false) {
      setFormError(check.error)
      return
    }
    if (attachSession && !sessionsLoaded) return
    const picked = resolveFeedbackSessionPick({
      attach: attachSession,
      selectedId: selectedSessionId,
      rows: sessionRows,
      appId: lockedAppId || undefined,
    })
    if (picked.ok === false) {
      setFormError(t(`settings.userFeedback.session.err.${picked.error}`))
      return
    }
    void startOfficialUserFeedbackSend(
      {
        category,
        message,
        source,
        imageDataUrls: images.slice(),
        sessionRow: picked.row ?? null,
        sameAppSessionIds: !picked.row
          ? []
          : sessionRows
              .filter((row) => row.appId === picked.row?.appId)
              .map((row) => row.id),
        journalIssues: attachedJournalIssues.length
          ? attachedJournalIssues.slice()
          : undefined,
        locate:
          locateMode && issuedCode && diagnosticSurface
            ? {
                surface: diagnosticSurface,
                intent: diagnosticIntent ?? 'submit_feedback',
                diagnosticCode: issuedCode.formatted,
                diagnosticCodeIssuedAt: issuedCode.issuedAt,
                appVersion: readDiagnosticPocketVersion(),
              }
            : undefined,
      },
      { close: onClose, onDone },
    )
  }

  const primary = () => {
    if (sendPath === 'login') {
      onGoLogin()
      return
    }
    if (sendPath === 'official') return void sendOfficial()
    return void exportLocal()
  }

  const primaryLabel =
    sendPath === 'login'
      ? t('settings.userFeedback.goLogin')
      : sendPath === 'official'
        ? t('settings.userFeedback.sendOfficial')
        : t('settings.userFeedback.exportLocal')

  const dismiss = () => {
    if (locateMode && issuedCode) {
      removeFeedbackLocateOutbox(issuedCode.formatted)
    }
    onClose()
  }

  return (
    <HostModalBackdrop onDismiss={dismiss} label="user-feedback" dismissGuardMs={500}>
      <div
        className="modal user-feedback-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('settings.userFeedback.title')}
        data-pocket-feedback-chrome=""
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('settings.userFeedback.title')}</h2>
        </header>
        <div className="modal-body">
        <div
          className="user-feedback-cats"
          role="group"
          aria-label={t('settings.userFeedback.categoryLabel')}
        >
          {chipCategories.map((id) => (
            <button
              key={id}
              type="button"
              className={`studio-tab${category === id ? ' is-active' : ''}`}
              aria-pressed={category === id}
              onClick={() => setCategory(id)}
            >
              {t(`settings.userFeedback.category.${id}`)}
            </button>
          ))}
        </div>
        {locateMode ? (
          <p className="field-hint">{t('settings.userFeedback.diagnosticCode.privacy')}</p>
        ) : null}
        {prefill?.notice ? (
          <p className="field-hint" data-testid="user-feedback-notice">
            {prefill.notice}
          </p>
        ) : null}
        <Field
          label={t('settings.userFeedback.messageLabel')}
          hint={t('settings.userFeedback.messageHint', {
            max: USER_FEEDBACK_MESSAGE_MAX,
          })}
        >
          <TextArea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            maxLength={USER_FEEDBACK_MESSAGE_MAX}
            placeholder={t('settings.userFeedback.messagePlaceholder')}
          />
        </Field>
        {attachedJournalIssues.length ? (
          <div className="user-feedback-session user-feedback-journal">
            <div className="user-feedback-session-picked">
              <strong>
                {t('settings.userFeedback.journal.attached', {
                  count: attachedJournalIssues.length,
                })}
              </strong>
              <ul className="user-feedback-journal-list">
                {attachedJournalIssues.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    {t(`settings.diagnostics.journal.level.${item.level}`)} ·{' '}
                    {t(`settings.diagnostics.journal.kind.${item.kind}`)}
                    {item.appName ? ` · ${item.appName}` : ''} —{' '}
                    {item.message.slice(0, 80)}
                  </li>
                ))}
                {attachedJournalIssues.length > 5 ? (
                  <li>
                    {t('settings.userFeedback.journal.more', {
                      count: attachedJournalIssues.length - 5,
                    })}
                  </li>
                ) : null}
              </ul>
              <div className="user-feedback-session-picked-actions">
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setAttachedJournalIssues([])}
                >
                  {t('settings.userFeedback.journal.remove')}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
        <div className="user-feedback-session">
          <SettingsToggleRow
            title={t('settings.userFeedback.session.toggle')}
            hint={t('settings.userFeedback.session.hint')}
            checked={attachSession}
            disabled={busy}
            onChange={(on) => {
              setAttachSession(on)
              if (!on) {
                setSelectedSessionId(sessionId?.trim() || '')
                return
              }
              if (!selectedSessionId && sessionId?.trim()) {
                setSelectedSessionId(sessionId.trim())
              }
            }}
          />
          {attachSession ? (
            selectedSession ? (
              <div className="user-feedback-session-picked">
                <strong>{sessionPickerTitle(selectedSession, t)}</strong>
                {selectedSession.excerpt ? (
                  <small>{selectedSession.excerpt}</small>
                ) : null}
                {manualSessionPicker ? (
                  <div className="user-feedback-session-picked-actions">
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        setSelectedSessionId('')
                        if (sessionId?.trim()) setAttachSession(false)
                      }}
                    >
                      {t('settings.userFeedback.session.remove')}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : sessionsLoading || !sessionsLoaded ? (
              <p role="status">{t('settings.common.loading')}</p>
            ) : manualSessionPicker ? (
              sessionRows.length === 0 ? (
                <p role="status">{t('settings.userFeedback.session.empty')}</p>
              ) : (
                <ul className="user-feedback-session-list">
                  {sessionRows.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        className="user-feedback-session-pick"
                        disabled={busy}
                        onClick={() => {
                          setSelectedSessionId(row.id)
                          setFormError(null)
                        }}
                      >
                        <strong>{sessionPickerTitle(row, t)}</strong>
                        {row.excerpt ? (
                          <small>{row.excerpt}</small>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : (
              <p role="status">{t('settings.userFeedback.session.empty')}</p>
            )
          ) : null}
        </div>
        <div className="user-feedback-shot">
          <p className="user-feedback-shot-label">{t('settings.userFeedback.shotLabel')}</p>
          <input
            ref={albumInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            tabIndex={-1}
            aria-hidden
          />
          {images.length ? (
            <ul className="user-feedback-thumbs">
              {images.map((url, index) => (
                <li key={`${index}-${url.slice(-12)}`} className="user-feedback-thumb">
                  <img
                    src={url}
                    alt={t('settings.userFeedback.shotAlt', {
                      n: index + 1,
                    })}
                  />
                  <button
                    type="button"
                    className="user-feedback-thumb-remove"
                    disabled={busy || capturing || picking}
                    onClick={() =>
                      setImages((cur) => cur.filter((_, i) => i !== index))
                    }
                  >
                    {t('settings.userFeedback.removeShot')}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="user-feedback-shot-empty">
              {t('settings.userFeedback.shotEmpty')}
            </p>
          )}
          <div className="user-feedback-shot-actions">
            <Button
              variant="ghost"
              onClick={() => void pickFromAlbum()}
              loading={picking}
              disabled={busy || capturing}
            >
              {t('settings.userFeedback.addFromAlbum')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => void recapture()}
              loading={capturing}
              disabled={busy || picking}
            >
              {t('settings.userFeedback.recapture')}
            </Button>
          </div>
        </div>
        </div>
        {formError ? (
          <Notice tone="error">{formError}</Notice>
        ) : null}
        <div className="user-feedback-actions">
          <Button
            variant="primary"
            onClick={primary}
            loading={busy}
            disabled={attachSession && !sessionsLoaded}
          >
            {primaryLabel}
          </Button>
          <div className="user-feedback-actions-row">
            {sendPath !== 'local' ? (
              <Button
                variant="ghost"
                onClick={() => void exportLocal()}
                loading={busy}
                disabled={attachSession && !sessionsLoaded}
              >
                {t('settings.userFeedback.exportLocal')}
              </Button>
            ) : null}
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              {t('settings.common.cancel')}
            </Button>
          </div>
          <p className="user-feedback-path">
            {sendPath === 'official'
              ? t('settings.userFeedback.path.official')
              : sendPath === 'login'
                ? t('settings.userFeedback.path.login')
                : t('settings.userFeedback.path.local')}
          </p>
        </div>
      </div>
    </HostModalBackdrop>
  )
}
