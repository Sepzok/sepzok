import { useCallback, useEffect, useState } from 'react'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../lib/ondevice/testError.ts'
import { useT } from '../lib/i18n/react'
import {
  formatOnDeviceImageMb,
  ONDEVICE_IMAGE_PACKS,
  resolveOnDeviceImageSourceUrls,
} from '../lib/image/ondevice/catalog.ts'
import {
  formatImageEngineMb,
  IMAGE_ENGINE_BYTES,
  IMAGE_ENGINE_PACK_ID,
} from '../lib/image/ondevice/engine.ts'
import { noteImagePackUserManaged } from '../lib/image/ondevice/autostart.ts'
import {
  canUseOnDeviceImage,
  generateOnDeviceImage,
  isImageEnginePackId,
  listOnDeviceImagePacksFromNative,
  loadOnDeviceImagePack,
  readOnDeviceImageEngineStatus,
  readOnDeviceImageRuntimeStatus,
  subscribeOnDeviceImageNative,
  unloadOnDeviceImagePack,
} from '../lib/image/ondevice/infer.ts'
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
  loadOnDeviceImagePrefs,
  markOnDeviceImagePackInstalled,
  ONDEVICE_IMAGE_CHANGE_EVENT,
} from '../lib/image/ondevice/prefs.ts'
import { emitMemoryStatusChanged } from '../lib/ondevice/memory.ts'
import {
  loadOnDeviceImageGenDraft,
  ONDEVICE_IMAGE_GEN_CFG_MAX,
  ONDEVICE_IMAGE_GEN_CFG_MIN,
  ONDEVICE_IMAGE_GEN_SEED_RANDOM,
  ONDEVICE_IMAGE_GEN_STEPS_MAX,
  ONDEVICE_IMAGE_GEN_STEPS_MIN,
  saveOnDeviceImageGenDraft,
} from '../lib/image/ondevice/genParams.ts'
import { OnDeviceRuntimeRow } from './OnDeviceRuntimeRow'
import { PackSourceLinks } from './PackSourceLinks'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsChoiceRow } from './SettingsChoiceRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsGroupItem } from './SettingsGroupItem'
import { SettingsSlider } from './SettingsSlider'

type Busy = { packId: string; received: number; total: number } | null

export function OnDeviceImagePanel() {
  const t = useT()
  const fail = (err: unknown, fallback: string) =>
    recordAndKeepMessage(err, fallback, {
      kind: 'host',
      tags: ['settings', 'ondevice-image'],
      uiMessage: onDeviceTestErrorFromUnknown(err, fallback),
    })
  const android = canUseOnDeviceImage()
  const pack = ONDEVICE_IMAGE_PACKS[0]
  const sources = pack ? resolveOnDeviceImageSourceUrls(pack) : { pocket: '', original: '' }
  const mb = pack ? String(formatOnDeviceImageMb(pack.sizeBytes)) : ''
  const [prefs, setPrefs] = useState(loadOnDeviceImagePrefs)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(loadOnDeviceImageGenDraft)
  const [previewSrc, setPreviewSrc] = useState('')
  const [progress, setProgress] = useState<{ step: number; steps: number } | null>(null)
  const [generating, setGenerating] = useState(false)
  const [loadedPackId, setLoadedPackId] = useState('')
  const [imageBusy, setImageBusy] = useState(false)
  const [loadBusy, setLoadBusy] = useState(false)
  const [engineInstalled, setEngineInstalled] = useState(false)

  const applyRuntime = useCallback(() => {
    if (!android) {
      setLoadedPackId('')
      setImageBusy(false)
      setEngineInstalled(false)
      return
    }
    const runtime = readOnDeviceImageRuntimeStatus()
    setLoadedPackId(runtime?.loadedPackId || '')
    setImageBusy(Boolean(runtime?.imageBusy))
    setEngineInstalled(
      Boolean(runtime?.engineInstalled || readOnDeviceImageEngineStatus()?.installed),
    )
    emitMemoryStatusChanged()
  }, [android])

  const refresh = useCallback(() => {
    setPrefs(loadOnDeviceImagePrefs())
    if (!android || !pack) return
    const nativeIds = listOnDeviceImagePacksFromNative()
    if (nativeIds.includes(pack.id) && !loadOnDeviceImagePrefs().installedPackIds.includes(pack.id)) {
      setPrefs(markOnDeviceImagePackInstalled(pack.id))
    }
    applyRuntime()
  }, [android, pack, applyRuntime])

  useEffect(() => {
    refresh()
    const unsub = subscribeOnDeviceImageNative((ev) => {
      if (ev.event === 'progress' && ev.packId) {
        setBusy({
          packId: ev.packId,
          received: Number(ev.received) || 0,
          total:
            Number(ev.total) ||
            (isImageEnginePackId(ev.packId) ? IMAGE_ENGINE_BYTES : pack?.sizeBytes || 0),
        })
        return
      }
      if (ev.event === 'done' && ev.packId) {
        setBusy(null)
        if (isImageEnginePackId(ev.packId)) {
          setEngineInstalled(true)
          applyRuntime()
          return
        }
        if (pack && ev.packId === pack.id) {
          noteModuleInstalled(pack.id)
          setPrefs(loadOnDeviceImagePrefs())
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
        return
      }
      if (ev.event === 'status' || ev.event === 'load') {
        applyRuntime()
      }
    })
    const onPrefs = () => setPrefs(loadOnDeviceImagePrefs())
    window.addEventListener(ONDEVICE_IMAGE_CHANGE_EVENT, onPrefs)
    return () => {
      unsub()
      window.removeEventListener(ONDEVICE_IMAGE_CHANGE_EVENT, onPrefs)
    }
  }, [pack, refresh, t, applyRuntime])

  const installed = Boolean(pack && prefs.installedPackIds.includes(pack.id))
  const enabled = Boolean(pack && prefs.activePackId === pack.id)
  const packName = t('settings.page.ai.ondeviceImage')
  const runtimeDetail = loadedPackId
    ? t(imageBusy || generating ? 'settings.ondeviceImage.runningBusy' : 'settings.ondeviceImage.running', {
        name: packName,
      })
    : t('settings.ondeviceImage.notRunning')

  const engineMb = String(formatImageEngineMb())
  const engineBusy = isImageEnginePackId(busy?.packId)
  const modelBusy = Boolean(pack && busy?.packId === pack.id)

  const onDownload = () => {
    if (!pack || !android) return
    setError('')
    try {
      setBusy({
        packId: engineInstalled ? pack.id : IMAGE_ENGINE_PACK_ID,
        received: 0,
        total: engineInstalled ? pack.sizeBytes : IMAGE_ENGINE_BYTES,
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
      setBusy({ packId: IMAGE_ENGINE_PACK_ID, received: 0, total: IMAGE_ENGINE_BYTES })
      queueOnDevicePackDownload(IMAGE_ENGINE_PACK_ID)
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
      removeOnDevicePack(IMAGE_ENGINE_PACK_ID)
      setEngineInstalled(false)
      setLoadedPackId('')
      setImageBusy(false)
      emitMemoryStatusChanged()
    } catch (err) {
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onRemove = () => {
    if (!pack) return
    setError('')
    try {
      uninstallModule(pack.id)
      noteImagePackUserManaged(pack.id)
      setPrefs(loadOnDeviceImagePrefs())
      setPreviewSrc('')
      setLoadedPackId('')
      setImageBusy(false)
      emitMemoryStatusChanged()
    } catch (err) {
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onLoad = () => {
    if (!pack || !android) return
    setError('')
    setLoadBusy(true)
    void loadOnDeviceImagePack(pack.id)
      .then((runtime) => {
        noteImagePackUserManaged(pack.id)
        setLoadedPackId(runtime.loadedPackId)
        setImageBusy(runtime.imageBusy)
        emitMemoryStatusChanged()
      })
      .catch((err) => {
        setError(fail(err, t('settings.ondevice.loadFailed')))
        applyRuntime()
      })
      .finally(() => setLoadBusy(false))
  }

  const onUnload = () => {
    if (!pack || !android) return
    setError('')
    try {
      const runtime = unloadOnDeviceImagePack(pack.id)
      noteImagePackUserManaged(pack.id)
      setLoadedPackId(runtime.loadedPackId)
      setImageBusy(runtime.imageBusy)
      emitMemoryStatusChanged()
    } catch (err) {
      setError(fail(err, t('settings.ondeviceMemory.actionFailed')))
      applyRuntime()
    }
  }

  const persistDraft = (next: typeof draft) => {
    setDraft(saveOnDeviceImageGenDraft(next))
  }

  const onGenerate = () => {
    setError('')
    setGenerating(true)
    setProgress({ step: 0, steps: draft.steps })
    window.setTimeout(() => {
      void generateOnDeviceImage({
        prompt: draft.prompt,
        negativePrompt: draft.negativePrompt,
        size: draft.size,
        steps: draft.steps,
        cfg: draft.cfg,
        seed: draft.seed,
        onStep: (step) => {
          setProgress({ step: step.step, steps: step.steps || draft.steps })
          if (step.pngBase64) setPreviewSrc(`data:image/jpeg;base64,${step.pngBase64}`)
        },
      })
        .then((out) => {
          setPreviewSrc(`data:image/png;base64,${out.pngBase64}`)
          persistDraft({ ...draft, seed: out.seed })
          applyRuntime()
        })
        .catch((err) => {
          setError(fail(err, t('settings.ondeviceImage.generateFailed')))
          applyRuntime()
        })
        .finally(() => {
          setGenerating(false)
          setProgress(null)
        })
    }, 0)
  }

  return (
    <div className="settings-stack">
      {error ? <p className="field-error">{error}</p> : null}
      <SettingsGroup title={t('settings.ondeviceImage.engine')}>
        {android && engineInstalled ? (
          <div className="settings-status-block">
            <span className="settings-section-title">
              {t('settings.ondeviceImage.engineInstalled')}
            </span>
          </div>
        ) : android ? (
          <SettingsActionRow
            title={t('settings.ondeviceImage.engineDownloadMb', { mb: engineMb })}
            preview={
              engineBusy
                ? `${t('settings.ondeviceImage.engineDownloading')} ${
                    busy && busy.total > 0
                      ? `${Math.min(99, Math.round((busy.received / busy.total) * 100))}%`
                      : ''
                  }`
                : t('settings.ondeviceImage.enginePending', { mb: engineMb })
            }
            busy={engineBusy}
            onClick={onDownloadEngine}
          />
        ) : (
          <p className="settings-section-preview">{t('settings.ondeviceImage.needInstalled')}</p>
        )}
        {android && engineBusy ? (
          <SettingsActionRow
            title={t('settings.ondeviceImage.cancelDownload')}
            onClick={onCancel}
          />
        ) : null}
      </SettingsGroup>
      {android ? (
      <SettingsGroup title={t('settings.ondeviceImage.runtime')}>
        {pack && !installed ? (
          <SettingsActionRow
            title={t('settings.ondevice.download', { mb })}
            preview={
              modelBusy && busy
                ? t('settings.ondeviceImage.downloading', {
                    mb: String(formatOnDeviceImageMb(busy.received)),
                    total: String(formatOnDeviceImageMb(busy.total || pack.sizeBytes)),
                  })
                : engineBusy
                  ? t('settings.ondeviceImage.engineDownloading')
                  : undefined
            }
            busy={modelBusy || engineBusy}
            onClick={onDownload}
          />
        ) : null}
        {modelBusy ? (
          <SettingsActionRow
            title={t('settings.ondeviceImage.cancelDownload')}
            onClick={onCancel}
          />
        ) : null}
        {installed && pack ? (
          <>
            <OnDeviceRuntimeRow
              title={runtimeDetail}
              detail=""
              busy={imageBusy || generating}
              canLoad={!loadedPackId}
              canUnload={Boolean(loadedPackId)}
              loadBusy={loadBusy}
              loadLabel={t('settings.ondevice.load')}
              loadingLabel={t('settings.ondevice.loading')}
              unloadLabel={t('settings.ondevice.unload')}
              onLoad={onLoad}
              onUnload={onUnload}
            />
            {enabled ? (
              <div className="ondevice-image-studio">
                <div className="ondevice-image-preview-frame">
                  {previewSrc ? (
                    <img
                      className="ondevice-image-preview"
                      alt={t('settings.ondeviceImage.previewAlt')}
                      src={previewSrc}
                    />
                  ) : (
                    <p className="ondevice-image-preview-empty">
                      {t('settings.ondeviceImage.previewEmpty')}
                    </p>
                  )}
                  {generating && progress ? (
                    <p className="ondevice-image-preview-step">
                      {t('settings.ondeviceImage.stepProgress', {
                        step: String(progress.step),
                        steps: String(progress.steps),
                      })}
                    </p>
                  ) : null}
                </div>
                <label className="field">
                  <span className="field-label">{t('settings.ondeviceImage.prompt')}</span>
                  <textarea
                    className="field-textarea"
                    value={draft.prompt}
                    onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
                    onBlur={() => persistDraft(draft)}
                    rows={3}
                  />
                </label>
                <label className="field">
                  <span className="field-label">{t('settings.ondeviceImage.negativePrompt')}</span>
                  <textarea
                    className="field-textarea"
                    value={draft.negativePrompt}
                    onChange={(e) => setDraft({ ...draft, negativePrompt: e.target.value })}
                    onBlur={() => persistDraft(draft)}
                    rows={2}
                  />
                </label>
                <SettingsGroupItem>
                  <SettingsSlider
                    min={ONDEVICE_IMAGE_GEN_STEPS_MIN}
                    max={ONDEVICE_IMAGE_GEN_STEPS_MAX}
                    step={1}
                    value={draft.steps}
                    label={t('settings.ondeviceImage.steps', { value: String(draft.steps) })}
                    onChange={(steps) => setDraft({ ...draft, steps })}
                    onCommit={(steps) => persistDraft({ ...draft, steps })}
                  />
                  <SettingsSlider
                    min={ONDEVICE_IMAGE_GEN_CFG_MIN}
                    max={ONDEVICE_IMAGE_GEN_CFG_MAX}
                    step={0.5}
                    value={draft.cfg}
                    label={t('settings.ondeviceImage.cfg', { value: String(draft.cfg) })}
                    onChange={(cfg) => setDraft({ ...draft, cfg })}
                    onCommit={(cfg) => persistDraft({ ...draft, cfg })}
                  />
                </SettingsGroupItem>
                <label className="field ondevice-image-seed-field">
                  <span className="field-label">{t('settings.ondeviceImage.seed')}</span>
                  <div className="ondevice-image-seed-row">
                    <input
                      className="field-input"
                      inputMode="numeric"
                      value={
                        draft.seed === ONDEVICE_IMAGE_GEN_SEED_RANDOM
                          ? ''
                          : String(draft.seed)
                      }
                      placeholder={t('settings.ondeviceImage.seedRandom')}
                      onChange={(e) => {
                        const raw = e.target.value.trim()
                        if (!raw) {
                          setDraft({ ...draft, seed: ONDEVICE_IMAGE_GEN_SEED_RANDOM })
                          return
                        }
                        const next = Number(raw)
                        if (!Number.isFinite(next)) return
                        setDraft({ ...draft, seed: Math.trunc(next) })
                      }}
                      onBlur={() => persistDraft(draft)}
                    />
                    <button
                      type="button"
                      className="ondevice-image-seed-random"
                      onClick={() =>
                        persistDraft({ ...draft, seed: ONDEVICE_IMAGE_GEN_SEED_RANDOM })
                      }
                    >
                      {t('settings.ondeviceImage.seedRandom')}
                    </button>
                  </div>
                </label>
                <div className="ondevice-image-size">
                  <span className="field-label">{t('settings.ondeviceImage.size')}</span>
                  <div className="ondevice-image-size-choices" role="radiogroup" aria-label={t('settings.ondeviceImage.size')}>
                  <SettingsChoiceRow
                    title="512"
                    selected={draft.size === 512}
                    onClick={() => persistDraft({ ...draft, size: 512 })}
                  />
                  <SettingsChoiceRow
                    title="768"
                    selected={draft.size === 768}
                    onClick={() => persistDraft({ ...draft, size: 768 })}
                  />
                  </div>
                </div>
                <button
                  type="button"
                  className="ondevice-image-generate"
                  disabled={generating}
                  onClick={onGenerate}
                >
                  {generating
                    ? t('settings.ondeviceImage.generating')
                    : t('settings.ondeviceImage.generate')}
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </SettingsGroup>
      ) : null}
      {android && (engineInstalled || (installed && pack)) ? (
        <SettingsGroup>
          {installed && pack ? (
            <SettingsActionRow
              title={t('settings.ondeviceImage.remove')}
              danger
              onClick={onRemove}
            />
          ) : null}
          {engineInstalled ? (
            <SettingsActionRow
              title={t('settings.ondeviceImage.engineRemove')}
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
