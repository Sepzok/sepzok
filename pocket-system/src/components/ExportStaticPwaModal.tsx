import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'
import { getApp } from '../lib/db'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { useT } from '../lib/i18n/react'
import { shareBinaryFile } from '../lib/shareOutbound'
import {
  exportStaticPwa,
  type ExportStaticPwaResult,
} from '../lib/webPwa/exportStaticPwa.ts'
import type { PocketApp } from '../types'

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

function downloadZip(bytes: Uint8Array, name: string): void {
  const blob = new Blob([toArrayBuffer(bytes)], { type: 'application/zip' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function ExportStaticPwaModal({
  app,
  onClose,
  onError,
  onDone,
}: {
  app: PocketApp | null
  onClose: () => void
  onError: (message: string) => void
  onDone?: (message: string) => void
}) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ExportStaticPwaResult | null>(null)
  const [error, setError] = useState('')
  const appId = app?.id ?? ''
  const appName = app?.name ?? ''
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    if (!appId) {
      setBusy(false)
      setResult(null)
      setError('')
      return
    }
    let cancelled = false
    setBusy(true)
    setResult(null)
    setError('')
    void (async () => {
      try {
        const full = await getApp(appId)
        if (!full) throw new Error(t('errors.home.appNotFound'))
        const packed = await exportStaticPwa(full)
        if (cancelled) return
        setResult(packed)
      } catch (err) {
        if (!cancelled) {
          setError(
            recordAndSoftMessage(err, { kind: 'host', tags: ['export-web'] }),
          )
        }
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [appId, t])

  if (!app) return null

  const finishWithShare = async () => {
    if (!result) return
    try {
      await shareBinaryFile({
        name: result.fileName,
        mimeType: 'application/zip',
        bytes: toArrayBuffer(result.bytes),
        title: t('library.apps.exportWeb.title'),
      })
      onDoneRef.current?.(t('library.apps.exportWeb.done', { name: appName }))
      onCloseRef.current()
    } catch (err) {
      onError(recordAndSoftMessage(err, { kind: 'host', tags: ['export-web'] }))
    }
  }

  const finishWithSave = () => {
    if (!result) return
    downloadZip(result.bytes, result.fileName)
    onDoneRef.current?.(t('library.apps.exportWeb.done', { name: appName }))
    onCloseRef.current()
  }

  return (
    <Modal
      title={t('library.apps.exportWeb.title')}
      confirmLabel={t('library.apps.exportWeb.share')}
      cancelLabel={t('chrome.common.cancel')}
      busy={busy}
      confirmDisabled={!result || Boolean(error)}
      actions={
        result ? (
          <Button variant="ghost" onClick={finishWithSave}>
            {t('library.apps.exportWeb.save')}
          </Button>
        ) : null
      }
      onCancel={() => {
        if (busy) return
        onClose()
      }}
      onConfirm={result ? () => void finishWithShare() : undefined}
    >
      {busy ? (
        <p>{t('library.apps.exportWeb.working')}</p>
      ) : error ? (
        <p>{error}</p>
      ) : (
        <p>{t('library.apps.exportWeb.body', { name: appName })}</p>
      )}
    </Modal>
  )
}
