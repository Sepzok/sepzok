import { useState } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'
import {
  buildDiagnosticPack,
  serializeDiagnosticPack,
} from '../lib/diagnostics/diagnosticPack'
import { markIssuesUploaded } from '../lib/diagnostics/uploadCursor'
import { downloadText } from '../lib/exportImport'
import { shareTextFile } from '../lib/shareOutbound'
import { getBuiltInFeedbackUrl } from '../lib/diagnostics/officialFeedback'
import {
  CloudApiError,
  cloudSubmitDiagnostic,
  getCloudApiBase,
  hasDiagnosticConsent,
  isCloudEnabled,
} from '../lib/cloud/index.ts'
import {
  canUploadDiagnosticsToHost,
  isExperienceImproveEnabled,
} from '../lib/cloud/serviceProfile.ts'
import { useT } from '../lib/i18n/react'
import type { ChatMessage } from '../types'
import type { SessionDiagnostics } from '../lib/llm/sessionDiagnostics'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

export interface DiagnosticExportContext {
  appFilterId?: string
  app?: {
    id: string
    name: string
    entry?: string
    description?: string
  }
  messages?: ChatMessage[]
  sessionDiagnostics?: SessionDiagnostics | null
}

interface Props {
  context?: DiagnosticExportContext
  onClose: () => void
  onDone?: (message: string) => void
  onError?: (message: string) => void
}

function ToggleChip(props: {
  label: string
  pressed: boolean
  onToggle: () => void
  hint?: string
}) {
  return (
    <button
      type="button"
      className={`studio-tab${props.pressed ? ' is-active' : ''}`}
      aria-pressed={props.pressed}
      onClick={props.onToggle}
      title={props.hint}
    >
      {props.label}
    </button>
  )
}

export function DiagnosticExportModal({
  context,
  onClose,
  onDone,
  onError,
}: Props) {
  const t = useT()
  const [includeAppMeta, setIncludeAppMeta] = useState(false)
  const [includeTranscript, setIncludeTranscript] = useState(false)
  const [includeGatewayNote, setIncludeGatewayNote] = useState(false)
  const [busy, setBusy] = useState(false)

  const experienceOn = isExperienceImproveEnabled()
  const pocketOk =
    Boolean(getBuiltInFeedbackUrl() || getCloudApiBase()) &&
    canUploadDiagnosticsToHost() &&
    isCloudEnabled() &&
    hasDiagnosticConsent()

  const buildPack = (issueScope: 'all' | 'pending' = 'all') =>
    buildDiagnosticPack({
      appFilterId: context?.appFilterId,
      app: context?.app,
      messages: context?.messages,
      includeAppMeta: includeAppMeta && Boolean(context?.app),
      includeTranscript: includeTranscript && Boolean(context?.messages?.length),
      sessionDiagnostics: context?.sessionDiagnostics,
      includeGatewayAuditPlaceholder: includeGatewayNote,
      issueScope,
    })

  const exportLocal = async () => {
    setBusy(true)
    try {
      const text = serializeDiagnosticPack(buildPack())
      const name = `pocket-diagnostic-${new Date().toISOString().slice(0, 10)}.json`
      try {
        await shareTextFile({
          name,
          mimeType: 'application/json',
          text,
          title: t('settings.diagnosticExport.shareTitle'),
        })
      } catch {
        downloadText(name, text)
      }
      onDone?.(t('settings.diagnosticExport.msg.exported'))
      onClose()
    } catch (err) {
      onError?.(recordAndSoftMessage(err, { tags: ['DiagnosticExportModal'] }))
    } finally {
      setBusy(false)
    }
  }

  const sendPocket = async () => {
    if (!experienceOn || !canUploadDiagnosticsToHost()) {
      onError?.(t('settings.diagnosticExport.err.officialOff'))
      return
    }
    if (!pocketOk) {
      onError?.(t('settings.diagnosticExport.err.officialUnauthorized'))
      return
    }
    setBusy(true)
    try {
      const pack = buildPack('pending')
      if (pack.issues.length === 0) {
        onDone?.(t('settings.diagnosticExport.msg.nothingNew'))
        onClose()
        return
      }
      const submitted = await cloudSubmitDiagnostic(pack)
      markIssuesUploaded(pack.issues)
      try {
        const { recordCloudUpload } = await import(
          '../lib/diagnostics/cloudUploadLedger.ts'
        )
        recordCloudUpload({
          channel: 'diagnostic_manual',
          cloudId: submitted?.id,
          categories: ['errors', 'diagnostic'],
          summary: t('settings.diagnosticExport.msg.officialSent'),
          fingerprint: `${pack.issues.length}:${pack.issues[0]?.id || ''}`,
        })
      } catch {
        /* ledger optional */
      }
      onDone?.(t('settings.diagnosticExport.msg.officialSent'))
      onClose()
    } catch (err) {
      const msg =
        err instanceof CloudApiError || err instanceof Error
          ? err.message
          : String(err)
      onError?.(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={t('settings.diagnosticExport.title')}
      className="diagnostic-export-modal"
      busy={busy}
      onCancel={onClose}
      actions={
        <>
          <Button onClick={() => void exportLocal()} loading={busy}>
            {t('settings.diagnosticExport.exportLocal')}
          </Button>
          {pocketOk ? (
            <Button
              variant="primary"
              onClick={() => void sendPocket()}
              loading={busy}
            >
              {t('settings.diagnosticExport.sendOfficial')}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="diagnostic-export-body">
        <p className="field-hint">{t('settings.diagnosticExport.hint')}</p>
        <div className="theme-switcher">
          <ToggleChip
            label={t('settings.diagnosticExport.chip.appMeta')}
            pressed={includeAppMeta}
            onToggle={() => setIncludeAppMeta((v) => !v)}
            hint={t('settings.diagnosticExport.chip.appMeta.hint')}
          />
          <ToggleChip
            label={t('settings.diagnosticExport.chip.transcript')}
            pressed={includeTranscript}
            onToggle={() => setIncludeTranscript((v) => !v)}
            hint={t('settings.diagnosticExport.chip.transcript.hint')}
          />
          <ToggleChip
            label={t('settings.diagnosticExport.chip.gatewayNote')}
            pressed={includeGatewayNote}
            onToggle={() => setIncludeGatewayNote((v) => !v)}
            hint={t('settings.diagnosticExport.chip.gatewayNote.hint')}
          />
        </div>
      </div>
    </Modal>
  )
}
