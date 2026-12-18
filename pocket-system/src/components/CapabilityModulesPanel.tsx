import { CapabilityServiceGroup, type ServiceOption } from './CapabilityServiceGroup'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { CapabilityModuleRow } from './CapabilityModuleRow.tsx'
import { SettingsDisclosure } from './SettingsDisclosure.tsx'
import { SettingsGroup } from './SettingsGroup.tsx'
import { ModelSlotsSection } from './ModelSlotsSection.tsx'
import { renderModuleSettings } from './moduleSettingsPages.tsx'
import { useT } from '../lib/i18n/react'
import { listCapabilityModulePanelSections } from '../lib/capability/contributions.ts'
import { collectHostRuntimeInput } from '../lib/capability/input.ts'
import { onDeviceEnginesOn, playerBootOn } from '../lib/capability/query.ts'
import {
  type CapabilityModule,
  type CapabilityModuleSlot,
  installModule,
  isCapabilityModuleEnabled,
  isCapabilityModuleInstalled,
  listCapabilityModules,
  subscribeCapabilityModules,
  moduleNeedsSignIn,
  setModuleEnabled,
  uninstallModule,
} from '../lib/capability/modules/index.ts'
import {
  getOnDeviceEngineCatalogRow,
  listOnDeviceEngineCatalog,
  type OnDeviceEngineCatalogRow,
} from '../lib/ondevice/engineCatalog.ts'
import {
  formatModuleListDownloadLabel,
  moduleListDownloadStatus,
} from '../lib/ondevice/moduleListStatus.ts'
import {
  cancelOnDevicePackDownload,
  isOnDeviceEngineInstalled,
  onDevicePackDependencies,
  removeOnDevicePack,
} from '../lib/ondevice/packDownload.ts'
import { getHostSetupQueue, queueOnDevicePackDownload } from '../lib/ondevice/setupQueue.ts'
import { Modal } from './Modal'
import { moduleEnableSwitchShown } from '../lib/capability/modules/enableVisibility.ts'
import { subscribeOnDeviceImageNative } from '../lib/image/ondevice/infer.ts'
import { ONDEVICE_IMAGE_CHANGE_EVENT } from '../lib/image/ondevice/prefs.ts'
import { subscribeOnDeviceOcrNative } from '../lib/ocr/ondevice/infer.ts'
import { subscribeOnDeviceDetectNative } from '../lib/detect/ondevice/infer.ts'
import { ONDEVICE_OCR_CHANGE_EVENT } from '../lib/ocr/ondevice/prefs.ts'
import { ONDEVICE_DETECT_CHANGE_EVENT } from '../lib/detect/ondevice/prefs.ts'
import {
  contributedChangeEvents,
  contributedPackById,
} from '../lib/ondevice/contributedPacks.ts'
import {
  subscribeContributedPacks,
  syncContributedPacksFromNative,
} from '../lib/capability/contributedPackRuntime.ts'
import { subscribeOnDeviceLlmNative } from '../lib/llm/ondevice/infer.ts'
import { ONDEVICE_LLM_CHANGE_EVENT } from '../lib/llm/ondevice/prefs.ts'
import { subscribeOnDeviceSpeechNative } from '../lib/speech/speechBridge.generated.ts'
import { SPEECH_ONDEVICE_CHANGE_EVENT } from '../lib/speech/speechBridge.generated.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'

type Props = {
  section: 'list' | 'item'
  moduleId?: string
  onNavigate: (
    page: SettingsPage,
    opts?: { speechItemId?: string; onDeviceModelId?: string; moduleId?: string },
  ) => void
  onBack: () => void
  onMessage?: (msg: string) => void
}

const GROUP_ORDER: CapabilityModuleSlot[] = ['asr', 'tts', 'llm', 'image', 'ocr', 'detect', 'decision', 'video']

export function CapabilityModulesPanel({
  section,
  moduleId,
  onNavigate,
  onBack,
  onMessage,
}: Props) {
  const t = useT()
  const [tick, setTick] = useState(0)
  const [error, setError] = useState('')
  const [snap, setSnap] = useState(() => getHostSetupQueue().snapshot())
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [removeEngineId, setRemoveEngineId] = useState<string | null>(null)

  const refresh = useCallback(() => {
    syncContributedPacksFromNative()
    setTick((n) => n + 1)
  }, [])

  useEffect(() => {
    refresh()
    const onChange = () => refresh()
    const onPack = (packId: string | undefined, event: string) => {
      if (!packId) return
      if (event === 'done' || event === 'error') refresh()
    }
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onChange)
    window.addEventListener(ONDEVICE_LLM_CHANGE_EVENT, onChange)
    window.addEventListener(ONDEVICE_IMAGE_CHANGE_EVENT, onChange)
    window.addEventListener(ONDEVICE_OCR_CHANGE_EVENT, onChange)
    window.addEventListener(ONDEVICE_DETECT_CHANGE_EVENT, onChange)
    const contributedEvents = contributedChangeEvents()
    for (const name of contributedEvents) window.addEventListener(name, onChange)
    const unsubSpeech = subscribeOnDeviceSpeechNative((ev) => {
      onPack(ev.packId, ev.event)
    })
    const unsubLlm = subscribeOnDeviceLlmNative((ev) => {
      onPack(ev.packId || ev.modelId, ev.event)
    })
    const unsubImage = subscribeOnDeviceImageNative((ev) => {
      onPack(ev.packId, ev.event)
    })
    const unsubOcr = subscribeOnDeviceOcrNative((ev) => {
      onPack(ev.packId, ev.event)
    })
    const unsubDetect = subscribeOnDeviceDetectNative((ev) => {
      onPack(ev.packId, ev.event)
    })
    const unsubContributed = subscribeContributedPacks((ev) => {
      onPack(ev.packId, ev.event)
    })
    const unsubCatalog = subscribeCapabilityModules(() => setTick((n) => n + 1))
    const unsubQueue = getHostSetupQueue().subscribe(setSnap)
    return () => {
      window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onChange)
      window.removeEventListener(ONDEVICE_LLM_CHANGE_EVENT, onChange)
      window.removeEventListener(ONDEVICE_IMAGE_CHANGE_EVENT, onChange)
      window.removeEventListener(ONDEVICE_OCR_CHANGE_EVENT, onChange)
      window.removeEventListener(ONDEVICE_DETECT_CHANGE_EVENT, onChange)
      for (const name of contributedEvents) window.removeEventListener(name, onChange)
      unsubSpeech()
      unsubLlm()
      unsubImage()
      unsubOcr()
      unsubDetect()
      unsubContributed()
      unsubCatalog()
      unsubQueue()
    }
  }, [refresh])

  const modules = useMemo(() => listCapabilityModules(), [tick])
  const seenModuleIds = useRef<string[] | null>(null)
  if (seenModuleIds.current == null) {
    seenModuleIds.current = modules.map((mod) => mod.id)
  }
  const baseModules = useMemo(
    () => modules.filter((mod) => seenModuleIds.current!.includes(mod.id)),
    [modules],
  )
  const lateModules = useMemo(
    () => modules.filter((mod) => !seenModuleIds.current!.includes(mod.id)),
    [modules],
  )
  const engines = useMemo(() => listOnDeviceEngineCatalog(), [tick])
  const seenEngineIds = useRef<string[] | null>(null)
  if (seenEngineIds.current == null) {
    seenEngineIds.current = engines.map((engine) => engine.id)
  }
  const middleEngines = engines.filter((engine) =>
    seenEngineIds.current!.includes(engine.id),
  )
  const extraEngines = engines.filter(
    (engine) => !seenEngineIds.current!.includes(engine.id),
  )
  const grouped = useMemo(() => {
    const map = new Map<CapabilityModuleSlot, CapabilityModule[]>()
    for (const slot of GROUP_ORDER) map.set(slot, [])
    for (const mod of baseModules) {
      const list = map.get(mod.slot) || []
      list.push(mod)
      map.set(mod.slot, list)
    }
    return map
  }, [baseModules])

  const downloadLabel = (packId: string): string =>
    formatModuleListDownloadLabel(packId, moduleListDownloadStatus(packId, snap), {
      engine: t('settings.modules.status.engineDownloading'),
      enginePct: (pct) =>
        t('settings.modules.status.engineDownloadingPct', { pct: String(pct) }),
      model: t('settings.modules.status.modelDownloading'),
      modelPct: (pct) =>
        t('settings.modules.status.modelDownloadingPct', { pct: String(pct) }),
      waiting: t('settings.modules.status.waiting'),
      loading: t('settings.modules.status.loading'),
    })

  const packInFlight = (packId: string): boolean => {
    const phase = moduleListDownloadStatus(packId, snap).phase
    return phase === 'downloading' || phase === 'waiting'
  }

  // switchShown: the enable switch already says on/off, so an enabled row adds no status text.
  const statusFor = (mod: CapabilityModule, switchShown: boolean): string => {
    const packId = mod.packId || mod.id
    const progress = downloadLabel(packId)
    if (progress) return progress
    const enabled = isCapabilityModuleEnabled(mod)
    if (enabled && moduleNeedsSignIn(mod)) {
      return t('settings.modules.status.needSignIn')
    }
    if (mod.install === 'pack' && !isCapabilityModuleInstalled(mod)) {
      return t('settings.modules.status.notInstalled')
    }
    if (enabled) return switchShown ? '' : t('settings.modules.status.enabled')
    if (mod.install === 'pack' && isCapabilityModuleInstalled(mod)) {
      return t('settings.modules.status.installed')
    }
    return ''
  }

  const openModule = (mod: CapabilityModule) => {
    onNavigate('modules-item', {
      moduleId: mod.id,
      speechItemId: mod.slot === 'asr' || mod.slot === 'tts' ? mod.id : undefined,
      onDeviceModelId: mod.slot === 'llm' && mod.install === 'pack' ? mod.id : undefined,
    })
  }

  const onEnable = (mod: CapabilityModule, enabled: boolean) => {
    setError('')
    try {
      setModuleEnabled(mod.id, enabled)
      refresh()
      return true
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['CapabilityModulesPanel'] }))
      return false
    }
  }

  const onInstall = (mod: CapabilityModule) => {
    setError('')
    try {
      installModule(mod.id)
      refresh()
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['CapabilityModulesPanel'] }))
    }
  }

  const onInstallEngine = (packId: string) => {
    setError('')
    try {
      queueOnDevicePackDownload(packId)
      refresh()
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['CapabilityModulesPanel'] }))
    }
  }

  const onCancelDownload = (packId: string) => {
    setError('')
    try {
      const related = [packId, ...onDevicePackDependencies(packId)]
      getHostSetupQueue().cancelJobs(related)
      try {
        cancelOnDevicePackDownload(packId)
      } catch {
        /* queue already cancelled the active job */
      }
      refresh()
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['CapabilityModulesPanel'] }))
    }
  }

  const confirmRemove = () => {
    setError('')
    try {
      if (removeEngineId) {
        const engineRow = getOnDeviceEngineCatalogRow(removeEngineId)
        removeOnDevicePack(removeEngineId)
        engineRow?.afterRemove?.()
      } else if (removeId) {
        uninstallModule(removeId)
      }
      refresh()
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['CapabilityModulesPanel'] }))
    }
    setRemoveId(null)
    setRemoveEngineId(null)
  }

  const moduleState = (mod: CapabilityModule) => {
    const packId = mod.packId || mod.id
    const downloading = packInFlight(packId)
    const installed = isCapabilityModuleInstalled(mod)
    const showInstall = mod.install === 'pack'
    const showEnable =
      mod.slot !== 'detect' && mod.slot !== 'video' && contributedPackById(mod.id)?.enableToggle !== false
    const switchShown = moduleEnableSwitchShown({ showEnable, showInstall, installed, downloading })
    return { packId, downloading, installed, showInstall, showEnable, switchShown }
  }

  const serviceOption = (mod: CapabilityModule): ServiceOption => {
    const { packId, downloading, installed, showInstall, switchShown } = moduleState(mod)
    const loading = moduleListDownloadStatus(packId, snap).phase === 'loading'
    const failure = showInstall && snap.items.find(
      (job) => job.id === packId && job.phase === 'error' && job.error !== 'cancelled',
    )
    const retryLoad = installed && failure && failure.failedAt === 'load'
      ? () => getHostSetupQueue().retryLoad(packId)
      : undefined
    const failed = !installed && failure
    return {
      mod,
      selectable: switchShown && !loading && !retryLoad,
      enabled: isCapabilityModuleEnabled(mod),
      status: retryLoad ? t('settings.ondevice.loadFailed')
        : failed ? t('settings.modules.failed') : statusFor(mod, switchShown),
      retryLoad,
      packAction: !showInstall || loading ? undefined : downloading
        ? { label: t('settings.speech.cancelDownload'), run: () => onCancelDownload(packId) }
        : installed
          ? { label: t('settings.modules.remove'), danger: true, run: () => setRemoveId(mod.id) }
          : { label: t(failed ? 'settings.modules.retry' : 'settings.modules.install'), run: () => onInstall(mod) },
    }
  }

  const moduleRow = (mod: CapabilityModule) => {
    const { packId, downloading, installed, showInstall, showEnable, switchShown } = moduleState(mod)
    return (
      <CapabilityModuleRow
        key={mod.id}
        title={t(mod.titleKey)}
        status={statusFor(mod, switchShown)}
        installed={installed}
        enabled={isCapabilityModuleEnabled(mod)}
        showInstall={showInstall}
        showEnable={showEnable}
        downloading={downloading}
        onOpen={() => openModule(mod)}
        onInstall={() => onInstall(mod)}
        onUninstall={() => setRemoveId(mod.id)}
        onCancelDownload={() => onCancelDownload(packId)}
        onEnableChange={(on) => onEnable(mod, on)}
        installLabel={t('settings.modules.install')}
        uninstallLabel={t('settings.modules.remove')}
        cancelLabel={t('settings.speech.cancelDownload')}
        enableLabel={t('settings.modules.enable')}
      />
    )
  }

  const engineRow = (engine: OnDeviceEngineCatalogRow) => {
    const installed = isOnDeviceEngineInstalled(engine.id)
    const downloading = packInFlight(engine.id)
    return (
      <CapabilityModuleRow
        key={engine.id}
        title={t(engine.titleKey)}
        status={
          downloadLabel(engine.id) ||
          (installed ? t(engine.installedKey) : t('settings.modules.status.notInstalled'))
        }
        installed={installed}
        enabled={false}
        showInstall
        showEnable={false}
        downloading={downloading}
        onOpen={() => {
          onNavigate(
            engine.openPage,
            engine.openPage === 'modules-item' ? { moduleId: engine.id } : undefined,
          )
        }}
        onInstall={() => onInstallEngine(engine.id)}
        onUninstall={() => setRemoveEngineId(engine.id)}
        onCancelDownload={() => onCancelDownload(engine.id)}
        installLabel={t('settings.modules.install')}
        uninstallLabel={t('settings.modules.remove')}
        cancelLabel={t('settings.speech.cancelDownload')}
        enableLabel={t('settings.modules.enable')}
      />
    )
  }

  const hostInput = useMemo(() => collectHostRuntimeInput(), [tick])
  const hubTopModuleSections = useMemo(
    () => listCapabilityModulePanelSections(hostInput, 'hubTop'),
    [hostInput],
  )
  const advancedModuleSections = useMemo(
    () => listCapabilityModulePanelSections(hostInput, 'advanced'),
    [hostInput],
  )
  const hasCatalogSlot = useCallback(
    (slot: CapabilityModuleSlot) => (grouped.get(slot)?.length ?? 0) > 0,
    [grouped],
  )
  // Empty-shell guard: a section that renders null (for example the speech
  // prefer toggles when no asr/tts catalog slot exists) must not leave an
  // empty group behind. Only render a container when plugin content can
  // actually show inside it.
  const enginesVisible = onDeviceEnginesOn() && !playerBootOn()
  const hubTopHasContent =
    hubTopModuleSections.length > 0 &&
    GROUP_ORDER.some((slot) => hasCatalogSlot(slot))
  const advancedHasContent =
    advancedModuleSections.length > 0 ||
    enginesVisible ||
    GROUP_ORDER.slice(3).some((slot) => hasCatalogSlot(slot))

  if (section === 'item') {
    return renderModuleSettings({
      moduleId,
      onNavigate,
      onBack,
      onMessage,
      onError: setError,
      t,
    })
  }

  const serviceSlots = GROUP_ORDER.slice(0, 3)
  const lateAdvanced = lateModules.filter((mod) => !serviceSlots.includes(mod.slot))
  const serviceGroup = (slots: CapabilityModuleSlot[]) => (
    <CapabilityServiceGroup
      slots={slots}
      options={[...baseModules, ...lateModules].filter((mod) => slots.includes(mod.slot)).map(serviceOption)}
      error={error}
      confirming={Boolean(removeId)}
      clearError={() => setError('')}
      onOpen={openModule}
      onEnable={onEnable}
    />
  )

  return (
    <div className="settings-stack">
      {error ? <p className="settings-error">{error}</p> : null}
      {hubTopHasContent ? (
        <SettingsGroup title={t('settings.speech.prefer')}>
          {hubTopModuleSections.map(({ id, Section }) => (
            <Section
              key={id}
              onNavigate={onNavigate}
              hostInput={hostInput}
              t={t}
              hasCatalogSlot={hasCatalogSlot}
            />
          ))}
        </SettingsGroup>
      ) : null}
      {serviceGroup(serviceSlots.filter(hasCatalogSlot))}
      {advancedHasContent ? (
      <SettingsDisclosure title={t('settings.modules.advanced')}>
      <div className="settings-stack">
      {advancedModuleSections.map(({ id, Section }) => (
        <Section
          key={id}
          onNavigate={onNavigate}
          hostInput={hostInput}
          t={t}
          hasCatalogSlot={hasCatalogSlot}
        />
      ))}
      {enginesVisible ? <ModelSlotsSection /> : null}
      {enginesVisible && middleEngines.length ? (
        <SettingsGroup title={t('settings.modules.group.engine')}>
          {middleEngines.map((engine) => engineRow(engine))}
        </SettingsGroup>
      ) : null}
      {GROUP_ORDER.slice(3).map((slot) => {
        const rows = grouped.get(slot) || []
        if (!rows.length) return null
        return (
          <SettingsGroup
            key={slot}
            title={t(`settings.modules.group.${slot}`)}
          >
            {rows.map((mod) => moduleRow(mod))}
          </SettingsGroup>
        )
      })}
      </div>
      </SettingsDisclosure>
      ) : null}
      {lateModules.length ? serviceGroup(Array.from(new Set(
        lateModules.map((mod) => mod.slot).filter((slot) => serviceSlots.includes(slot) && !hasCatalogSlot(slot)),
      ))) : null}
      {lateAdvanced.length ? (
        <SettingsGroup>
          {lateAdvanced.map((mod) => moduleRow(mod))}
        </SettingsGroup>
      ) : null}
      {extraEngines.length ? (
        <SettingsGroup title={t('settings.modules.group.engine')}>
          {extraEngines.map((engine) => engineRow(engine))}
        </SettingsGroup>
      ) : null}
      {removeId || removeEngineId ? (
        <Modal
          title={t('settings.modules.removeTitle')}
          danger
          confirmLabel={t('settings.modules.remove')}
          onConfirm={confirmRemove}
          onCancel={() => {
            setRemoveId(null)
            setRemoveEngineId(null)
          }}
        >
          <p>
            {removeEngineId
              ? t(
                  getOnDeviceEngineCatalogRow(removeEngineId)?.removeConfirmKey ||
                    'settings.modules.removeBody',
                )
              : t('settings.modules.removeBody')}
          </p>
        </Modal>
      ) : null}
    </div>
  )
}
