import { useCallback, useEffect, useState } from 'react'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../lib/ondevice/testError.ts'
import { useT } from '../lib/i18n/react'
import {
  DETECT_ONDEVICE_FACE_ID,
  DETECT_ONDEVICE_OBJECT_ID,
} from '../lib/detect/ondevice/ids.ts'
import {
  formatDetectPackMb,
  getDetectPack,
  resolveDetectPackSourceUrls,
} from '../lib/detect/ondevice/packs.ts'
import {
  canUseOnDeviceDetect,
  listOnDeviceDetectPacksFromNative,
  subscribeOnDeviceDetectNative,
} from '../lib/detect/ondevice/infer.ts'
import {
  cancelOnDevicePackDownload,
  removeOnDevicePack,
} from '../lib/ondevice/packDownload.ts'
import { queueOnDevicePackDownload } from '../lib/ondevice/setupQueue.ts'
import {
  noteModuleInstalled,
  uninstallModule,
} from '../lib/capability/modules/index.ts'
import {
  loadOnDeviceDetectPrefs,
  markOnDeviceDetectPackInstalled,
  ONDEVICE_DETECT_CHANGE_EVENT,
} from '../lib/detect/ondevice/prefs.ts'
import { PackSourceLinks } from './PackSourceLinks'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'

type Busy = { packId: string; received: number; total: number } | null

const PACK_IDS = [DETECT_ONDEVICE_FACE_ID, DETECT_ONDEVICE_OBJECT_ID] as const

export function OnDeviceDetectPanel() {
  const t = useT()
  const fail = (err: unknown, fallback: string) =>
    recordAndKeepMessage(err, fallback, {
      kind: 'host',
      tags: ['settings', 'ondevice-detect'],
      uiMessage: onDeviceTestErrorFromUnknown(err, fallback),
    })
  const android = canUseOnDeviceDetect()
  const [prefs, setPrefs] = useState(loadOnDeviceDetectPrefs)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState('')

  const refresh = useCallback(() => {
    setPrefs(loadOnDeviceDetectPrefs())
    if (!android) return
    const nativeIds = listOnDeviceDetectPacksFromNative()
    for (const id of nativeIds) {
      if (!loadOnDeviceDetectPrefs().installedPackIds.includes(id)) {
        setPrefs(markOnDeviceDetectPackInstalled(id))
      }
    }
  }, [android])

  useEffect(() => {
    refresh()
    const onChange = () => refresh()
    window.addEventListener(ONDEVICE_DETECT_CHANGE_EVENT, onChange)
    const unsub = subscribeOnDeviceDetectNative((ev) => {
      if (ev.event === 'progress' && ev.packId) {
        setBusy({
          packId: ev.packId,
          received: ev.received ?? 0,
          total: ev.total ?? 0,
        })
      }
      if (ev.event === 'done' && ev.packId) {
        noteModuleInstalled(ev.packId)
        setBusy(null)
        refresh()
      }
      if (ev.event === 'error') {
        setBusy(null)
        setError(
          fail(
            { message: ev.error, detail: ev.detail },
            t('settings.ondevice.downloadFailed'),
          ),
        )
      }
    })
    return () => {
      window.removeEventListener(ONDEVICE_DETECT_CHANGE_EVENT, onChange)
      unsub()
    }
  }, [refresh, t])

  const onPackAction = (id: string, installed: boolean, downloading: boolean) => {
    setError('')
    try {
      if (downloading) cancelOnDevicePackDownload(id)
      else if (installed) {
        removeOnDevicePack(id)
        uninstallModule(id)
        refresh()
      } else {
        queueOnDevicePackDownload(id)
      }
    } catch (err) {
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const installedIds = PACK_IDS.filter((id) => prefs.installedPackIds.includes(id))

  return (
    <>
      <SettingsGroup
        title={t('settings.ondeviceDetect.title')}
        footer={
          <>
            <p>{t('settings.ondeviceDetect.hint')}</p>
            <p>{t('settings.ondeviceDetect.engineHint')}</p>
          </>
        }
      >
        {PACK_IDS.map((id) => {
          const pack = getDetectPack(id)
          if (!pack) return null
          const sources = resolveDetectPackSourceUrls(pack)
          const installed = prefs.installedPackIds.includes(id)
          const downloading = busy?.packId === id
          const size = t('settings.ondeviceDetect.sizeHint', {
            mb: String(formatDetectPackMb(pack.bytes)),
          })
          return (
            <div key={id}>
              {installed && !downloading ? (
                <div className="settings-status-block">
                  <span className="settings-section-title">
                    {t(`settings.ondeviceDetect.pack.${id}`)}
                  </span>
                  <span className="settings-section-preview">
                    {t('settings.ondevice.engineInstalled')}
                    {' · '}
                    {size}
                  </span>
                </div>
              ) : (
                <SettingsActionRow
                  title={t(`settings.ondeviceDetect.pack.${id}`)}
                  preview={size}
                  busy={downloading}
                  busyLabel={t('settings.ondeviceDetect.cancelDownload')}
                  onClick={() => onPackAction(id, installed, downloading)}
                />
              )}
              <PackSourceLinks pocket={sources.pocket} original={sources.original} />
            </div>
          )
        })}
        {error ? <p className="settings-error">{error}</p> : null}
      </SettingsGroup>
      {installedIds.length ? (
        <SettingsGroup>
          {installedIds.map((id) => (
            <SettingsActionRow
              key={id}
              title={t('settings.ondeviceDetect.removePack', { name: t(`settings.ondeviceDetect.pack.${id}`) })}
              danger
              onClick={() => onPackAction(id, true, false)}
            />
          ))}
        </SettingsGroup>
      ) : null}
    </>
  )
}
