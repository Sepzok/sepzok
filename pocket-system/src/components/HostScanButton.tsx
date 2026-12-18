import { useState } from 'react'
import { HostToast } from './HostToast'
import { ScanQrIcon } from './icons'
import { useT } from '../lib/i18n/react'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'

interface Props {
  onScan: () => Promise<void>
  disabled?: boolean
  className?: string
}

export function HostScanButton({
  onScan,
  disabled = false,
  className = '',
}: Props) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async () => {
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try {
      await onScan()
    } catch (err) {
      setError(
        recordAndKeepMessage(err, t('chrome.home.scanUnknown'), {
          kind: 'host',
          tags: ['home', 'scan'],
        }),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className={`library-search-toggle${className ? ` ${className}` : ''}`}
        aria-label={t('chrome.home.scan')}
        disabled={busy || disabled}
        onClick={() => void run()}
      >
        <ScanQrIcon />
      </button>
      {error ? (
        <HostToast message={error} tone="error" onDismiss={() => setError('')} />
      ) : null}
    </>
  )
}
