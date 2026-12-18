import { useId, useRef, useState } from 'react'
import {
  Copyright, Ellipsis, ImagePlus, Scan, ShieldBan, Sparkles, VenetianMask, X,
} from 'lucide-react'
import { Button } from './Button'
import { HostModalBackdrop } from './HostModalBackdrop'
import { Notice } from './Notice'
import { TextArea } from './Field'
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
import {
  APP_REPORT_CATEGORIES,
  APP_REPORT_IMAGE_MAX,
  APP_REPORT_MESSAGE_MAX,
  buildAppReportPack,
  clipAppReportDetail,
  resolveAppReportSendPath,
  serializeAppReportPack,
  validateAppReportForm,
  type AppReportCategory,
  type AppReportDraft,
  type AppReportSurface,
} from '../lib/diagnostics/appReport.ts'
import {
  feedbackImageDownscaleOptions,
  formatFeedbackSendError,
  prepareFeedbackImage,
} from '../lib/diagnostics/userFeedback.ts'
import {
  recordSentFeedback,
  sentFeedbackDoneKey,
} from '../lib/diagnostics/sentFeedback.ts'
import { captureCurrentScreen } from '../lib/diagnostics/screenshotFeedback.ts'
import { PickImageError, pickImageFiles } from '../lib/pickImageFiles.ts'
import { downloadText } from '../lib/exportImport.ts'
import { shareTextFile } from '../lib/shareOutbound.ts'
import { useT } from '../lib/i18n/react'
import type { PocketApp } from '../types.ts'

const categoryIcons = {
  generation: Sparkles,
  illegal: ShieldBan,
  fraud: VenetianMask,
  rights: Copyright,
  other: Ellipsis,
}

interface Props {
  app: PocketApp
  surface: AppReportSurface
  draft?: AppReportDraft
  onClose: () => void
  onDone?: (message: string) => void
  onGoLogin: () => void
}

export function AppReportModal({
  app,
  surface,
  draft,
  onClose,
  onDone,
  onGoLogin,
}: Props) {
  const t = useT()
  const messageId = useId()
  const isTrace = draft?.intent === 'trace'
  const attachedDetail = clipAppReportDetail(draft?.detail)
  const [category, setCategory] = useState<AppReportCategory>(
    isTrace ? 'generation' : surface === 'studio' ? 'generation' : 'illegal',
  )
  const [message, setMessage] = useState(draft?.message?.trim() || '')
  const [images, setImages] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [picking, setPicking] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const albumInputRef = useRef<HTMLInputElement>(null)

  const sendPath = resolveAppReportSendPath({
    cloudEnabled: isCloudEnabled(),
    loggedIn: Boolean(getCloudSessionToken()),
    apiBase: resolveServiceApiBase() || getCloudApiBase(),
    profile: getServiceProfile(),
  })

  const addImage = (dataUrl: string) => {
    setImages((cur) => {
      if (cur.includes(dataUrl) || cur.length >= APP_REPORT_IMAGE_MAX) return cur
      return [...cur, dataUrl]
    })
  }

  const recapture = async () => {
    if (images.length >= APP_REPORT_IMAGE_MAX) {
      setFormError(t('settings.userFeedback.err.imagesFull', {
        max: APP_REPORT_IMAGE_MAX,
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
    const remain = APP_REPORT_IMAGE_MAX - images.length
    if (remain <= 0) {
      setFormError(t('settings.userFeedback.err.imagesFull', {
        max: APP_REPORT_IMAGE_MAX,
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
          if (next.includes(item.dataUrl) || next.length >= APP_REPORT_IMAGE_MAX) {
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

  const buildPack = () =>
    buildAppReportPack({
      app,
      surface,
      category: isTrace ? 'generation' : category,
      message,
      imageDataUrls: images,
      detail: attachedDetail,
      intent: isTrace ? 'trace' : 'report',
    })

  const exportLocal = async () => {
    const check = validateAppReportForm({ category, message })
    if (check.ok === false) {
      setFormError(check.error)
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      const built = buildPack()
      const text = serializeAppReportPack(built)
      const name = `pocket-app-report-${new Date().toISOString().slice(0, 10)}.json`
      try {
        await shareTextFile({
          name,
          mimeType: 'application/json',
          text,
          title: t('studio.report.title'),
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

  const sendOfficial = async () => {
    const check = validateAppReportForm({ category, message })
    if (check.ok === false) {
      setFormError(check.error)
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      if (!hasDiagnosticConsent()) {
        await cloudGrantDiagnosticConsent()
      }
      const built = buildPack()
      const submitted = await cloudSubmitDiagnostic(built)
      const saved = Boolean(
        recordSentFeedback(built, 'official', Date.now(), {
          cloudId: submitted.id,
        }),
      )
      onDone?.(t(sentFeedbackDoneKey('official', saved)))
      onClose()
    } catch (err) {
      setFormError(formatFeedbackSendError(err) || t('studio.report.sendFailed'))
    } finally {
      setBusy(false)
    }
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
      ? t('studio.report.goLogin')
      : sendPath === 'official'
        ? t('studio.report.send')
        : t('settings.userFeedback.exportLocal')

  return (
    <HostModalBackdrop onDismiss={onClose} label="app-report" dismissGuardMs={500}>
      <div
        className="modal user-feedback-modal app-report-modal"
        role="dialog"
        aria-modal="true"
        aria-label={
          isTrace ? t('studio.report.traceTitle') : t('studio.report.title')
        }
        data-pocket-feedback-chrome=""
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>
            {isTrace ? t('studio.report.traceTitle') : t('studio.report.title')}
          </h2>
        </header>
        <div className="modal-body">
          <div className="app-report-intro">
            <p>
              {isTrace
                ? t('studio.report.traceBody')
                : sendPath === 'local'
                  ? t('settings.userFeedback.path.local')
                  : t('studio.report.body')}
            </p>
            {isTrace && attachedDetail ? <p>{t('studio.report.traceAttached')}</p> : null}
          </div>
          {isTrace ? null : (
            <div className="app-report-section">
              <div className="app-report-label">{t('studio.report.categoryLabel')}</div>
              <div
                className="user-feedback-cats is-report"
                role="group"
                aria-label={t('studio.report.categoryLabel')}
              >
                {APP_REPORT_CATEGORIES.map((id) => {
                  const Icon = categoryIcons[id]
                  return (
                    <button
                      key={id}
                      type="button"
                      className="studio-tab"
                      aria-pressed={category === id}
                      onClick={() => setCategory(id)}
                    >
                      <Icon size={19} strokeWidth={1.8} aria-hidden />
                      {t(`studio.report.category.${id}`)}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="field app-report-section">
            <label className="app-report-label" htmlFor={messageId}>
              {t('studio.report.reason')}
              {category === 'other' ? (
                <span className="app-report-required" aria-hidden>*</span>
              ) : (
                <span>{t('settings.userFeedback.shotEmpty')}</span>
              )}
            </label>
            <div className="app-report-editor">
              <TextArea
                id={messageId}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                aria-required={category === 'other'}
                maxLength={APP_REPORT_MESSAGE_MAX}
                placeholder={
                  isTrace
                    ? t('studio.report.tracePlaceholder')
                    : t('studio.report.reasonPlaceholder')
                }
              />
              <span className="app-report-counter">{message.length} / {APP_REPORT_MESSAGE_MAX}</span>
            </div>
          </div>
          <div className="user-feedback-shot" data-images={images.length}>
            <p className="app-report-label">
              {t('settings.userFeedback.shotLabel')}
              <span>
                {images.length
                  ? `${images.length} / ${APP_REPORT_IMAGE_MAX}`
                  : t('settings.userFeedback.shotEmpty')}
              </span>
            </p>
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
                      alt={t('settings.userFeedback.shotAlt', { n: index + 1 })}
                    />
                    <button
                      type="button"
                      className="user-feedback-thumb-remove"
                      aria-label={`${t('settings.userFeedback.removeShot')} ${t('settings.userFeedback.shotAlt', { n: index + 1 })}`}
                      disabled={busy || capturing || picking}
                      onClick={() =>
                        setImages((cur) => cur.filter((_, i) => i !== index))
                      }
                    >
                      <X aria-hidden size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="user-feedback-shot-actions">
              <Button
                variant="ghost"
                onClick={() => void pickFromAlbum()}
                loading={picking}
                disabled={busy || capturing}
              >
                <ImagePlus aria-hidden size={18} />
                <span>{t('settings.userFeedback.addFromAlbum')}</span>
              </Button>
              <Button
                variant="ghost"
                onClick={() => void recapture()}
                loading={capturing}
                disabled={busy || picking}
              >
                <Scan aria-hidden size={18} />
                <span>{t('settings.userFeedback.recapture')}</span>
              </Button>
            </div>
          </div>
        </div>
        {formError ? <Notice tone="error">{formError}</Notice> : null}
        <div className="user-feedback-actions">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('settings.common.cancel')}
          </Button>
          <Button variant="primary" onClick={primary} loading={busy}>
            {primaryLabel}
          </Button>
        </div>
      </div>
    </HostModalBackdrop>
  )
}
