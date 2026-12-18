import { createElement, useEffect, useState, type ReactElement } from 'react'
import { HostToast } from '../../../src/components/HostToast.tsx'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsToggleRow } from '../../../src/components/SettingsToggleRow'
import { recordAndSoftMessage } from '../../../src/lib/diagnostics/userFacingError.ts'
import { useT } from '../../../src/lib/i18n/react'
import {
  fetchReplicaStatus,
  isOpenAppReplicaAvailable,
  setReplicaDiscoverChannels,
  type ReplicaStatus,
} from '../../../src/lib/replicaBridge.ts'
import { discoverModeI18nKey } from './discoverMode.ts'
import {
  discoverChannelOn,
  discoverChannelsAfterToggle,
  type DiscoverChannelKey,
} from './discoverChannelsToggle.ts'

/** Body of the plugin section `plugin:node-nearby` in the 设备与互联 hub. */
export function NodeNearbySettingsPage(): ReactElement {
  const t = useT()
  const available = isOpenAppReplicaAvailable()
  const [status, setStatus] = useState<ReplicaStatus | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!available) return
    let gone = false
    const load = async () => {
      try {
        const next = await fetchReplicaStatus()
        if (!gone) setStatus(next)
      } catch (err) {
        if (!gone) setError(recordAndSoftMessage(err, { tags: ['node-nearby', 'settings'] }))
      }
    }
    void load()
    return () => {
      gone = true
    }
  }, [available])

  const toggle = async (channel: DiscoverChannelKey, next: boolean) => {
    const channels = discoverChannelsAfterToggle(status?.discoverChannels, channel, next)
    try {
      const updated = await setReplicaDiscoverChannels(channels)
      setError('')
      setStatus(updated)
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['node-nearby', 'settings'] }))
    }
  }

  const modeKey = discoverModeI18nKey(status?.discoverMode)
  const toast = createElement(HostToast, {
    message: error,
    tone: 'error',
    onDismiss: () => setError(''),
  })

  if (!available) {
    return createElement(
      'div',
      { className: 'settings-stack', 'data-testid': 'settings-plugin-node-nearby' },
      createElement(
        'div',
        { className: 'settings-page-intro' },
        createElement(
          'p',
          { className: 'settings-error' },
          t('settings.node.nearby.unavailable'),
        ),
      ),
    )
  }

  return createElement(
    'div',
    { className: 'settings-stack', 'data-testid': 'settings-plugin-node-nearby' },
    toast,
    status
      ? createElement(
          SettingsGroup,
          {
            footer:
              modeKey != null
                ? createElement(
                    'span',
                    { 'data-testid': 'node-nearby-discover-mode' },
                    t(modeKey),
                  )
                : undefined,
          },
          createElement(SettingsToggleRow, {
            testId: 'node-nearby-discover-ble',
            title: t('settings.node.nearby.ble'),
            checked: discoverChannelOn(status.discoverChannels, 'ble'),
            onChange: (next: boolean) => void toggle('ble', next),
          }),
          createElement(SettingsToggleRow, {
            testId: 'node-nearby-discover-lan',
            title: t('settings.node.nearby.lan'),
            checked: discoverChannelOn(status.discoverChannels, 'lan'),
            onChange: (next: boolean) => void toggle('lan', next),
          }),
        )
      : null,
  )
}
