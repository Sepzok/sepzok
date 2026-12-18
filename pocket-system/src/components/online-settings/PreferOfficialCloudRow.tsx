import { useState, useSyncExternalStore } from 'react'
import { IntlDevSetupChoice } from './IntlDevSetupChoice'
import { QuotaTopUpSheet } from '../QuotaTopUpSheet'
import { SettingsGroup } from '../SettingsGroup'
import { AiSettingsRow } from '../ai-settings/AiSettingsRow'
import { isCloudBuild, getCloudSessionToken, subscribeCloudSession } from '../../lib/cloud/index.ts'
import { isByokShippingAllowed, isByokUiEnabled, setByokUiEnabled } from '../../lib/cloud/byokUi.ts'
import { readPointsGate, subscribePointsGate } from '../../lib/cloud/pointsGate.ts'
import { formatPointCount } from '../../lib/formatPointCount.ts'
import { listRegisteredAiSources, type OpenSettingsPage } from '../../lib/capability/contributions.ts'
import { loadSettings } from '../../lib/settings.ts'
import { isByokHttpProvider } from '../../lib/llm/aiProviders.ts'
import { availableAiSources, primaryConnection } from '../../lib/llm/aiSettingsModels.ts'
import { loadOnDeviceLlmPrefs } from '../../lib/llm/ondevice/prefs.ts'
import { liveIntlLocaleHoldInput } from '../../lib/intlSetup/gate.ts'
import {
  intlFullAndroidTopSlot,
  readInjectedDistribution,
  subscribeInjectedDistribution,
} from '../../lib/intlSetup/watch.ts'
import { domesticPayAvailable } from '../../lib/billing/domesticPay.ts'
import { openSubscribe } from '../../lib/billing/subscribeEntry.ts'
import { recordAndKeepMessage } from '../../lib/diagnostics/userFacingError.ts'
import { useT } from '../../lib/i18n/react'

/** PreferOfficialCloudChoice stays in first-run gates. Browsing services never changes priority. */
export function PreferOfficialCloudRow({ onNavigate }: { onNavigate: OpenSettingsPage }) {
  useSyncExternalStore(subscribeInjectedDistribution, readInjectedDistribution, () => null)
  const intlSlot = intlFullAndroidTopSlot(liveIntlLocaleHoldInput())
  return (
    <>
      <AiServices onNavigate={onNavigate} />
      {intlSlot !== 'absent' ? (
        <IntlDevSetupChoice onNavigate={onNavigate} reserved={intlSlot === 'reserved'} />
      ) : null}
    </>
  )
}

function AiServices({ onNavigate }: { onNavigate: OpenSettingsPage }) {
  const t = useT()
  const signedIn = useSyncExternalStore(subscribeCloudSession, () => Boolean(getCloudSessionToken()))
  const gate = useSyncExternalStore(subscribePointsGate, () => readPointsGate('chat'))
  const [pointsOpen, setPointsOpen] = useState(false)
  const [subNote, setSubNote] = useState('')
  const registered = listRegisteredAiSources()
  const sources = availableAiSources(registered)
  const official = isCloudBuild() && sources.some((s) => s.kind === 'pocket_official')
  const local = sources.some((s) => s.kind === 'ondevice')
  const settings = loadSettings()
  const connection = isByokShippingAllowed() && registered.some((s) => s.kind === 'byok')
    ? primaryConnection(settings) : undefined
  if (!official && !local && !connection) return null
  const count = settings.providers.filter((p) => isByokHttpProvider(p) && p.apiKey?.trim() && p.baseUrl?.trim()).length
  const installed = loadOnDeviceLlmPrefs().installedModelIds.length
  const quota = !signedIn ? t('settings.online.preferCloud.officialLogin')
    : gate.state === 'exhausted' ? t('settings.online.preferCloud.quotaExhausted')
    : gate.remaining === null ? t('settings.online.preferCloud.officialQuota')
    : t('settings.cloud.account.pointsLeft', { remaining: formatPointCount(gate.remaining) })
  return (
    <>
      <SettingsGroup title={t('settings.ai.hub.services')}>
        {official ? (
          <AiSettingsRow
            icon="official" title={t('settings.online.preferCloud.official')}
            value={quota} action={!signedIn || gate.state === 'exhausted'}
            testId="prefer-cloud-official-primary"
            onClick={() => signedIn ? setPointsOpen(true) : onNavigate('online-account')}
          />
        ) : null}
        {connection ? (
          <AiSettingsRow
            icon="byok" title={t('settings.ai.channel.byok')}
            value={!isByokUiEnabled() ? t('settings.common.enable')
              : count ? t('settings.ai.hub.providerCount', { count })
              : t('settings.ai.dialogueModel.setupByok')}
            action={!count || !isByokUiEnabled()}
            testId="prefer-cloud-own-byok"
            onClick={() => {
              if (!isByokUiEnabled()) setByokUiEnabled(true)
              onNavigate('ai-provider', { providerId: connection.id })
            }}
          />
        ) : null}
        {local ? (
          <AiSettingsRow
            icon="ondevice" title={t('settings.page.ai.ondevice')}
            value={installed ? t('settings.ai.hub.installedCount', { count: installed }) : t('settings.ai.hub.download')}
            action={!installed} testId="prefer-cloud-own-ondevice"
            onClick={() => onNavigate('speech')}
          />
        ) : null}
        {official && signedIn && domesticPayAvailable() ? (
          <AiSettingsRow
            icon="subscribe" title={t('settings.online.preferCloud.officialSubscribe')}
            value="" testId="prefer-cloud-official-subscribe"
            onClick={() => {
              setSubNote('')
              void openSubscribe().then((out) => {
                if (out.kind === 'failed') {
                  setSubNote(recordAndKeepMessage(out.error, t('settings.cloud.account.domesticSubscribeFail')))
                }
              })
            }}
          />
        ) : null}
      </SettingsGroup>
      {subNote ? <p className="prefer-cloud-status" role="status">{subNote}</p> : null}
      {pointsOpen ? (
        <QuotaTopUpSheet
          appId={null}
          lastSpend={null}
          onGoSettings={(section) => {
            setPointsOpen(false)
            void import('../../lib/settingsNav.ts').then(({ isSettingsPage }) => {
              if (isSettingsPage(section)) onNavigate(section)
            })
          }}
          onClose={() => setPointsOpen(false)}
        />
      ) : null}
    </>
  )
}
