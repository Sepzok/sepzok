import { useSyncExternalStore } from 'react'
import { isAndroidShell } from '../lib/a2hs.ts'
import {
  readHostWebViewCompat,
  subscribeHostWebViewCompat,
  type HostWebViewCompatReport,
} from '../lib/hostWebViewCompat.ts'
import { useT } from '../lib/i18n/react'
import { Notice } from './Notice'

function snapshot(): HostWebViewCompatReport {
  return readHostWebViewCompat()
}

/**
 * Short compat status for installed Android.
 * - below Chromium 97: warning on settings root and about.
 * - flat glass: one weak line on about only (no banner on settings root).
 * Capable hosts stay silent. One-line copy only — no update how-tos.
 */
export function HostCompatNotice({
  surface,
}: {
  surface: 'settings-root' | 'about'
}) {
  const t = useT()
  const report = useSyncExternalStore(
    subscribeHostWebViewCompat,
    snapshot,
    snapshot,
  )

  if (!isAndroidShell()) return null
  if (!report.tip) return null

  if (report.tip === 'below') {
    return (
      <div data-testid="host-compat-notice-below" className="host-compat-notice">
        <Notice tone="warn" flush>
          {t('settings.compat.below')}
        </Notice>
      </div>
    )
  }

  if (surface !== 'about') return null

  return (
    <p data-testid="host-compat-notice-glass" className="host-compat-note">
      {t('settings.compat.glassFlat')}
    </p>
  )
}
