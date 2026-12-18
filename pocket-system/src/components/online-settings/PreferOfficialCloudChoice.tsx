import { offersOfficialLogin } from '../../lib/firstRun/aiGuidance.ts'
import { isByokHttpProviderKind } from '../../lib/llm/protocolWireRegistry.ts'
import { useEffect, useMemo, useState } from 'react'
import { SettingsGroup } from '../SettingsGroup'
import { SettingsNavRow } from '../SettingsNavRow'
import { SettingsSegmentedChoice } from '../SettingsSegmentedChoice'
import { useT } from '../../lib/i18n/react'
import { onDeviceLocalToolsEnabled } from '../../lib/distribution/mode.ts'
import { hasSavedOwnAiKey } from '../../lib/firstRun/connect.ts'
import { formatAccountLabel } from '../../lib/cloud/accountLabel.ts'
import {
  getCloudSessionToken,
  loadCachedCloudAccount,
  subscribeCloudSession,
} from '../../lib/cloud/index.ts'
import { isByokShippingAllowed } from '../../lib/cloud/byokUi.ts'
import {
  preferOfficialCloudPriority,
  setPreferOfficialCloudEnabled,
  subscribePreferOfficialCloud,
  type OfficialCloudPriority,
} from '../../lib/cloud/preferOfficialCloud.ts'
import { POCKET_OFFICIAL_PROVIDER_ID } from '../../lib/llm/aiProviders.ts'
import { loadSettings } from '../../lib/settings.ts'
import { canUseOnDeviceSetup } from '../../lib/ondevice/setupState.ts'
import { formatPointCount } from '../../lib/formatPointCount.ts'
import {
  readPointsGate,
  subscribePointsGate,
} from '../../lib/cloud/pointsGate.ts'

export type PreferCloudChoiceActions = {
  onLogin: () => void
  /** Opens the points / subscribe sheet (signed-in 「查看额度」). */
  onOpenPoints: () => void
  /** Optional direct checkout; only wire when this build can subscribe. */
  onSubscribe?: () => void
  /** Account settings page (login form / manage). Kept for callers that still need it. */
  onOpenAccount: () => void
  onOpenByok: () => void
  onOpenMine: () => void
  onOpenOnDevice?: () => void
}

function ownProviderLabel(): string {
  const settings = loadSettings()
  const keyed = (settings.providers || []).find(
    (p) =>
      p.id !== POCKET_OFFICIAL_PROVIDER_ID &&
      isByokHttpProviderKind(p.kind) &&
      Boolean(p.apiKey?.trim()),
  )
  if (!keyed) return ''
  return keyed.name?.trim() || keyed.id
}

function OfficialCloudRows({
  actions,
  signedIn,
  accountLabel,
}: {
  actions: PreferCloudChoiceActions
  signedIn: boolean
  accountLabel: string
}) {
  const t = useT()
  const [gateTick, setGateTick] = useState(0)
  useEffect(() => subscribePointsGate(() => setGateTick((n) => n + 1)), [])
  void gateTick
  const gate = readPointsGate('chat')
  const remaining = signedIn ? gate.remaining : null
  const quotaPreview = signedIn
    ? gate.state === 'exhausted'
      ? t('settings.online.preferCloud.quotaExhausted')
      : t('settings.online.preferCloud.officialStatusIn', { account: accountLabel })
    : t('settings.online.preferCloud.officialStatusOut')
  const quotaDetail =
    signedIn && remaining !== null
      ? t('settings.cloud.account.pointsLeft', {
          remaining: formatPointCount(remaining),
        })
      : undefined

  if (!signedIn) {
    return (
      <SettingsNavRow
        title={t('settings.online.preferCloud.officialLogin')}
        preview={quotaPreview}
        onClick={() => actions.onLogin()}
        testId="prefer-cloud-official-primary"
      />
    )
  }

  return (
    <>
      <SettingsNavRow
        title={t('settings.online.preferCloud.officialQuota')}
        preview={quotaPreview}
        detail={quotaDetail}
        onClick={() => actions.onOpenPoints()}
        testId="prefer-cloud-official-primary"
      />
      {actions.onSubscribe ? (
        <SettingsNavRow
          title={t('settings.online.preferCloud.officialSubscribe')}
          onClick={() => actions.onSubscribe?.()}
          testId="prefer-cloud-official-subscribe"
        />
      ) : null}
    </>
  )
}

function OwnCloudRows({
  actions,
  hasByok,
  byokName,
  offerOnDevice,
}: {
  actions: PreferCloudChoiceActions
  hasByok: boolean
  byokName: string
  offerOnDevice: boolean
}) {
  const t = useT()
  const byokPreview = hasByok
    ? t('settings.online.preferCloud.ownByokReady', {
        name: byokName || 'BYOK',
      })
    : t('settings.online.preferCloud.ownByokEmpty')
  return (
    <>
      <SettingsNavRow
        title={t('settings.online.preferCloud.ownConfigByok')}
        preview={byokPreview}
        onClick={() => actions.onOpenByok()}
        testId="prefer-cloud-own-byok"
      />
      {offerOnDevice ? (
        <SettingsNavRow
          title={t('settings.online.preferCloud.ownOnDevice')}
          onClick={() => actions.onOpenOnDevice?.()}
          testId="prefer-cloud-own-ondevice"
        />
      ) : null}
    </>
  )
}

/** Segmented 随造服务 | 自带 with status + actions (settings or gate). */
export function PreferOfficialCloudChoice({
  actions,
}: {
  actions: PreferCloudChoiceActions
}) {
  const t = useT()
  const [priority, setPriority] = useState<OfficialCloudPriority>(() =>
    preferOfficialCloudPriority(),
  )
  const [signedIn, setSignedIn] = useState(() => Boolean(getCloudSessionToken()))
  const [tick, setTick] = useState(0)

  useEffect(
    () =>
      subscribePreferOfficialCloud(() => {
        setPriority(preferOfficialCloudPriority())
        setTick((n) => n + 1)
      }),
    [],
  )
  useEffect(
    () =>
      subscribeCloudSession(() => {
        setSignedIn(Boolean(getCloudSessionToken()))
        setTick((n) => n + 1)
      }),
    [],
  )

  const accountLabel = useMemo(() => {
    void tick
    const cached = loadCachedCloudAccount()
    if (!cached) return ''
    return formatAccountLabel(cached) || t('settings.cloud.account.signedIn')
  }, [signedIn, tick, t])

  const byokName = useMemo(() => {
    void tick
    return ownProviderLabel()
  }, [tick])
  const hasByok = useMemo(() => {
    void tick
    return hasSavedOwnAiKey()
  }, [tick])
  const officialAvailable = offersOfficialLogin()
  const byokShipping = isByokShippingAllowed()
  const offerOnDevice =
    byokShipping &&
    onDeviceLocalToolsEnabled() &&
    canUseOnDeviceSetup() &&
    Boolean(actions.onOpenOnDevice)

  useEffect(() => {
    if (byokShipping || !officialAvailable) return
    setPreferOfficialCloudEnabled(true)
    setPriority('official')
  }, [byokShipping, officialAvailable])

  const select = (id: string) => {
    if (!byokShipping && id !== 'official') return
    setPreferOfficialCloudEnabled(id === 'official')
    setPriority(preferOfficialCloudPriority())
  }

  const officialPanel = (
    <OfficialCloudRows
      actions={actions}
      signedIn={signedIn}
      accountLabel={accountLabel}
    />
  )

  const ownPanel = (
    <OwnCloudRows
      actions={actions}
      hasByok={hasByok}
      byokName={byokName}
      offerOnDevice={offerOnDevice}
    />
  )

  return (
    <div className="settings-stack prefer-official-cloud-choice">
      {!officialAvailable ? (
        byokShipping ? <SettingsGroup>{ownPanel}</SettingsGroup> : null
      ) : !byokShipping ? (
        <SettingsGroup title={t('settings.online.preferCloud.official')}>
          {officialPanel}
        </SettingsGroup>
      ) : (
        <SettingsSegmentedChoice
          value={priority}
          items={[
            {
              id: 'official',
              label: t('settings.online.preferCloud.official'),
            },
            { id: 'own', label: t('settings.online.preferCloud.own') },
          ]}
          onChange={select}
        >
          <SettingsGroup>
            {priority === 'official' ? officialPanel : ownPanel}
          </SettingsGroup>
        </SettingsSegmentedChoice>
      )}
    </div>
  )
}

/** Gate footer primary label for current priority + readiness. */
export function preferCloudGateConfirmLabel(
  t: (key: string) => string,
  priority: OfficialCloudPriority = preferOfficialCloudPriority(),
): { kind: 'login' | 'continue' | 'byok'; label: string } {
  if (!offersOfficialLogin() && !isByokShippingAllowed()) {
    return { kind: 'continue', label: t('chrome.capabilitySheet.close') }
  }
  const effective =
    isByokShippingAllowed() ? priority : ('official' as OfficialCloudPriority)
  if (offersOfficialLogin() && effective === 'official') {
    if (getCloudSessionToken()) {
      return {
        kind: 'continue',
        label: t('settings.online.preferCloud.gateContinue'),
      }
    }
    return {
      kind: 'login',
      label: t('settings.online.preferCloud.gateLoginContinue'),
    }
  }
  if (hasSavedOwnAiKey()) {
    return {
      kind: 'continue',
      label: t('settings.online.preferCloud.gateContinue'),
    }
  }
  return {
    kind: 'byok',
    label: t('settings.online.preferCloud.gateConfigByok'),
  }
}