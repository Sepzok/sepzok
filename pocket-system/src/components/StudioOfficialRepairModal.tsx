import { useMemo, useRef, useState } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import { Field, TextArea } from './Field'
import {
  cloudGrantDiagnosticConsent,
  cloudSubmitDiagnostic,
  getCloudApiBase,
  getCloudSessionToken,
  hasDiagnosticConsent,
  isCloudEnabled,
} from '../lib/cloud/index.ts'
import {
  getServiceProfile,
  resolveServiceApiBase,
} from '../lib/cloud/serviceProfile.ts'
import { captureCurrentScreen } from '../lib/diagnostics/screenshotFeedback'
import { PickImageError, pickImageFiles } from '../lib/pickImageFiles'
import {
  USER_FEEDBACK_IMAGE_MAX,
  USER_FEEDBACK_MESSAGE_MAX,
  formatFeedbackSendError,
} from '../lib/diagnostics/userFeedback'
import { recordCloudUpload } from '../lib/diagnostics/cloudUploadLedger'
import { buildFeedbackSessionSnapshot } from '../lib/diagnostics/feedbackSession'
import { recordSentFeedback } from '../lib/diagnostics/sentFeedback'
import {
  buildRepairSentMessages,
} from '../lib/diagnostics/repairTranscript'
import { readDevicePixelSize } from '../lib/diagnostics/repairImageFit'
import {
  buildStudioRepairPack,
  isOfficialRepairAuthorized,
  prepareRepairImage,
  repairImageDownscaleOptions,
  resolveOfficialRepairGate,
  setOfficialRepairAuthorized,
  studioRepairPackOverLimit,
  summarizeStudioRepairFiles,
  validateStudioRepairSend,
} from '../lib/diagnostics/studioRepair'
import { toInspectorMessages } from '../lib/llm/sessionDiagnostics'
import { sessionIdForApp } from '../lib/cloud/sessionStats'
import { useT } from '../lib/i18n/react'
import { SettingsToggleRow } from './SettingsToggleRow'
import { HostModalBackdrop } from './HostModalBackdrop'
import type { ChatMessage, PocketApp, RuntimeErrorPayload } from '../types'

interface Props {
  app: PocketApp
  errors?: RuntimeErrorPayload[]
  onClose: () => void
  onDone?: (message: string) => void
  onPersistMessages?: (messages: ChatMessage[]) => void | Promise<void>
  onGoLogin: () => void
}

export function StudioOfficialRepairModal({
  app,
  errors,
  onClose,
  onDone,
  onPersistMessages,
  onGoLogin,
}: Props) {
  const t = useT()
  const [message, setMessage] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [consentOn, setConsentOn] = useState(() => isOfficialRepairAuthorized())
  const [attachSession, setAttachSession] = useState(
    () => Array.isArray(app.messages) && app.messages.length > 0,
  )
  const [busy, setBusy] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [picking, setPicking] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [shotHint, setShotHint] = useState<string | null>(null)
  const albumInputRef = useRef<HTMLInputElement>(null)

  const authorized = isOfficialRepairAuthorized()
  const gate = resolveOfficialRepairGate({
    loggedIn: Boolean(getCloudSessionToken()) && isCloudEnabled(),
    profile: getServiceProfile(),
    apiBase: resolveServiceApiBase() || getCloudApiBase(),
  })

  const files = useMemo(
    () => summarizeStudioRepairFiles(app.files),
    [app.files],
  )

  const addImage = (dataUrl: string) => {
    setImages((cur) => {
      if (cur.includes(dataUrl) || cur.length >= USER_FEEDBACK_IMAGE_MAX) return cur
      return [...cur, dataUrl]
    })
  }

  const attachShot = async () => {
    if (images.length >= USER_FEEDBACK_IMAGE_MAX) {
      setFormError(t('studio.repair.err.imagesFull', { max: USER_FEEDBACK_IMAGE_MAX }))
      return
    }
    setCapturing(true)
    try {
      const next = await captureCurrentScreen()
      if (!next) {
        setFormError(t('studio.repair.err.captureFailed'))
        return
      }
      const prepared = await prepareRepairImage(next)
      addImage(prepared.dataUrl)
      setShotHint(prepared.enough ? null : t('studio.repair.shotSmall'))
      setFormError(null)
    } finally {
      setCapturing(false)
    }
  }

  const pickFromAlbum = async () => {
    const input = albumInputRef.current
    if (!input) return
    const remain = USER_FEEDBACK_IMAGE_MAX - images.length
    if (remain <= 0) {
      setFormError(t('studio.repair.err.imagesFull', { max: USER_FEEDBACK_IMAGE_MAX }))
      return
    }
    setPicking(true)
    try {
      const device = readDevicePixelSize()
      const picked = await pickImageFiles({
        mode: 'album',
        inputEl: input,
        maxCount: remain,
        downscale: repairImageDownscaleOptions({ device }),
      })
      if (!picked.length) return
      let enough = true
      const prepared: string[] = []
      for (const item of picked) {
        const next = await prepareRepairImage(item.dataUrl, { device })
        if (!next.enough) enough = false
        prepared.push(next.dataUrl)
      }
      setImages((cur) => {
        const next = cur.slice()
        for (const dataUrl of prepared) {
          if (next.includes(dataUrl) || next.length >= USER_FEEDBACK_IMAGE_MAX) {
            continue
          }
          next.push(dataUrl)
        }
        return next
      })
      setShotHint(enough ? null : t('studio.repair.shotSmall'))
      setFormError(null)
    } catch (err) {
      if (err instanceof PickImageError) setFormError(err.message)
      else setFormError(t('studio.repair.err.pickFailed'))
    } finally {
      setPicking(false)
    }
  }

  const send = async () => {
    const check = validateStudioRepairSend({
      message,
      includedFileCount: files.included.length,
    })
    if (check.ok === false) {
      setFormError(check.error)
      return
    }
    if (gate.ok === false) {
      setFormError(
        gate.reason === 'login'
          ? t('studio.repair.needLogin')
          : t('studio.repair.err.offline'),
      )
      return
    }
    if (!authorized && !consentOn) {
      setFormError(t('studio.repair.err.needConsent'))
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      let session
      if (attachSession && app.messages?.length) {
        const messages = toInspectorMessages(app.messages)
        session = buildFeedbackSessionSnapshot({
          id: sessionIdForApp(app),
          title: app.name || app.id,
          appId: app.id,
          appName: app.name || app.id,
          appDeleted: false,
          source: 'studio',
          status: 'current',
          model: app.sessionModel,
          models: app.sessionModels,
          providerId: app.sessionProviderId,
          usage: app.sessionUsage,
          messageCount: messages.length,
          errorCount: app.sessionDiagnostics?.errors?.length ?? 0,
          updatedAt: Date.now(),
          createdAt: Date.now(),
          excerpt: '',
          messages,
          diagnostics: app.sessionDiagnostics,
          taskBrief: app.sessionDiagnostics?.taskBrief,
        })
      }
      const pack = await buildStudioRepairPack({
        app,
        message,
        imageDataUrls: images,
        errors: (errors || []).map((row) => row.message),
        ...(session ? { session } : {}),
      })
      if (studioRepairPackOverLimit(pack) || pack.includedFileCount <= 0) {
        setFormError(t('studio.repair.err.tooLarge'))
        return
      }
      if (!hasDiagnosticConsent()) {
        await cloudGrantDiagnosticConsent()
      }
      const submitted = await cloudSubmitDiagnostic(pack)
      if (!authorized) setOfficialRepairAuthorized(true)
      const saved = Boolean(
        recordSentFeedback(pack, 'official', Date.now(), {
          cloudId: submitted.id,
          appId: app.id,
        }),
      )
      try {
        const categories: Array<
          'code' | 'images' | 'messages' | 'thinking' | 'errors'
        > = ['code']
        if (pack.images.length) categories.push('images')
        if (pack.session?.messages?.length) {
          categories.push('messages')
          if (pack.session.messages.some((m) => m.kind === 'thinking')) {
            categories.push('thinking')
          }
        }
        if (pack.errors.length) categories.push('errors')
        recordCloudUpload({
          channel: 'repair',
          cloudId: submitted.id,
          appId: app.id,
          appName: app.name,
          sessionId: pack.session?.sessionId,
          categories,
          summary: pack.message.slice(0, 160),
          truncated: pack.session?.truncated === true,
          omittedPaths: pack.omittedFiles.map((row) => row.path),
        })
      } catch {
        /* ledger optional */
      }
      const transcript = buildRepairSentMessages({
        message: pack.message,
        imageCount: pack.images.length,
        cloudId: submitted.id,
      })
      if (transcript.length) await onPersistMessages?.(transcript)
      onDone?.(
        t(saved ? 'studio.repair.sent' : 'studio.repair.sentNoLog'),
      )
      onClose()
    } catch (err) {
      setFormError(formatFeedbackSendError(err) || t('studio.repair.err.sendFailed'))
    } finally {
      setBusy(false)
    }
  }

  const primaryLabel =
    gate.ok === false && gate.reason === 'login'
      ? t('studio.repair.goLogin')
      : authorized
        ? t('studio.repair.send')
        : t('studio.repair.sendFirst')

  const primary = () => {
    if (gate.ok === false && gate.reason === 'login') {
      onGoLogin()
      return
    }
    void send()
  }

  return (
    <HostModalBackdrop onDismiss={onClose} label="studio-repair" dismissGuardMs={500}>
      <div
        className="modal user-feedback-modal studio-repair-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('studio.repair.title')}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('studio.repair.title')}</h2>
        </header>
        <div className="modal-body">
          <p className="studio-repair-body">{t('studio.repair.body')}</p>
          {gate.ok === false && gate.reason === 'offline' ? (
            <Notice tone="error">{t('studio.repair.err.offline')}</Notice>
          ) : null}
          {gate.ok === false && gate.reason === 'login' ? (
            <Notice>{t('studio.repair.needLogin')}</Notice>
          ) : null}
          <Field
            label={t('studio.repair.messageLabel')}
            hint={t('studio.repair.messageHint', { max: USER_FEEDBACK_MESSAGE_MAX })}
          >
            <TextArea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              maxLength={USER_FEEDBACK_MESSAGE_MAX}
              placeholder={t('studio.repair.messagePlaceholder')}
            />
          </Field>
          <div className="studio-repair-files">
            <p className="studio-repair-files-label">{t('studio.repair.filesLabel')}</p>
            {files.included.length ? (
              <p className="studio-repair-files-summary">
                {t('studio.repair.filesSummary', { count: files.included.length })}
                {files.omitted.length
                  ? ` · ${t('studio.repair.filesOmitted', { count: files.omitted.length })}`
                  : ''}
              </p>
            ) : (
              <p className="studio-repair-files-empty">{t('studio.repair.filesEmpty')}</p>
            )}
          </div>
          {app.messages?.length ? (
            <SettingsToggleRow
              title={t('studio.repair.attachSession')}
              checked={attachSession}
              onChange={setAttachSession}
            />
          ) : null}
          <div className="user-feedback-shot">
            <p className="user-feedback-shot-label">{t('studio.repair.shotLabel')}</p>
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
                      alt={t('studio.repair.shotAlt', { n: index + 1 })}
                    />
                    <button
                      type="button"
                      className="user-feedback-thumb-remove"
                      disabled={busy || capturing || picking}
                      onClick={() => {
                        setImages((cur) => cur.filter((_, i) => i !== index))
                        if (images.length <= 1) setShotHint(null)
                      }}
                    >
                      {t('studio.repair.removeShot')}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="user-feedback-shot-empty">{t('studio.repair.shotEmpty')}</p>
            )}
            {shotHint ? <Notice>{shotHint}</Notice> : null}
            <div className="user-feedback-shot-actions">
              <Button
                variant="ghost"
                onClick={() => void pickFromAlbum()}
                loading={picking}
                disabled={busy || capturing}
              >
                {t('studio.repair.addFromAlbum')}
              </Button>
              <Button
                variant="ghost"
                onClick={() => void attachShot()}
                loading={capturing}
                disabled={busy || picking}
              >
                {t('studio.repair.attachShot')}
              </Button>
            </div>
          </div>
          {authorized ? null : (
            <SettingsToggleRow
              title={t('studio.repair.consent')}
              hint={t('studio.repair.consentHint')}
              checked={consentOn}
              disabled={busy || gate.ok === false}
              onChange={setConsentOn}
            />
          )}
        </div>
        {formError ? <Notice tone="error">{formError}</Notice> : null}
        <div className="user-feedback-actions">
          <Button
            variant="primary"
            onClick={primary}
            loading={busy}
            disabled={gate.ok === false && gate.reason === 'offline'}
          >
            {primaryLabel}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('studio.repair.cancel')}
          </Button>
        </div>
      </div>
    </HostModalBackdrop>
  )
}
