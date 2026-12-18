import { ScanQrIcon } from '../icons'
import { useT } from '../../lib/i18n/react'
import '../../styles/mine-connect-scan.css'

/** Hero scan CTA for My service connect (pairing genre — not a settings row). */
export function MineConnectScanCard({
  busy = false,
  disabled = false,
  testId = 'online.mine.scan',
  titleKey = 'settings.online.selfhost.scanTitle',
  hintKey = 'settings.online.selfhost.scanHint',
  onClick,
}: {
  busy?: boolean
  disabled?: boolean
  testId?: string
  titleKey?: string
  hintKey?: string
  onClick: () => void
}) {
  const t = useT()
  return (
    <button
      type="button"
      className="mine-connect-scan-card"
      data-testid={testId}
      disabled={busy || disabled}
      onClick={onClick}
    >
      <span className="mine-connect-scan-frame" aria-hidden>
        <ScanQrIcon size={28} />
      </span>
      <span className="mine-connect-scan-title">{t(titleKey)}</span>
      <span className="mine-connect-scan-hint">{t(hintKey)}</span>
    </button>
  )
}
