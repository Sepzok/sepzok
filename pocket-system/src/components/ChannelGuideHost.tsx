import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLocale, useT } from '../lib/i18n/react'
import { Modal } from './Modal'
import {
  markChannelGuideSeen,
  readLiveChannelGuide,
  type ChannelGuideKind,
} from '../lib/firstRun/channelGuide.ts'
import {
  liveIntlLocaleHoldInput,
  shouldShowIntlSetup,
} from '../lib/intlSetup/gate.ts'
import { whenBootIdleReady } from '../lib/hostDockFirst.ts'
import {
  readLegalPromptVisible,
  subscribeLegalPromptVisible,
} from '../lib/legal/legalPromptVisibility.ts'
import { isExperienceMode } from '../lib/legal/experienceMode.ts'
import { legalPackId } from '../lib/distribution/compliance.ts'

/**
 * First-entry task card. Non-blocking modal on the home idle lane.
 * Official channels go to sign-in, open channels go to BYOK settings.
 */
export function ChannelGuideHost({
  visible,
  onOpenLogin,
  onOpenByok,
}: {
  visible: boolean
  onOpenLogin: () => void
  onOpenByok: () => void
}) {
  const t = useT()
  const locale = useLocale()
  const [kind, setKind] = useState<ChannelGuideKind | null>(null)
  const [laneReady, setLaneReady] = useState(false)
  // The privacy gate blocks the first run; this optional card waits until the
  // consent dialog is gone instead of stacking on top of it.
  const gateOpen = useSyncExternalStore(
    subscribeLegalPromptVisible,
    readLegalPromptVisible,
    () => false,
  )

  useEffect(() => {
    let cancelled = false
    void whenBootIdleReady('invite_lane').then(() => {
      if (!cancelled) setLaneReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    // Declining the pack means "let me look around first": do not greet that
    // choice with a sign-in card. It comes back once consent is given.
    if (isExperienceMode()) return
    if (!visible || !laneReady || gateOpen) return
    if (kind) return
    if (shouldShowIntlSetup(liveIntlLocaleHoldInput())) return
    const resolved = readLiveChannelGuide({
      intlSetupPending: shouldShowIntlSetup(liveIntlLocaleHoldInput()),
    })
    if (resolved === 'login' && isFirstLaunchConsentPack()) {
      // Domestic packs already meet people with the consent dialog on the first
      // run. Asking for sign-in in the same breath is a second gate for a
      // feature nobody has reached yet — it waits until an account is needed.
      markChannelGuideSeen('skipped')
      return
    }
    if (resolved) {
      setKind(resolved)
    } else {
      markChannelGuideSeen('skipped')
    }
  }, [visible, laneReady, gateOpen, kind, locale])

  if (!kind || !visible || gateOpen || isExperienceMode()) return null
  const isLogin = kind === 'login'
  const close = (value: 'skipped' | 'acted') => {
    markChannelGuideSeen(value)
    setKind(null)
  }

  return (
    <Modal
      className="decision-surface"
      title={t(
        isLogin
          ? 'chrome.channelGuide.loginTitle'
          : 'chrome.channelGuide.byokTitle',
      )}
      confirmLabel={t(
        isLogin
          ? 'chrome.channelGuide.loginAction'
          : 'chrome.channelGuide.byokAction',
      )}
      cancelLabel={t('chrome.firstRun.skip')}
      lockCancelWhileBusy={false}
      onConfirm={() => {
        close('acted')
        if (isLogin) onOpenLogin()
        else onOpenByok()
      }}
      onCancel={() => close('skipped')}
    >
      <p>
        {t(
          isLogin
            ? 'chrome.channelGuide.loginBody'
            : 'chrome.channelGuide.byokBody',
        )}
      </p>
    </Modal>
  )
}

/** Packs whose first run is already gated by the legal consent dialog. */
function isFirstLaunchConsentPack(): boolean {
  return legalPackId().trim() === 'zh-CN'
}
