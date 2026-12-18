import { useCallback, useEffect, useState } from 'react'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { useT } from '../lib/i18n/react'
import {
  callOnDeviceMemoryRpc,
  canUseOnDeviceMemoryBridge,
  ONDEVICE_MEMORY_STATUS_EVENT,
  readOnDeviceMemoryStatus,
  type OnDeviceMemoryStatus,
} from '../lib/ondevice/memory.ts'
import {
  loadOnDeviceMemoryPrefs,
  ONDEVICE_MEMORY_CHANGE_EVENT,
  saveOnDeviceMemoryPrefs,
} from '../lib/ondevice/memoryPrefs.ts'
import { getOnDeviceImagePack } from '../lib/image/ondevice/catalog.ts'
import { getSpeechPack } from '../lib/speech/speechBridge.generated.ts'
import { OnDeviceRuntimeLogPanel } from './OnDeviceRuntimeLogPanel'
import { SettingsGroup } from './SettingsGroup'
import { SettingsToggleRow } from './SettingsToggleRow'

function formatMb(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '—'
  return String(Math.round(value))
}

function loadedLabel(id: string, t: (key: string, vars?: Record<string, string>) => string): string {
  if (!id) return t('settings.ondeviceMemory.notLoaded')
  if (getSpeechPack(id)) return t(`settings.speech.pack.${id}.title`)
  if (getOnDeviceImagePack(id)) return t('settings.page.ai.ondeviceImage')
  return id
}

export function OnDeviceMemoryPanel() {
  const t = useT()
  const fail = (err: unknown, fallback: string) =>
    recordAndKeepMessage(err, fallback, { kind: 'host', tags: ['settings', 'ondevice'] })
  const android =
    canUseOnDeviceMemoryBridge() &&
    callOnDeviceMemoryRpc('status').body.available === true
  const [prefs, setPrefs] = useState(loadOnDeviceMemoryPrefs)
  const [status, setStatus] = useState<OnDeviceMemoryStatus | null>(null)
  const [error, setError] = useState('')

  const refreshStatus = useCallback(() => {
    if (!canUseOnDeviceMemoryBridge()) {
      setStatus(null)
      return
    }
    setStatus(readOnDeviceMemoryStatus())
  }, [])

  useEffect(() => {
    refreshStatus()
    const onPref = () => setPrefs(loadOnDeviceMemoryPrefs())
    const onStatus = () => refreshStatus()
    window.addEventListener(ONDEVICE_MEMORY_CHANGE_EVENT, onPref)
    window.addEventListener(ONDEVICE_MEMORY_STATUS_EVENT, onStatus)
    return () => {
      window.removeEventListener(ONDEVICE_MEMORY_CHANGE_EVENT, onPref)
      window.removeEventListener(ONDEVICE_MEMORY_STATUS_EVENT, onStatus)
    }
  }, [refreshStatus])

  const patchPrefs = (next: Partial<typeof prefs>) => {
    setError('')
    try {
      const merged = saveOnDeviceMemoryPrefs(next)
      setPrefs(merged)
    } catch (err) {
      setError(fail(err, t('settings.ondeviceMemory.actionFailed')))
    }
  }

  return (
    <div className="settings-groups">
      {error ? <p className="settings-error">{error}</p> : null}

      {android && status ? (
        <SettingsGroup
          title={t('settings.ondeviceMemory.status')}
          footer={t('settings.ondeviceMemory.statusHint')}
        >
          <div className="settings-status-block">
            <span className="settings-section-title">
              {t('settings.ondeviceMemory.availRam', {
                avail: formatMb(status.availMb),
                total: formatMb(status.totalRamMb),
              })}
            </span>
            {status.processPssMb >= 0 ? (
              <span className="settings-section-preview">
                {t('settings.ondeviceMemory.processRam', {
                  mb: formatMb(status.processPssMb),
                })}
              </span>
            ) : null}
          </div>
          <div className="settings-status-block">
            <span className="settings-section-title">
              {t('settings.ondeviceMemory.llmLoaded')}
            </span>
            <span className="settings-section-preview">
              {loadedLabel(status.loadedLlmModelId, t)}
            </span>
          </div>
          <div className="settings-status-block">
            <span className="settings-section-title">
              {t('settings.ondeviceMemory.asrLoaded')}
            </span>
            <span className="settings-section-preview">
              {loadedLabel(status.loadedAsrPackId, t)}
            </span>
          </div>
          <div className="settings-status-block">
            <span className="settings-section-title">
              {t('settings.ondeviceMemory.ttsLoaded')}
            </span>
            <span className="settings-section-preview">
              {loadedLabel(status.loadedTtsPackId, t)}
            </span>
          </div>
          <div className="settings-status-block">
            <span className="settings-section-title">
              {t('settings.ondeviceMemory.imageLoaded')}
            </span>
            <span className="settings-section-preview">
              {loadedLabel(status.loadedImagePackId, t)}
            </span>
          </div>
        </SettingsGroup>
      ) : null}

      <SettingsGroup title={t('settings.ondeviceMemory.auto')}>
        <SettingsToggleRow
          title={t('settings.ondeviceMemory.lazyLoadLlm')}
          hint={t('settings.ondeviceMemory.lazyLoadLlmHint')}
          checked={prefs.lazyLoadLlm}
          disabled={!android}
          onChange={(checked) => patchPrefs({ lazyLoadLlm: checked })}
        />
        <SettingsToggleRow
          title={t('settings.ondeviceMemory.autoBackground')}
          hint={t('settings.ondeviceMemory.autoBackgroundHint')}
          checked={prefs.autoUnloadOnBackground}
          disabled={!android}
          onChange={(checked) => patchPrefs({ autoUnloadOnBackground: checked })}
        />
        <SettingsToggleRow
          title={t('settings.ondeviceMemory.autoLowMemory')}
          hint={t('settings.ondeviceMemory.autoLowMemoryHint')}
          checked={prefs.autoUnloadOnLowMemory}
          disabled={!android}
          onChange={(checked) => patchPrefs({ autoUnloadOnLowMemory: checked })}
        />
      </SettingsGroup>
      <OnDeviceRuntimeLogPanel />
    </div>
  )
}
