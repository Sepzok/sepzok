import { useCallback, useEffect, useMemo, useState } from 'react'
import { isHostUiHot } from '../lib/hostUiLane.ts'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../lib/ondevice/testError.ts'
import { useT } from '../lib/i18n/react'
import { ONDEVICE_PROVIDER_ID } from '../lib/llm/aiProviders.ts'
import {
  formatOnDeviceModelMb,
  getOnDeviceModel,
  isCatalogEntryDownloadReady,
  onDeviceDownloadUrls,
  isChatOnDeviceModel,
  modelsByFamily,
  ONDEVICE_MODELS,
  resolveOnDeviceModelSourceUrls,
  type OnDeviceModelEntry,
} from '../lib/llm/ondevice/catalog.ts'
import { sortedOnDeviceFamilies } from '../lib/llm/ondevice/families.ts'
import { isOnDeviceModelId } from '../lib/llm/ondevice/ids.ts'
import {
  formatLlmEngineMb,
  LLM_ENGINE_BYTES,
  LLM_ENGINE_PACK_ID,
  LLM_ENGINE_URL,
} from '../lib/llm/ondevice/engine.ts'
import { allowOfficialHostUrl } from '../lib/cloud/officialNetwork.ts'
import {
  canUseOnDeviceLlm,
  isLlmEnginePackId,
  isOnDeviceLlmNativeEnginePackId,
  listOnDeviceModelsFromNative,
  loadOnDeviceLlmModel,
  readOnDeviceLlmEngineStatus,
  readOnDeviceLlmRuntimeStatus,
  readOnDeviceRecommend,
  startOnDeviceLlmImport,
  subscribeOnDeviceLlmNative,
  unloadOnDeviceLlmModel,
} from '../lib/llm/ondevice/infer.ts'
import {
  formatModuleListDownloadLabel,
  moduleListDownloadStatus,
} from '../lib/ondevice/moduleListStatus.ts'
import {
  cancelOnDevicePackDownload,
  onDevicePackDependencies,
  removeOnDevicePack,
} from '../lib/ondevice/packDownload.ts'
import {
  getHostSetupQueue,
  queueOnDevicePackDownload,
  type SetupQueueSnapshot,
} from '../lib/ondevice/setupQueue.ts'
import {
  getSuggestedOnDeviceModelId,
  isLegacyOnDeviceCatalogId,
} from '../lib/llm/ondevice/migrate.ts'
import {
  ONDEVICE_LLM_CHANGE_EVENT,
  loadOnDeviceLlmPrefs,
  ONDEVICE_IMPORTED_MODEL_ID,
  saveOnDeviceLlmPrefs,
} from '../lib/llm/ondevice/prefs.ts'
import { recommendOnDeviceModels } from '../lib/llm/ondevice/recommend.ts'
import { ONDEVICE_TIER_SETTINGS_KEY } from '../lib/llm/ondevice/tiers.ts'
import {
  formatAiProviderTestFail,
  formatAiProviderTestOk,
  testAiProvider,
} from '../lib/llm/providerTest.ts'
import { noteModuleInstalled, setModuleEnabled } from '../lib/capability/modules/index.ts'
import { loadSettings } from '../lib/settings.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'
import {
  emitMemoryStatusChanged,
  ONDEVICE_MEMORY_STATUS_EVENT,
} from '../lib/ondevice/memory.ts'
import { OnDeviceVisionTestSection } from './OnDeviceVisionTestSection'
import { PackSourceLinks } from './PackSourceLinks'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsNavRow } from './SettingsNavRow'
import { OnDeviceMemoryPanel } from './OnDeviceMemoryPanel'

type Busy = { modelId: string; received: number; total: number } | null

export function OnDeviceLlmPanel(props: {
  section?: 'hub' | 'model'
  modelId?: string
  onNavigate?: (page: SettingsPage, opts?: { onDeviceModelId?: string }) => void
  onBack?: () => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const fail = (err: unknown, fallback: string) =>
    recordAndKeepMessage(err, fallback, {
      kind: 'host',
      tags: ['settings', 'ondevice'],
      uiMessage: onDeviceTestErrorFromUnknown(err, fallback),
    })
  const android = canUseOnDeviceLlm() && readOnDeviceRecommend().available
  const [prefs, setPrefs] = useState(loadOnDeviceLlmPrefs)
  const [busy, setBusy] = useState<Busy>(null)
  const [snap, setSnap] = useState<SetupQueueSnapshot>(() => getHostSetupQueue().snapshot())
  const [error, setError] = useState('')
  const [trialBusy, setTrialBusy] = useState(false)
  const [trialModelId, setTrialModelId] = useState<string | null>(null)
  const [loadedModelId, setLoadedModelId] = useState('')
  const [loadedToolModelId, setLoadedToolModelId] = useState('')
  const [llmStuck, setLlmStuck] = useState(false)
  const [llmBusy, setLlmBusy] = useState(false)
  const [loadBusy, setLoadBusy] = useState(false)
  const [llmEngineInstalled, setLlmEngineInstalled] = useState(false)
  const [online, setOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine,
  )
  const recommend = useMemo(
    () => (android ? readOnDeviceRecommend() : { recommendedIds: [], totalRamMb: 0, abi: '', availMb: 0, available: false }),
    [android],
  )
  const models = useMemo(() => {
    const fit = { abi: recommend.abi, totalRamMb: recommend.totalRamMb }
    return recommendOnDeviceModels(fit)
  }, [recommend])
  const familySections = useMemo(() => {
    const grouped = modelsByFamily(models)
    return sortedOnDeviceFamilies()
      .map((family) => ({
        family,
        models: grouped.get(family.id) || [],
      }))
      .filter((section) => section.models.length > 0)
  }, [models])

  const catalogIds = useMemo(
    () => new Set<string>(ONDEVICE_MODELS.map((m) => m.id)),
    [],
  )
  const extraInstalled = useMemo(
    () =>
      prefs.installedModelIds.filter(
        (id) => !catalogIds.has(id) && !isLegacyOnDeviceCatalogId(id),
      ),
    [prefs.installedModelIds, catalogIds],
  )
  const suggestedModelId = getSuggestedOnDeviceModelId()
  const suggestedModel = suggestedModelId ? getOnDeviceModel(suggestedModelId) : undefined
  const showMigrationBanner = Boolean(
    suggestedModelId &&
      !prefs.installedModelIds.includes(suggestedModelId) &&
      suggestedModel,
  )

  const refresh = useCallback(() => {
    const next = loadOnDeviceLlmPrefs()
    if (canUseOnDeviceLlm()) {
      setLlmEngineInstalled(Boolean(readOnDeviceLlmEngineStatus()?.installed))
      const runtime = readOnDeviceLlmRuntimeStatus()
      if (runtime) {
        setLoadedModelId(runtime.loadedModelId)
        setLoadedToolModelId(runtime.loadedToolModelId || '')
        setLlmStuck(runtime.llmStuck)
        setLlmBusy(runtime.llmBusy)
        const catalogNative = runtime.installedModelIds.filter(
          (id) =>
            !isLegacyOnDeviceCatalogId(id) &&
            (isOnDeviceModelId(id) || id === ONDEVICE_IMPORTED_MODEL_ID),
        )
        if (catalogNative.length) {
          const merged = [
            ...new Set([
              ...next.installedModelIds.filter((id) => !isLegacyOnDeviceCatalogId(id)),
              ...catalogNative,
            ]),
          ]
          saveOnDeviceLlmPrefs({
            installedModelIds: merged,
            activeModelId:
              merged.includes(next.activeModelId) ||
              (next.activeModelId && isOnDeviceModelId(next.activeModelId))
                ? next.activeModelId
                : merged[0] || next.activeModelId,
          })
          setPrefs(loadOnDeviceLlmPrefs())
        } else {
          setPrefs(next)
        }
        return
      }
      const native = listOnDeviceModelsFromNative().filter(
        (id) => !isLegacyOnDeviceCatalogId(id),
      )
      if (native.length) {
        const catalogNative = native.filter(
          (id) => isOnDeviceModelId(id) || id === ONDEVICE_IMPORTED_MODEL_ID,
        )
        const merged = [
          ...new Set([
            ...next.installedModelIds.filter((id) => !isLegacyOnDeviceCatalogId(id)),
            ...catalogNative,
          ]),
        ]
        saveOnDeviceLlmPrefs({
          installedModelIds: merged,
          activeModelId:
            merged.includes(next.activeModelId) ||
            (next.activeModelId && isOnDeviceModelId(next.activeModelId))
              ? next.activeModelId
              : merged[0] || next.activeModelId,
        })
        setPrefs(loadOnDeviceLlmPrefs())
        return
      }
    }
    setLoadedModelId('')
    setLlmStuck(false)
    setLlmBusy(false)
    setLlmEngineInstalled(false)
    setPrefs(next)
  }, [])

  useEffect(() => getHostSetupQueue().subscribe(setSnap), [])

  useEffect(() => {
    refresh()
    const onPref = () => setPrefs(loadOnDeviceLlmPrefs())
    window.addEventListener(ONDEVICE_LLM_CHANGE_EVENT, onPref)
    window.addEventListener(ONDEVICE_MEMORY_STATUS_EVENT, refresh)
    const onOnline = () => setOnline(navigator.onLine)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOnline)
    const unsub = subscribeOnDeviceLlmNative((ev) => {
      if (ev.event === 'status') {
        refresh()
        return
      }
      if (ev.event === 'progress' && (ev.packId || ev.modelId)) {
        const packId = ev.packId || ev.modelId || ''
        setBusy({
          modelId: packId,
          received: ev.received || 0,
          total: ev.total || 0,
        })
      }
      if (ev.event === 'done' && (ev.packId || ev.modelId)) {
        const packId = ev.packId || ev.modelId || ''
        setBusy(null)
        if (isOnDeviceLlmNativeEnginePackId(packId)) {
          if (isLlmEnginePackId(packId)) setLlmEngineInstalled(true)
          refresh()
          return
        }
        noteModuleInstalled(packId)
        setPrefs(loadOnDeviceLlmPrefs())
        setError('')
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
      window.removeEventListener(ONDEVICE_LLM_CHANGE_EVENT, onPref)
      window.removeEventListener(ONDEVICE_MEMORY_STATUS_EVENT, refresh)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOnline)
      unsub()
    }
  }, [refresh, t])

  useEffect(() => {
    if (!android) return
    const id = window.setInterval(() => {
      if (isHostUiHot()) return
      refresh()
    }, 2000)
    return () => window.clearInterval(id)
  }, [android, refresh])

  const engineMb = String(formatLlmEngineMb())
  const engineBusy = isLlmEnginePackId(busy?.modelId)

  const engineHostOk = allowOfficialHostUrl(LLM_ENGINE_URL).length > 0

  const onDownloadEngine = () => {
    setError('')
    if (!engineHostOk) {
      setError(t('settings.ondevice.downloadUnavailable'))
      return
    }
    if (!android) {
      setError(t('settings.ondevice.androidOnly'))
      return
    }
    if (!online) {
      setError(t('settings.ondevice.needNetwork'))
      return
    }
    try {
      setBusy({ modelId: LLM_ENGINE_PACK_ID, received: 0, total: LLM_ENGINE_BYTES })
      queueOnDevicePackDownload(LLM_ENGINE_PACK_ID)
    } catch (err) {
      setBusy(null)
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onRemoveEngine = () => {
    setError('')
    try {
      removeOnDevicePack(LLM_ENGINE_PACK_ID)
      setLlmEngineInstalled(false)
    } catch (err) {
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onCancel = (modelId: string) => {
    try {
      cancelOnDevicePackDownload(modelId)
    } catch (err) {
      setError(fail(err, t('settings.ondevice.downloadFailed')))
    }
  }

  const onImport = () => {
    setError('')
    try {
      startOnDeviceLlmImport()
    } catch (err) {
      setError(fail(err, t('settings.ondevice.androidOnly')))
    }
  }

  const onTrial = (modelId?: string) => {
    const targetId = modelId || prefs.activeModelId
    setError('')
    setTrialBusy(true)
    setTrialModelId(targetId || null)
    void (async () => {
      try {
        const reply = await testAiProvider(
          loadSettings(),
          ONDEVICE_PROVIDER_ID,
          targetId,
        )
        const trimmed = reply.trim()
        if (!trimmed) {
          throw new Error(t('settings.ondevice.trialEmpty'))
        }
        refresh()
        props.onMessage?.(formatAiProviderTestOk(targetId || '', trimmed))
      } catch (err) {
        const raw = onDeviceTestErrorFromUnknown(
          err,
          t('settings.ondevice.trialFailed'),
        )
        const msg = formatAiProviderTestFail(targetId || '', raw)
        setError(msg)
        props.onError?.(msg)
      } finally {
        setTrialBusy(false)
        setTrialModelId(null)
      }
    })()
  }

  const onLoadModel = (modelId: string) => {
    setError('')
    if (!android) {
      setError(t('settings.ondevice.androidOnly'))
      return
    }
    setLoadBusy(true)
    void (async () => {
      try {
        const runtime = await loadOnDeviceLlmModel(modelId)
        setLoadedModelId(runtime.loadedModelId)
        setLoadedToolModelId(runtime.loadedToolModelId || '')
        setLlmStuck(runtime.llmStuck)
        setLlmBusy(runtime.llmBusy)
        if (isChatOnDeviceModel(modelId)) {
          setModuleEnabled(modelId, true)
          setPrefs(loadOnDeviceLlmPrefs())
        }
        emitMemoryStatusChanged()
      } catch (err) {
        setError(fail(err, t('settings.ondevice.loadFailed')))
        refresh()
      } finally {
        setLoadBusy(false)
      }
    })()
  }

  const onUnloadModel = (modelId?: string) => {
    setError('')
    if (!android) {
      setError(t('settings.ondevice.androidOnly'))
      return
    }
    setLoadBusy(true)
    try {
      const runtime = unloadOnDeviceLlmModel(modelId)
      setLoadedModelId(runtime.loadedModelId)
      setLoadedToolModelId(runtime.loadedToolModelId || '')
      setLlmStuck(runtime.llmStuck)
      setLlmBusy(runtime.llmBusy)
      emitMemoryStatusChanged()
    } catch (err) {
      setError(fail(err, t('settings.ondeviceMemory.actionFailed')))
      refresh()
    } finally {
      setLoadBusy(false)
    }
  }

  const modelPreview = (modelId: string, sizeBytes?: number) => {
    const downloadCopy = {
      engine: t('settings.modules.status.engineDownloading'),
      enginePct: (pct: number) =>
        t('settings.modules.status.engineDownloadingPct', { pct: String(pct) }),
      model: t('settings.modules.status.modelDownloading'),
      modelPct: (pct: number) =>
        t('settings.modules.status.modelDownloadingPct', { pct: String(pct) }),
      waiting: t('settings.modules.status.waiting'),
      loading: t('settings.modules.status.loading'),
    }
    const queued = formatModuleListDownloadLabel(
      modelId,
      moduleListDownloadStatus(modelId, snap),
      downloadCopy,
    )
    if (queued) return queued
    if (busy) {
      const busyId = busy.modelId
      const pct =
        busy.total > 0
          ? Math.min(99, Math.round((busy.received / busy.total) * 100))
          : 0
      const engineIds = onDevicePackDependencies(modelId)
      const engineBusy =
        engineIds.includes(busyId) ||
        (isLlmEnginePackId(busyId) && engineIds.includes(LLM_ENGINE_PACK_ID))
      if (engineBusy) {
        return pct > 0
          ? t('settings.modules.status.engineDownloadingPct', { pct: String(pct) })
          : t('settings.modules.status.engineDownloading')
      }
      if (busyId === modelId) {
        return pct > 0
          ? t('settings.modules.status.modelDownloadingPct', { pct: String(pct) })
          : t('settings.modules.status.modelDownloading')
      }
    }
    if (prefs.activeModelId === modelId && prefs.installedModelIds.includes(modelId)) {
      return t('settings.ondevice.ready')
    }
    if (prefs.installedModelIds.includes(modelId)) return t('settings.ondevice.ready')
    if (sizeBytes != null) {
      const entry = getOnDeviceModel(modelId)
      if (
        entry &&
        entry.packSource !== 'bundled' &&
        onDeviceDownloadUrls(entry).length === 0
      ) {
        return t('settings.ondevice.downloadUnavailable')
      }
      return t('settings.ondevice.download', { mb: String(formatOnDeviceModelMb(sizeBytes)) })
    }
    return undefined
  }

  const openModel = (modelId: string) => {
    props.onNavigate?.('ai-ondevice-model', { onDeviceModelId: modelId })
  }

  const renderModelRow = (model: OnDeviceModelEntry) => (
    <SettingsNavRow
      key={model.id}
      title={
        model.capabilityTier
          ? `${t(model.titleKey)} · ${t(ONDEVICE_TIER_SETTINGS_KEY[model.capabilityTier])}`
          : t(model.titleKey)
      }
      preview={modelPreview(model.id, model.sizeBytes)}
      active={
        isChatOnDeviceModel(model.id) &&
        prefs.activeModelId === model.id &&
        prefs.installedModelIds.includes(model.id)
      }
      onClick={() => openModel(model.id)}
    />
  )

  if ((props.section || 'hub') === 'model') {
    const itemId = props.modelId || ''
    const model = itemId ? getOnDeviceModel(itemId) : undefined
    const installed = prefs.installedModelIds.includes(itemId)
    const sources = model ? resolveOnDeviceModelSourceUrls(model) : { pocket: '', original: '' }
    const pendingHost = model ? !isCatalogEntryDownloadReady(model) : false
    return (
      <div className="settings-groups">
        {error || pendingHost ? (
          <div className="settings-page-intro">
            {error ? <p className="settings-error">{error}</p> : null}
            {pendingHost ? (
              <p className="settings-section-preview">
                {t('settings.ondevice.packPendingHost')}
              </p>
            ) : null}
          </div>
        ) : null}
        {model ? (
          <SettingsGroup
            footer={
              <>
                <p>{t(model.summaryKey)}</p>
                {!isChatOnDeviceModel(model.id) ? (
                  <p>{t('settings.ondevice.toolOnlyHint')}</p>
                ) : null}
              </>
            }
          >
            {installed ? (
              <>
                {isChatOnDeviceModel(itemId) ? (
                  <SettingsActionRow
                    title={
                      trialBusy && trialModelId === itemId
                        ? t('settings.ai.testing')
                        : t('settings.ai.quickTest')
                    }
                    disabled={trialBusy}
                    onClick={() => onTrial(itemId)}
                  />
                ) : null}
                {loadedModelId === itemId || loadedToolModelId === itemId ? (
                  <SettingsActionRow
                    title={t('settings.ondevice.unload')}
                    disabled={loadBusy || llmBusy}
                    onClick={() => onUnloadModel(itemId)}
                  />
                ) : (
                  <SettingsActionRow
                    title={loadBusy ? t('settings.ondevice.loading') : t('settings.ondevice.load')}
                    disabled={loadBusy || llmStuck}
                    onClick={() => onLoadModel(itemId)}
                  />
                )}
              </>
            ) : null}
          </SettingsGroup>
        ) : null}
        {sources.pocket || sources.original ? (
          <PackSourceLinks bare pocket={sources.pocket} original={sources.original} />
        ) : null}
      </div>
    )
  }

  return (
    <div className="settings-groups">
      {error || !android || familySections.length === 0 ? (
        <div className="settings-page-intro">
          {error ? <p className="settings-error">{error}</p> : null}
          {!android ? (
            <p className="settings-section-preview">{t('settings.ondevice.androidOnly')}</p>
          ) : null}
          {android && familySections.length === 0 ? (
            <p className="settings-section-preview">
              {t('settings.ondevice.unavailableDevice')}
            </p>
          ) : null}
        </div>
      ) : null}
      {android ? (
        <SettingsGroup title={t('settings.ondevice.engine')}>
          {llmEngineInstalled ? (
            <div className="settings-status-block">
              <span className="settings-section-title">
                {t('settings.ondevice.engineInstalled')}
              </span>
            </div>
          ) : (
            <SettingsActionRow
              title={t('settings.ondevice.engineDownloadMb', { mb: engineMb })}
              preview={
                !engineHostOk
                  ? t('settings.ondevice.downloadUnavailable')
                  : engineBusy
                    ? `${t('settings.ondevice.engineDownloading')} ${
                        busy && busy.total > 0
                          ? `${Math.min(99, Math.round((busy.received / busy.total) * 100))}%`
                          : ''
                      }`
                    : !online
                      ? t('settings.ondevice.needNetwork')
                      : t('settings.ondevice.enginePending', { mb: engineMb })
              }
              disabled={!online || !engineHostOk}
              onClick={onDownloadEngine}
            />
          )}
          {engineBusy ? (
            <SettingsActionRow
              title={t('settings.ondevice.cancel')}
              onClick={() => onCancel(LLM_ENGINE_PACK_ID)}
            />
          ) : null}
        </SettingsGroup>
      ) : null}
      {showMigrationBanner && suggestedModel ? (
        <SettingsGroup
          title={t('settings.ondevice.migrationBanner')}
          footer={t('settings.ondevice.migrationBannerHint')}
        >
          <SettingsNavRow
            title={t(suggestedModel.titleKey)}
            preview={modelPreview(suggestedModel.id, suggestedModel.sizeBytes)}
            onClick={() => openModel(suggestedModel.id)}
          />
        </SettingsGroup>
      ) : null}
      {familySections.map(({ family, models: familyModels }) => (
        <SettingsGroup key={family.id} title={t(family.titleKey)}>
          {familyModels.map(renderModelRow)}
        </SettingsGroup>
      ))}
      {extraInstalled.length ? (
        <SettingsGroup
          title={t('settings.ondevice.installedOther')}
          footer={t('settings.ondevice.installedOtherHint')}
        >
          {extraInstalled.map((modelId) => (
            <SettingsNavRow
              key={modelId}
              title={
                modelId === ONDEVICE_IMPORTED_MODEL_ID
                  ? t('settings.ondevice.model.imported.title')
                  : modelId
              }
              preview={modelPreview(modelId)}
              onClick={() => openModel(modelId)}
            />
          ))}
        </SettingsGroup>
      ) : null}
      <OnDeviceVisionTestSection
        installedModelIds={prefs.installedModelIds}
        activeModelId={prefs.activeModelId}
      />
      <SettingsGroup title={t('settings.ondevice.other')}>
        <SettingsActionRow
          title={t('settings.ondevice.addFromFile')}
          disabled={!android}
          onClick={onImport}
        />
        {props.onNavigate ? (
          <SettingsActionRow
            title={t('settings.ondevice.nearby')}
            onClick={() => props.onNavigate?.('gateway-packages')}
          />
        ) : null}
      </SettingsGroup>
      <OnDeviceMemoryPanel />
      {android && llmEngineInstalled ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.ondevice.engineRemove')}
            danger
            onClick={onRemoveEngine}
          />
        </SettingsGroup>
      ) : null}
    </div>
  )
}
