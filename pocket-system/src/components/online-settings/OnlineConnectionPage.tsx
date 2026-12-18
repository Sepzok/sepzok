import { useMemo, useState } from 'react'
import { Modal } from '../Modal'
import { SettingsChoicePage } from '../SettingsChoicePage'
import { useT } from '../../lib/i18n/react'
import { cloudLogout, setCloudEnabled } from '../../lib/cloud/index.ts'
import { applyWorkspaceAfterLogout } from '../../lib/workspace/switch.ts'
import { listSignedInBackendIds } from '../../lib/cloud/backendSessions.ts'
import { isByokShippingAllowed } from '../../lib/cloud/byokUi.ts'
import {
  getServiceProfile,
  loadServiceState,
  officialBackendId,
  setExperienceImproveEnabled,
  setServiceProfile,
  type ServiceProfile,
} from '../../lib/cloud/serviceProfile.ts'

export function OnlineConnectionPage({
  onMessage,
}: {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const [profile, setProfileState] = useState<ServiceProfile>(() =>
    getServiceProfile(),
  )
  const [pending, setPending] = useState<ServiceProfile | null>(null)
  const [signed, setSigned] = useState(() => new Set(listSignedInBackendIds()))
  const allowOffline = isByokShippingAllowed()

  const refreshLocal = () => {
    const s = loadServiceState()
    setProfileState(s.profile === 'selfhost' ? 'official' : s.profile)
    setSigned(new Set(listSignedInBackendIds()))
  }

  const applyProfile = async (next: ServiceProfile) => {
    if (next === profile) return
    setServiceProfile(next, {
      clearSession: next === 'offline',
    })
    if (next === 'offline') {
      setExperienceImproveEnabled(false)
      void cloudLogout().catch(() => undefined)
      void applyWorkspaceAfterLogout()
      setCloudEnabled(false)
    }
    refreshLocal()
    setPending(null)
    onMessage?.(t('settings.online.profileChanged', { profile: next }))
  }

  const requestProfile = (next: ServiceProfile) => {
    if (next === profile) return
    if (next === 'offline' && !allowOffline) return
    if (next === 'selfhost') return
    if (profile === 'official' && next !== 'official') {
      setPending(next)
      return
    }
    void applyProfile(next)
  }

  const officialIn = signed.has(officialBackendId())
  const profileItems = useMemo(() => {
    const items: { id: ServiceProfile; label: string; hint?: string }[] = [
      {
        id: 'official',
        label: t('settings.online.profile.official'),
        hint: officialIn
          ? t('settings.online.backend.officialIn')
          : t('settings.online.backend.officialOut'),
      },
    ]
    if (allowOffline) {
      items.push({
        id: 'offline',
        label: t('settings.online.profile.offline'),
      })
    }
    return items
  }, [allowOffline, officialIn, t])

  const shownProfile: ServiceProfile =
    profile === 'selfhost' ? 'official' : profile

  return (
    <div className="settings-stack">
      <SettingsChoicePage
        value={shownProfile}
        items={profileItems}
        onChange={(id) => requestProfile(id as 'official' | 'offline')}
      />
      {pending ? (
        <Modal
          title={t('chrome.common.confirm')}
          confirmLabel={t('chrome.common.confirm')}
          onConfirm={() => void applyProfile(pending)}
          onCancel={() => setPending(null)}
        >
          <p>{t('settings.online.confirmLeaveOfficial')}</p>
        </Modal>
      ) : null}
    </div>
  )
}
