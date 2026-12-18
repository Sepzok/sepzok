import { useCallback, useEffect, useState } from 'react'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../lib/ondevice/testError.ts'
import { useT } from '../lib/i18n/react'
import {
  formatOcrEngineMb,
  OCR_ENGINE_BYTES,
  OCR_ENGINE_PACK_ID,
} from '../lib/ocr/ondevice/engine.ts'
import {
  formatOcrPackMb,
  getOcrPack,
  OCR_PACKS,
  resolveOcrPackSourceUrls,
} from '../lib/ocr/ondevice/packs.ts'
import { OCR_ONDEVICE_ZH_ID } from '../lib/ocr/ondevice/ids.ts'
import {
  canUseOnDeviceOcr,
  isOcrEnginePackId,
  listOnDeviceOcrPacksFromNative,
  readOnDeviceOcrEngineStatus,
  readOnDeviceOcrRuntimeStatus,
  recognizeOnDeviceOcr,
  subscribeOnDeviceOcrNative,
} from '../lib/ocr/ondevice/infer.ts'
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
  loadOnDeviceOcrPrefs,
  markOnDeviceOcrPackInstalled,
  ONDEVICE_OCR_CHANGE_EVENT,
} from '../lib/ocr/ondevice/prefs.ts'
import { PackSourceLinks } from './PackSourceLinks'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'

type Busy = { packId: string; received: number; total: number } | null

export function OnDeviceOcrPanel() {
  const t = useT()
  const fail = (err: unknown, fallback: string) =>
    recordAndKeepMessage(err, fallback, {
      kind: 'host',
      tags: ['settings', 'ondevice-ocr'],
      uiMessage: onDeviceTestErrorFromUnknown(err, fallback),
    })
  const android = canUseOnDeviceOcr()
  const pack = getOcrPack(OCR_ONDEVICE_ZH_ID) || OCR_PACKS[0]
  const sources = pack ? resolveOcrPackSourceUrls(pack) : { pocket: '', original: '' }
  const mb = pack ? String(formatOcrPackMb(pack.bytes)) : ''
  const [prefs, setPrefs] = useState(loadOnDeviceOcrPrefs)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  const [recognizing, setRecognizing] = useState(false)
  const [engineInstalled, setEngineInstalled] = useState(false)

  const applyRuntime = useCallback(() => {
    if (!android) {
      setEngineInstalled(false)
      return
    }
    const runtime = readOnDeviceOcrRuntimeStatus()
    setEngineInstalled(
      Boolean(runtime?.engineInstalled || readOnDeviceOcrEngineStatus()?.installed),
    )
  }, [android])

  const refresh = useCallback(() => {
    setPrefs(loadOnDeviceOcrPrefs())
    if (!android || !pack) return
    const nativeIds = listOnDeviceOcrPacksFromNative()
    if (nativeIds.includes(pack.id) && !loadOnDeviceOcrPrefs().installedPackIds.includes(pack.id)) {
      setPrefs(markOnDeviceOcrPackInstalled(pack.id))
    }
    applyRuntime()
  }, [android, pack, applyRuntime])

  useEffect(() => {
    refresh()
    const unsub = subscribeOnDeviceOcrNative((ev) => {
      if (ev.event === 'progress' && ev.packId) {
        setBusy({
          packId: ev.packId,
          received: Number(ev.received) || 0,
          total:
            Number(ev.total) ||
            (isOcrEnginePackId(ev.packId) ? OCR_ENGINE_BYTES : pack?.bytes || 0),
        })
        return
      }
      if (ev.event === 'done' && ev.packId) {
        setBusy(null)
        if (isOcrEnginePackId(ev.packId)) {
          setEngineInstalled(true)
          applyRuntime()
          return
        }
        if (pack && ev.packId === pack.id) {
          noteModuleInstalled(pack.id)
          setPrefs(loadOnDeviceOcrPrefs())
        }
        applyRuntime()
        return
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
    const onPrefs = () => setPrefs(loadOnDeviceOcrPrefs())
    window.addEventListener(ONDEVICE_OCR_CHANGE_EVENT, onPrefs)
    return () => {
      unsub()
      window.removeEventListener(ONDEVICE_OCR_CHANGE_EVENT, onPrefs)
    }
  }, [pack, refresh, t, applyRuntime])

  const installed = Boolean(pack && prefs.installedPackIds.includes(pack.id))
  const enabled = Boolean(pack && prefs.activePackId === pack.id)
  const engineMb = String(formatOcrEngineMb())
  const engineBusy = isOcrEnginePackId(busy?.packId)
  const modelBusy = Boolean(pack && busy?.packId === pack.id)

  const onDownload = () => {
    if (!pack || !android) return
    setError('')
    try {
      setBusy({
        packId: engineInstalled ? pack.id : OCR_ENGINE_PACK_ID,
        received: 0,
        total: engineInstalled ? pack.bytes : OCR_ENGINE_BYTES,
      })
      queueOnDevicePackDownload(pack.id)
    } catch (err) {
      setBusy(null)
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onDownloadEngine = () => {
    if (!android) return
    setError('')
    try {
      setBusy({ packId: OCR_ENGINE_PACK_ID, received: 0, total: OCR_ENGINE_BYTES })
      queueOnDevicePackDownload(OCR_ENGINE_PACK_ID)
    } catch (err) {
      setBusy(null)
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onCancel = () => {
    if (!busy?.packId) return
    try {
      cancelOnDevicePackDownload(busy.packId)
    } catch (err) {
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onRemoveEngine = () => {
    setError('')
    try {
      removeOnDevicePack(OCR_ENGINE_PACK_ID)
      setEngineInstalled(false)
    } catch (err) {
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onRemove = () => {
    if (!pack) return
    setError('')
    try {
      uninstallModule(pack.id)
      setPrefs(loadOnDeviceOcrPrefs())
      setPreview('')
    } catch (err) {
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onRecognize = (source: 'album' | 'camera') => {
    setError('')
    setRecognizing(true)
    void recognizeOnDeviceOcr({ source })
      .then((out) => {
        setPreview(out.text)
      })
      .catch((err) => {
        setError(fail(err, t('settings.ondeviceOcr.recognizeFailed')))
      })
      .finally(() => setRecognizing(false))
  }

  return (
    <div className="settings-stack">
      {error ? <p className="field-error">{error}</p> : null}
      <SettingsGroup title={t('settings.ondeviceOcr.engine')}>
        {android && engineInstalled ? (
          <div className="settings-status-block">
            <span className="settings-section-title">
              {t('settings.ondeviceOcr.engineInstalled')}
            </span>
          </div>
        ) : android ? (
          <SettingsActionRow
            title={t('settings.ondeviceOcr.engineDownloadMb', { mb: engineMb })}
            preview={
              engineBusy
                ? `${t('settings.ondeviceOcr.engineDownloading')} ${
                    busy && busy.total > 0
                      ? `${Math.min(99, Math.round((busy.received / busy.total) * 100))}%`
                      : ''
                  }`
                : t('settings.ondeviceOcr.enginePending', { mb: engineMb })
            }
            busy={engineBusy}
            onClick={onDownloadEngine}
          />
        ) : (
          <p className="settings-section-preview">{t('settings.ondeviceOcr.needInstalled')}</p>
        )}
        {android && engineBusy ? (
          <SettingsActionRow
            title={t('settings.ondeviceOcr.cancelDownload')}
            onClick={onCancel}
          />
        ) : null}
      </SettingsGroup>
      {android ? (
      <SettingsGroup title={t('settings.ondeviceOcr.model')}>
        {pack && !installed ? (
          <SettingsActionRow
            title={t('settings.ondevice.download', { mb })}
            preview={
              modelBusy && busy
                ? t('settings.ondeviceOcr.downloading', {
                    mb: String(formatOcrPackMb(busy.received)),
                    total: String(formatOcrPackMb(busy.total || pack.bytes)),
                  })
                : engineBusy
                  ? t('settings.ondeviceOcr.engineDownloading')
                  : undefined
            }
            busy={modelBusy || engineBusy}
            onClick={onDownload}
          />
        ) : null}
        {modelBusy ? (
          <SettingsActionRow
            title={t('settings.ondeviceOcr.cancelDownload')}
            onClick={onCancel}
          />
        ) : null}
        {installed && pack && enabled ? (
          <>
            <SettingsActionRow
              title={t('settings.ondeviceOcr.tryAlbum')}
              busy={recognizing}
              onClick={() => onRecognize('album')}
            />
            <SettingsActionRow
              title={t('settings.ondeviceOcr.tryCamera')}
              busy={recognizing}
              onClick={() => onRecognize('camera')}
            />
            {preview ? <p className="settings-section-preview">{preview}</p> : null}
          </>
        ) : null}
      </SettingsGroup>
      ) : null}
      {android && (engineInstalled || (installed && pack)) ? (
        <SettingsGroup>
          {installed && pack ? (
            <SettingsActionRow
              title={t('settings.ondeviceOcr.remove')}
              danger
              onClick={onRemove}
            />
          ) : null}
          {engineInstalled ? (
            <SettingsActionRow
              title={t('settings.ondeviceOcr.engineRemove')}
              danger
              onClick={onRemoveEngine}
            />
          ) : null}
        </SettingsGroup>
      ) : null}
      <PackSourceLinks pocket={sources.pocket} original={sources.original} />
    </div>
  )
}
