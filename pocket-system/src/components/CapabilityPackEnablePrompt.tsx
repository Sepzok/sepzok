import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { Notice } from './Notice'
import { useT } from '../lib/i18n/react'
import {
  bindPackEnableOpener,
  peekPackEnableRequest,
  resolvePackEnable,
  type PackEnableRequest,
} from '../lib/capability/packEnable.ts'
import {
  getHostSetupQueue,
  queueOnDevicePackDownload,
} from '../lib/ondevice/setupQueue.ts'
import {
  formatModuleListDownloadLabel,
  moduleListDownloadStatus,
} from '../lib/ondevice/moduleListStatus.ts'

export function CapabilityPackEnablePrompt({
  request,
  onClose,
}: {
  request: PackEnableRequest
  onClose: () => void
}) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')

  useEffect(() => {
    const unsub = getHostSetupQueue().subscribe((snap) => {
      const row = snap.items.find((item) => item.id === request.packId)
      if (!row) return
      if (row.phase === 'done') {
        resolvePackEnable('done')
        onClose()
        return
      }
      if (row.phase === 'error') {
        setBusy(false)
        setError(row.error || t('prompts.capabilityHeal.downloadFailed'))
        return
      }
      const label = formatModuleListDownloadLabel(
        request.packId,
        moduleListDownloadStatus(request.packId, snap),
        {
          engine: t('chrome.ondeviceSetup.engineDownloading'),
          enginePct: (pct) =>
            t('chrome.ondeviceSetup.engineDownloadingPct', { pct: String(pct) }),
          model: t('chrome.ondeviceSetup.modelDownloading'),
          modelPct: (pct) =>
            t('chrome.ondeviceSetup.modelDownloadingPct', { pct: String(pct) }),
          waiting: t('chrome.ondeviceSetup.itemWaiting'),
          loading: t('chrome.ondeviceSetup.itemLoading'),
        },
      )
      if (label) setProgress(label)
    })
    return unsub
  }, [onClose, request.packId, t])

  const cancel = () => {
    resolvePackEnable('cancelled')
    onClose()
  }

  return (
    <Modal
      className="decision-surface"
      title={t('prompts.capabilityHeal.packTitle')}
      confirmLabel={
        busy
          ? t('prompts.capabilityHeal.packBusy')
          : t('prompts.capabilityHeal.packConfirm')
      }
      busy={busy}
      lockCancelWhileBusy={false}
      confirmDisabled={busy}
      onCancel={cancel}
      onConfirm={() => {
        if (busy) return
        setBusy(true)
        setError('')
        queueOnDevicePackDownload(request.packId)
      }}
    >
      <p>{t('prompts.capabilityHeal.packBody')}</p>
      {progress ? <p>{progress}</p> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Modal>
  )
}

export function CapabilityPackEnableHost() {
  const [req, setReq] = useState<PackEnableRequest | null>(null)
  useEffect(() => {
    bindPackEnableOpener((next) => setReq(next))
    const pending = peekPackEnableRequest()
    if (pending) setReq(pending)
    return () => bindPackEnableOpener(null)
  }, [])
  if (!req) return null
  return (
    <CapabilityPackEnablePrompt request={req} onClose={() => setReq(null)} />
  )
}
