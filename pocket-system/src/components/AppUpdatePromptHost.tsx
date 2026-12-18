import { useEffect, useRef, useState } from 'react'
import { Modal } from './Modal'
import { useT } from '../lib/i18n/react'
import {
  cancelAppUpdate,
  dismissAppUpdatePrompt,
  downloadAndInstallAppUpdate,
  getLocalShellVersion,
  loadAppUpdateManifestUrl,
  requestShellInstallPermission,
  AppUpdateError,
  subscribeAppUpdateEvents,
  subscribeAppUpdatePrompt,
  type AppUpdatePhase,
  type AppUpdatePromptPayload,
} from '../lib/appUpdate/index.ts'

function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export function AppUpdatePromptHost() {
  const t = useT()
  const [payload, setPayload] = useState<AppUpdatePromptPayload | null>(null)
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState<AppUpdatePhase>('idle')
  const [bytesReceived, setBytesReceived] = useState(0)
  const [totalBytes, setTotalBytes] = useState(-1)
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  /** Bumped on dismiss/cancel so in-flight onDownload aborts after awaits. */
  const sessionRef = useRef(0)

  useEffect(() => {
    return subscribeAppUpdatePrompt((next) => {
      setPayload(next)
      if (next) {
        sessionRef.current += 1
        setBusy(false)
        setPhase(next.result.phase)
        setBytesReceived(0)
        setTotalBytes(-1)
        setStatusMsg('')
        setErrorMsg('')
      }
    })
  }, [])

  useEffect(() => {
    if (!payload) return
    return subscribeAppUpdateEvents((ev) => {
      if (typeof ev.phase === 'string') setPhase(ev.phase)
      if (typeof ev.bytesReceived === 'number') setBytesReceived(ev.bytesReceived)
      if (typeof ev.totalBytes === 'number') setTotalBytes(ev.totalBytes)
      if (ev.event === 'error' && ev.error) {
        setErrorMsg(ev.error)
        setBusy(false)
      }
      if (ev.event === 'ready' || ev.event === 'phase') {
        if (ev.phase === 'installing' || ev.phase === 'ready') {
          setStatusMsg(t('settings.update.msg.installerReady'))
          setBusy(false)
        }
      }
      if (ev.event === 'cancelled') {
        setBusy(false)
        setStatusMsg(t('settings.update.msg.cancelled'))
      }
    })
  }, [payload, t])

  if (!payload) return null

  const { kind, result } = payload
  const progressLabel =
    phase === 'downloading' || phase === 'verifying'
      ? `${formatBytes(bytesReceived)} / ${formatBytes(totalBytes)}`
      : ''
  const downloading = phase === 'downloading' || phase === 'verifying'
  const installerReady = phase === 'ready' || phase === 'installing'

  async function onDownload() {
    const session = sessionRef.current
    setBusy(true)
    setErrorMsg('')
    setStatusMsg('')
    try {
      const url = loadAppUpdateManifestUrl().trim()
      if (!url) {
        throw new AppUpdateError(
          t('settings.update.err.missingSource'),
          400,
          'missing_manifest_url',
        )
      }
      const local = await getLocalShellVersion()
      if (session !== sessionRef.current) return
      if (!local.canRequestPackageInstalls) {
        await requestShellInstallPermission()
        if (session !== sessionRef.current) return
        setStatusMsg(t('settings.update.msg.needInstallPermission'))
        setBusy(false)
        return
      }
      setPhase('downloading')
      setBytesReceived(0)
      setTotalBytes(-1)
      await downloadAndInstallAppUpdate(url)
      if (session !== sessionRef.current) {
        try {
          await cancelAppUpdate()
        } catch {
          /* ignore */
        }
      }
    } catch (err) {
      if (session !== sessionRef.current) return
      setBusy(false)
      setPhase('error')
      const code = err instanceof AppUpdateError ? err.code : undefined
      if (code === 'install_permission_required') {
        try {
          await requestShellInstallPermission()
        } catch {
          /* ignore */
        }
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('settings.update.err.downloadFailed'),
      )
    }
  }

  async function onDismissOrCancel() {
    sessionRef.current += 1
    const wasBusy = busy || downloading
    if (wasBusy) {
      try {
        await cancelAppUpdate()
      } catch {
        /* best-effort; still dismiss */
      }
      setBusy(false)
    }
    dismissAppUpdatePrompt()
  }

  const title = t('settings.page.appUpdate')

  if (kind === 'upToDate') {
    return (
      <Modal
        className="decision-surface"
        title={t('settings.update.prompt.titleUpToDate')}
        showCancel={false}
        confirmLabel={t('prompts.modal.confirm')}
        onConfirm={() => dismissAppUpdatePrompt()}
        onCancel={() => dismissAppUpdatePrompt()}
      >
        <p>
          {t('settings.update.msg.upToDate', { name: result.versionName })}
        </p>
      </Modal>
    )
  }

  const versionLine =
    result.updateReason === 'revoked'
      ? t('settings.update.msg.updateRevoked', { name: result.versionName })
      : result.updateReason === 'minVersion'
        ? t('settings.update.msg.updateRequired', { name: result.versionName })
        : result.force
          ? t('settings.update.msg.updateAvailableForce', {
              name: result.versionName,
            })
          : t('settings.update.msg.updateAvailable', {
              name: result.versionName,
            })

  if (installerReady) {
    return (
      <Modal
        className="decision-surface"
        title={title}
        showCancel={false}
        confirmLabel={t('prompts.modal.confirm')}
        onConfirm={() => dismissAppUpdatePrompt()}
        onCancel={() => dismissAppUpdatePrompt()}
      >
        <p>{versionLine}</p>
        <p>{statusMsg || t('settings.update.msg.installerReady')}</p>
      </Modal>
    )
  }

  return (
    <Modal
      className="decision-surface"
      title={title}
      confirmLabel={t('settings.update.downloadInstall')}
      cancelLabel={
        downloading || busy
          ? t('settings.update.cancel')
          : t('settings.update.prompt.later')
      }
      busy={busy}
      lockCancelWhileBusy={false}
      onConfirm={() => {
        if (!busy) void onDownload()
      }}
      onCancel={() => void onDismissOrCancel()}
    >
      <p>{versionLine}</p>
      {result.notes ? (
        <p style={{ whiteSpace: 'pre-wrap' }}>{result.notes}</p>
      ) : null}
      {progressLabel ? (
        <p>
          {phase === 'verifying'
            ? t('settings.update.progress.verifying', {
                progress: progressLabel,
              })
            : t('settings.update.progress.downloading', {
                progress: progressLabel,
              })}
        </p>
      ) : null}
      {statusMsg ? <p>{statusMsg}</p> : null}
      {errorMsg ? <p className="field-error">{errorMsg}</p> : null}
    </Modal>
  )
}
