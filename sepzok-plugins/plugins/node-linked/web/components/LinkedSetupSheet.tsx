import { useState } from 'react'
import { useT } from '../../../../src/lib/i18n/react'
import { PageBackButton } from '../../../../src/components/PageBackButton'
import {
  dismissLinkedSetup,
  settingsPageForLinkedSetup,
  type LinkedSetupOption,
} from '../intlSetup/linkedSetup.ts'
import { saveHomeScope } from '../../../../src/lib/library/homeScope.ts'
import type { SettingsPage } from '../../../../src/lib/settingsNav.ts'
import { resolveHostScanAction } from '../../../../src/lib/hostScan.ts'
import { connectScannedPeer } from '../../../../src/lib/mineBridge.ts'
import { hostScanQr, canHostScanQr } from '../../../../src/lib/runtime/hostQrScan.ts'
import { MineConnectScanCard } from '../../../../src/components/online-settings/MineConnectScanCard.tsx'
import '../../../../src/styles/intl-first-setup.css'
import '../../../../src/styles/mine-connect-scan.css'

const OPTIONS: readonly LinkedSetupOption[] = ['nearby', 'computer']

export function LinkedSetupSheet({
  onOpenSettings,
  onGoLinkedHome,
  onScannedTransfer,
  onSkip,
  onDone,
  onMessage,
}: {
  onOpenSettings: (page: SettingsPage) => void
  /** Leave create and open home 互联 for nearby discovery. */
  onGoLinkedHome?: () => void
  /** After scanning a nearby join / transfer code — parent must open receive. */
  onScannedTransfer: (joinText: string) => void
  onSkip: () => void
  onDone: () => void
  onMessage?: (msg: string) => void
}) {
  const t = useT()
  const [phase, setPhase] = useState<'pick' | LinkedSetupOption>('pick')
  const [scanBusy, setScanBusy] = useState(false)
  const [scanError, setScanError] = useState('')
  const scanAvailable = canHostScanQr()

  const beginNearbyScan = async () => {
    if (scanBusy) return
    setScanBusy(true)
    setScanError('')
    try {
      const result = await hostScanQr()
      if (result.cancelled || !result.rawValue) return
      const action = resolveHostScanAction(result.rawValue, [])
      if (action.kind === 'transfer') {
        dismissLinkedSetup()
        saveHomeScope('linked')
        onScannedTransfer(action.joinText)
        return
      }
      if (action.kind === 'mineDevice') {
        const origin = String(action.draft.origin || '').trim()
        if (!origin) {
          setScanError(t('chrome.home.scanNeedOrigin'))
          return
        }
        const out = await connectScannedPeer({ ...action.draft, origin })
        if (out.kind === 'paired' || out.kind === 'pairRequested') {
          dismissLinkedSetup()
          saveHomeScope('mine')
          onMessage?.(t('library.runStore.waitingAllow'))
          onDone()
        }
        return
      }
      setScanError(t('chrome.intlSetup.linked.scanUnsupported'))
    } catch (err) {
      setScanError(err instanceof Error ? err.message : String(err))
    } finally {
      setScanBusy(false)
    }
  }

  if (phase === 'pick') {
    return (
      <div
        className="intl-first-setup"
        role="dialog"
        aria-labelledby="linked-setup-title"
        data-testid="linked-setup-sheet"
      >
        <div className="intl-first-setup-card">
          <h1 id="linked-setup-title" className="intl-first-setup-title">
            {t('chrome.intlSetup.linkedTitle')}
          </h1>
          <div
            className="intl-first-setup-options"
            role="radiogroup"
            aria-label={t('chrome.intlSetup.linkedTitle')}
          >
            {OPTIONS.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={false}
                className="intl-first-setup-option"
                data-testid={`linked-setup-option-${id}`}
                onClick={() => setPhase(id)}
              >
                <span className="intl-first-setup-option-label">
                  {t(`chrome.intlSetup.linked.${id}`)}
                </span>
                <span className="intl-first-setup-option-hint">
                  {t(`chrome.intlSetup.linked.${id}Hint`)}
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="intl-first-setup-skip"
            data-testid="linked-setup-skip"
            onClick={() => {
              dismissLinkedSetup()
              onSkip()
            }}
          >
            {t('chrome.intlSetup.skip')}
          </button>
        </div>
      </div>
    )
  }

  const id = phase
  const settingsPage = settingsPageForLinkedSetup(id)
  return (
    <div
      className="intl-first-setup"
      role="dialog"
      aria-labelledby="linked-setup-guide-title"
      data-testid="linked-setup-guide"
    >
      <div className="intl-first-setup-card">
        <PageBackButton
          testId="linked-setup-back"
          onClick={() => setPhase('pick')}
        />
        <h1 id="linked-setup-guide-title" className="intl-first-setup-title">
          {t(`chrome.intlSetup.linked.guide.${id}.title`)}
        </h1>
        <p className="intl-dev-guide-step">
          {t(`chrome.intlSetup.linked.guide.${id}.body`)}
        </p>
        {id === 'nearby' && scanAvailable ? (
          <div className="mine-connect-scan-panel">
            <MineConnectScanCard
              busy={scanBusy}
              testId="linked-setup-scan-nearby"
              titleKey="chrome.intlSetup.linked.scanNearby"
              hintKey="chrome.intlSetup.linked.scanNearbyHint"
              onClick={() => void beginNearbyScan()}
            />
            {scanError ? <p className="field-hint">{scanError}</p> : null}
          </div>
        ) : null}
        {id === 'nearby' ? (
          <button
            type="button"
            className={
              scanAvailable ? 'intl-first-setup-skip' : 'intl-dev-setup-open'
            }
            data-testid="linked-setup-open-nearby"
            onClick={() => {
              dismissLinkedSetup()
              saveHomeScope('linked')
              if (onGoLinkedHome) onGoLinkedHome()
              else onDone()
            }}
          >
            {t('chrome.intlSetup.linked.open.nearby')}
          </button>
        ) : null}
        {settingsPage ? (
          <button
            type="button"
            className="intl-dev-setup-open"
            data-testid="linked-setup-open-settings"
            onClick={() => {
              dismissLinkedSetup()
              onOpenSettings(settingsPage)
            }}
          >
            {t('chrome.intlSetup.linked.open.computer')}
          </button>
        ) : null}
        <button
          type="button"
          className="intl-first-setup-continue"
          data-testid="linked-setup-done"
          onClick={() => {
            dismissLinkedSetup()
            onDone()
          }}
        >
          {t('chrome.intlSetup.done')}
        </button>
      </div>
    </div>
  )
}
