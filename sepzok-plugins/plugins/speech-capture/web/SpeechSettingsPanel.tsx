import { useCallback, useEffect, useState } from 'react'
import { isHostUiHot } from '../../../src/lib/hostUiLane.ts'
import { recordAndKeepMessage } from '../../../src/lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../../../src/lib/ondevice/testError.ts'
import { syncHostSpeechToGatewayIfReady } from '../../../src/lib/gateway/syncSpeech.ts'
import { visibleGenerationPurpose } from '../../../src/lib/capability/contributions.ts'
import { onDeviceEnginesOn, playerBootOn } from '../../../src/lib/capability/query.ts'
import { useT } from '../../../src/lib/i18n/react'
import {
  emitMemoryStatusChanged,
  ONDEVICE_MEMORY_STATUS_EVENT,
} from '../../../src/lib/ondevice/memory.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_TTS_CLOUD_ID,
  isOnDeviceAsrPluginId,
  isOnDeviceTtsPluginId,
} from '../../../src/lib/speech/ondevice/ids.ts'
import {
  EMOTION_ENGINE_BYTES,
  EMOTION_ENGINE_PACK_ID,
  EMOTION_ENGINE_SOURCE_URLS,
  formatEmotionEngineMb,
  isEmotionEnginePackId,
} from '../../ondevice-engine-sherpa/web/ondevice/emotionEngine.ts'
import {
  canUseOnDeviceSpeechInfer,
  isSpeechEnginePackId,
  loadOnDeviceSpeechPack,
  readOnDeviceSpeechEngineStatus,
  readOnDeviceSpeechRuntimeStatus,
  unloadOnDeviceSpeechPack,
  subscribeOnDeviceSpeechNative,
} from '../../ondevice-engine-sherpa/web/ondevice/infer.ts'
import {
  cancelOnDevicePackDownload,
  removeOnDevicePack,
  startOnDevicePackDownload,
} from '../../../src/lib/ondevice/packDownload.ts'
import { queueOnDevicePackDownload } from '../../../src/lib/ondevice/setupQueue.ts'
import {
  activeSpeechEngineBytes,
  formatSpeechEngineMb,
  SPEECH_ENGINE_PACK_ID,
  SPEECH_ENGINE_SOURCE_URLS,
} from '../../ondevice-engine-sherpa/web/ondevice/engine.ts'
import {
  SPEECH_PACKS,
  emotionRuntimePack,
  formatSpeechPackMb,
  getSpeechPack,
  isSpeechPackPublished,
  resolveSpeechPackSourceUrls,
  type SpeechPack,
} from '../../ondevice-engine-sherpa/web/ondevice/packs.ts'
import { noteModuleInstalled } from '../../../src/lib/capability/modules/index.ts'
import {
  SPEECH_ONDEVICE_CHANGE_EVENT,
  loadSpeechOnDevicePrefs,
  markSpeechPackInstalled,
  markSpeechPackRemoved,
  reconcileSpeechPacksFromNative,
  saveSpeechOnDevicePrefs,
} from '../../ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { ttsPackToReleaseOnSwitch } from '../../../src/lib/speech/instructTts.ts'
import { pluginSupportsTtsEmotion } from '../../../src/lib/speech/ttsEmotions.ts'
import {
  DEFAULT_ONDEVICE_ASR_ID,
  DEFAULT_ONDEVICE_TTS_ID,
} from '../../../src/lib/ondevice/defaultStack.ts'
import { noteSpeechPackUserManaged } from '../../ondevice-engine-sherpa/web/ondevice/autostart.ts'
import {
  canUseSpeechImeHost,
  syncSpeechImePrefs,
} from '../../composition-input/web/imeHost.ts'
import {
  SPEECH_IO_CHANGE_EVENT,
  loadSpeechIoPrefs,
  saveSpeechIoPrefs,
} from '../../../src/lib/speech/ioPrefs.ts'
import {
  ASR_PRESENCE_CEIL_DEFAULT,
  ASR_PRESENCE_LEVEL_DEFAULT,
  ASR_PRESENCE_LEVEL_MAX,
  ASR_PRESENCE_LEVEL_MIN,
  clampAsrPresenceBand,
  speechRmsForCeilingLevel,
  speechRmsForPresenceLevel,
} from '../../../src/lib/speech/pcmDenoise.ts'
import {
  SPEECH_MIC_LEVEL_EVENT,
  type SpeechMicLevelDetail,
} from '../../../src/lib/speech/micLevel.ts'
import { LiveMicMeter } from '../../../src/components/LiveMicMeter'
import { SettingsSlider } from '../../../src/components/SettingsSlider'
import { Modal } from '../../../src/components/Modal'
import { OnDeviceRuntimeLogPanel } from '../../../src/components/OnDeviceRuntimeLogPanel'
import { OnDeviceRuntimeRow } from '../../../src/components/OnDeviceRuntimeRow'
import { PackSourceLinks } from '../../../src/components/PackSourceLinks'
import { SettingsActionRow } from '../../../src/components/SettingsActionRow'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsGroupItem } from '../../../src/components/SettingsGroupItem'
import { SettingsNavRow } from '../../../src/components/SettingsNavRow'
import { SettingsToggleRow } from '../../../src/components/SettingsToggleRow'
import { LLM_ENGINE_PACK_ID } from '../../../src/lib/llm/ondevice/engine.ts'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'
import { SpeechSettingsTestSection } from './SpeechSettingsTestSection.tsx'
import { SpeechSettingsVoiceSection } from './SpeechSettingsVoiceSection.tsx'

const emotionRuntimeId = emotionRuntimePack()?.id ?? ''

type Busy = { packId: string; received: number; total: number } | null

export type SpeechSettingsSection =
  | 'hub'
  | 'input'
  | 'output'
  | 'input-item'
  | 'output-item'
  | 'mic'
  | 'advanced'
  | 'engine'
  | 'emotion-engine'

export function SpeechSettingsPanel(props: {
  section: SpeechSettingsSection
  speechItemId?: string
  onNavigate: (
    page: SettingsPage,
    opts?: { speechItemId?: string; moduleId?: string },
  ) => void
  onBack: () => void
  onMessage?: (msg: string) => void
}) {
  const { section, speechItemId, onNavigate, onMessage } = props
  const onDeviceModelSettings = onDeviceEnginesOn() && !playerBootOn()
  const t = useT()
  const fail = (err: unknown, fallback: string) =>
    recordAndKeepMessage(err, fallback, {
      kind: 'host',
      tags: ['speech'],
      uiMessage: onDeviceTestErrorFromUnknown(err, fallback),
    })
  const [prefs, setPrefs] = useState(loadSpeechOnDevicePrefs)
  const [ioPrefs, setIoPrefs] = useState(loadSpeechIoPrefs)
  const [presenceDraft, setPresenceDraft] = useState(
    () => loadSpeechIoPrefs().asrPresenceLevel ?? ASR_PRESENCE_LEVEL_DEFAULT,
  )
  const [ceilDraft, setCeilDraft] = useState(
    () => loadSpeechIoPrefs().asrPresenceCeil ?? ASR_PRESENCE_CEIL_DEFAULT,
  )

  useEffect(() => {
    setPresenceDraft(ioPrefs.asrPresenceLevel)
    setCeilDraft(ioPrefs.asrPresenceCeil)
  }, [ioPrefs.asrPresenceLevel, ioPrefs.asrPresenceCeil])
  const [liveRms, setLiveRms] = useState(0)
  const [meterActive, setMeterActive] = useState(false)

  useEffect(() => {
    const onLevel = (ev: Event) => {
      const detail = (ev as CustomEvent<SpeechMicLevelDetail>).detail
      if (!detail) return
      setLiveRms(detail.rms)
      setMeterActive(detail.active)
    }
    window.addEventListener(SPEECH_MIC_LEVEL_EVENT, onLevel)
    return () => window.removeEventListener(SPEECH_MIC_LEVEL_EVENT, onLevel)
  }, [])
  const [busy, setBusy] = useState<Busy>(null)
  const [engineInstalled, setEngineInstalled] = useState(
    () => Boolean(readOnDeviceSpeechEngineStatus()?.installed),
  )
  const [error, setError] = useState('')
  const [removeEngine, setRemoveEngine] = useState(false)
  const [removeEmotionEngine, setRemoveEmotionEngine] = useState(false)
  const [loadedAsrPackId, setLoadedAsrPackId] = useState('')
  const [loadedTtsPackId, setLoadedTtsPackId] = useState('')
  const [asrStuck, setAsrStuck] = useState(false)
  const [ttsStuck, setTtsStuck] = useState(false)
  const [asrBusy, setAsrBusy] = useState(false)
  const [ttsBusy, setTtsBusy] = useState(false)
  const [loadBusyId, setLoadBusyId] = useState<string | null>(null)
  const android = canUseOnDeviceSpeechInfer()

  const refresh = useCallback(() => {
    if (canUseOnDeviceSpeechInfer()) {
      const engine = readOnDeviceSpeechEngineStatus()
      setEngineInstalled(Boolean(engine?.installed))
      const runtime = readOnDeviceSpeechRuntimeStatus()
      if (runtime) {
        setLoadedAsrPackId(runtime.loadedAsrPackId)
        setLoadedTtsPackId(runtime.loadedTtsPackId)
        setAsrStuck(runtime.asrStuck)
        setTtsStuck(runtime.ttsStuck)
        setAsrBusy(runtime.asrBusy)
        setTtsBusy(runtime.ttsBusy)
        setPrefs(
          reconcileSpeechPacksFromNative(runtime.installedPackIds, {
            allowEmpty: Boolean(engine) && !engine.installed,
          }),
        )
        return
      }
      setPrefs(loadSpeechOnDevicePrefs())
      return
    }
    setEngineInstalled(false)
    setLoadedAsrPackId('')
    setLoadedTtsPackId('')
    setPrefs(loadSpeechOnDevicePrefs())
  }, [])

  useEffect(() => {
    refresh()
    const onPref = () => setPrefs(loadSpeechOnDevicePrefs())
    const onIo = () => setIoPrefs(loadSpeechIoPrefs())
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onPref)
    window.addEventListener(SPEECH_IO_CHANGE_EVENT, onIo)
    window.addEventListener(ONDEVICE_MEMORY_STATUS_EVENT, refresh)
    const unsub = subscribeOnDeviceSpeechNative((ev) => {
      if (ev.event === 'status') {
        refresh()
        return
      }
      if (ev.event === 'progress' && ev.packId) {
        setBusy({
          packId: ev.packId,
          received: ev.received || 0,
          total: ev.total || 0,
        })
      }
      if (ev.event === 'done' && ev.packId) {
        setBusy(null)
        if (isSpeechEnginePackId(ev.packId)) {
          setEngineInstalled(true)
        } else if (isEmotionEnginePackId(ev.packId)) {
          markSpeechPackInstalled(emotionRuntimeId, { select: false })
        } else {
          noteModuleInstalled(ev.packId)
          if (isOnDeviceTtsPluginId(ev.packId)) {
            const loaded =
              (canUseOnDeviceSpeechInfer()
                ? readOnDeviceSpeechRuntimeStatus()?.loadedTtsPackId
                : '') || ''
            const releaseId = ttsPackToReleaseOnSwitch(ev.packId, loaded)
            const release = releaseId ? getSpeechPack(releaseId) : undefined
            if (release) {
              try {
                unloadOnDeviceSpeechPack(release.id)
              } catch {
                /* switch still saved; advanced can unload */
              }
            }
          }
        }
        refresh()
        void syncHostSpeechToGatewayIfReady()
        setError('')
      }
      if (ev.event === 'error') {
        setBusy(null)
        setError(
          fail(
            { message: ev.error, detail: ev.detail },
            t('settings.speech.downloadFailed'),
          ),
        )
      }
    })
    return () => {
      window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onPref)
      window.removeEventListener(SPEECH_IO_CHANGE_EVENT, onIo)
      window.removeEventListener(ONDEVICE_MEMORY_STATUS_EVENT, refresh)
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

  useEffect(() => {
    if (!canUseSpeechImeHost()) return
    const asr = loadSpeechOnDevicePrefs().speechAsrPluginId
    try {
      syncSpeechImePrefs({
        asrPackId: isOnDeviceAsrPluginId(asr) ? asr : '',
        presenceLevel: loadSpeechIoPrefs().asrPresenceLevel,
      })
    } catch {
      /* IME host already journals RPC / bridge failures */
    }
  }, [])

  const stuck = asrStuck || ttsStuck

  const applyRuntime = (runtime: {
    loadedAsrPackId: string
    loadedTtsPackId: string
    asrStuck?: boolean
    ttsStuck?: boolean
    asrBusy?: boolean
    ttsBusy?: boolean
  }) => {
    setLoadedAsrPackId(runtime.loadedAsrPackId)
    setLoadedTtsPackId(runtime.loadedTtsPackId)
    if (typeof runtime.asrStuck === 'boolean') setAsrStuck(runtime.asrStuck)
    if (typeof runtime.ttsStuck === 'boolean') setTtsStuck(runtime.ttsStuck)
    if (typeof runtime.asrBusy === 'boolean') setAsrBusy(runtime.asrBusy)
    if (typeof runtime.ttsBusy === 'boolean') setTtsBusy(runtime.ttsBusy)
    emitMemoryStatusChanged()
  }

  const onLoadPack = (pack: SpeechPack) => {
    setError('')
    if (!android) {
      setError(t('settings.speech.androidOnly'))
      return
    }
    setLoadBusyId(pack.id)
    void (async () => {
      try {
        const runtime = await loadOnDeviceSpeechPack(pack.id)
        noteSpeechPackUserManaged(pack.id)
        if (isOnDeviceAsrPluginId(pack.id)) {
          saveSpeechOnDevicePrefs({ speechAsrPluginId: pack.id, pinLocalAsr: true })
          if (canUseSpeechImeHost()) {
            try {
              syncSpeechImePrefs({ asrPackId: pack.id })
            } catch {
              /* IME host already journals RPC / bridge failures */
            }
          }
        }
        if (isOnDeviceTtsPluginId(pack.id)) {
          releaseTtsOnSwitch(pack.id)
          saveSpeechOnDevicePrefs({ speechTtsPluginId: pack.id, pinLocalTts: true })
        }
        applyRuntime(runtime)
        setPrefs(loadSpeechOnDevicePrefs())
        void syncHostSpeechToGatewayIfReady()
      } catch (err) {
        setError(fail(err, t('settings.speech.loadFailed')))
        refresh()
      } finally {
        setLoadBusyId(null)
      }
    })()
  }

  const onUnloadPack = (pack: SpeechPack) => {
    setError('')
    if (!android) {
      setError(t('settings.speech.androidOnly'))
      return
    }
    try {
      applyRuntime(unloadOnDeviceSpeechPack(pack.id))
      noteSpeechPackUserManaged(pack.id)
    } catch (err) {
      setError(fail(err, t('settings.ondeviceMemory.actionFailed')))
      refresh()
    }
  }

  const releaseTtsOnSwitch = (nextTtsId: string) => {
    const releaseId = ttsPackToReleaseOnSwitch(nextTtsId, loadedTtsPackId)
    const pack = releaseId ? getSpeechPack(releaseId) : undefined
    if (pack) onUnloadPack(pack)
  }

  const confirmRemove = () => {
    if (removeEngine) {
      try {
        if (android) removeOnDevicePack(SPEECH_ENGINE_PACK_ID)
        setEngineInstalled(false)
        refresh()
        void syncHostSpeechToGatewayIfReady()
      } catch (err) {
        setError(fail(err, t('settings.speech.downloadFailed')))
      }
      setRemoveEngine(false)
      return
    }
    if (removeEmotionEngine) {
      try {
        if (android) removeOnDevicePack(EMOTION_ENGINE_PACK_ID)
        markSpeechPackRemoved(emotionRuntimeId)
        refresh()
        void syncHostSpeechToGatewayIfReady()
      } catch (err) {
        setError(fail(err, t('settings.speech.downloadFailed')))
      }
      setRemoveEmotionEngine(false)
      return
    }
  }

  const onDownloadEngine = () => {
    setError('')
    if (!android) {
      setError(t('settings.speech.androidOnly'))
      return
    }
    try {
      setBusy({ packId: SPEECH_ENGINE_PACK_ID, received: 0, total: activeSpeechEngineBytes() })
      queueOnDevicePackDownload(SPEECH_ENGINE_PACK_ID)
    } catch (err) {
      setBusy(null)
      setError(fail(err, t('settings.speech.downloadFailed')))
    }
  }

  const onDownloadEmotionEngine = () => {
    setError('')
    if (!android) {
      setError(t('settings.speech.androidOnly'))
      return
    }
    try {
      setBusy({
        packId: EMOTION_ENGINE_PACK_ID,
        received: 0,
        total: EMOTION_ENGINE_BYTES,
      })
      startOnDevicePackDownload(EMOTION_ENGINE_PACK_ID)
    } catch (err) {
      setBusy(null)
      setError(fail(err, t('settings.speech.downloadFailed')))
    }
  }

  const onCancelDownload = () => {
    if (!busy?.packId) return
    try {
      cancelOnDevicePackDownload(
        isEmotionEnginePackId(busy.packId) ? emotionRuntimeId : busy.packId,
      )
      setBusy(null)
    } catch (err) {
      setError(fail(err, t('settings.speech.downloadFailed')))
    }
  }

  const packTitle = (id: string) =>
    id && getSpeechPack(id) ? t(`settings.speech.pack.${id}.title`) : id

  const selectedAsrId = isOnDeviceAsrPluginId(prefs.speechAsrPluginId)
    ? prefs.speechAsrPluginId
    : ''
  const selectedTtsId = isOnDeviceTtsPluginId(prefs.speechTtsPluginId)
    ? prefs.speechTtsPluginId
    : ''
  const asrInstalled = Boolean(
    selectedAsrId && prefs.installedPackIds.includes(selectedAsrId),
  )
  const ttsInstalled = Boolean(
    selectedTtsId && prefs.installedPackIds.includes(selectedTtsId),
  )
  const asrDetail = asrStuck
    ? t('settings.speech.stuck')
    : loadedAsrPackId
      ? t(asrBusy ? 'settings.speech.runningBusy' : 'settings.speech.running', {
          name: packTitle(loadedAsrPackId),
        })
      : t('settings.speech.notRunning')
  const ttsDetail = ttsStuck
    ? t('settings.speech.stuck')
    : loadedTtsPackId
      ? t(ttsBusy ? 'settings.speech.runningBusy' : 'settings.speech.running', {
          name: packTitle(loadedTtsPackId),
        })
      : t('settings.speech.notRunning')

  const packPreview = (pack: SpeechPack) => {
    const selected =
      pack.kind === 'asr'
        ? prefs.speechAsrPluginId === pack.id
        : prefs.speechTtsPluginId === pack.id
    const installed = prefs.installedPackIds.includes(pack.id)
    const published = isSpeechPackPublished(pack)
    if (
      busy?.packId === pack.id ||
      (pack.id !== emotionRuntimeId && busy?.packId === SPEECH_ENGINE_PACK_ID) ||
      (pack.id === emotionRuntimeId && isEmotionEnginePackId(busy?.packId))
    ) {
      const label =
        busy?.packId === SPEECH_ENGINE_PACK_ID
          ? t('settings.speech.engineDownloading')
          : isEmotionEnginePackId(busy?.packId)
            ? t('settings.speech.emotionEngineDownloading')
            : t('settings.modules.status.modelDownloading')
      const pct =
        busy && busy.total > 0
          ? ` ${Math.min(99, Math.round((busy.received / busy.total) * 100))}%`
          : ''
      return `${label}${pct}`
    }
    if (!published) return t('settings.speech.unpublished')
    if (!installed) {
      return t('settings.speech.notDownloaded', { mb: String(formatSpeechPackMb(pack.bytes)) })
    }
    if (selected) return t('settings.speech.inUse')
    if (pack.id === DEFAULT_ONDEVICE_ASR_ID || pack.id === DEFAULT_ONDEVICE_TTS_ID) {
      return t('settings.speech.suitable')
    }
    return t('settings.speech.installed')
  }

  const openEngineItem = (_kind: 'asr' | 'tts', id: string) => {
    onNavigate('modules-item', {
      speechItemId: id,
      moduleId: id,
    })
  }

  const renderEngineList = (kind: 'asr' | 'tts') => {
    if (kind === 'tts' && !visibleGenerationPurpose('speech_synthesis')) return null
    const cloudId = kind === 'asr' ? SPEECH_ASR_CLOUD_ID : SPEECH_TTS_CLOUD_ID
    const selectedId = kind === 'asr' ? prefs.speechAsrPluginId : prefs.speechTtsPluginId
    return (
      <SettingsGroup>
        <SettingsNavRow
          title={t(kind === 'asr' ? 'settings.speech.cloudAsrTitle' : 'settings.speech.cloudTtsTitle')}
          preview={t(kind === 'asr' ? 'settings.speech.cloudAsr' : 'settings.speech.cloudTts')}
          active={selectedId === cloudId}
          onClick={() => openEngineItem(kind, cloudId)}
        />
        {onDeviceModelSettings
          ? SPEECH_PACKS.filter((pack) => pack.kind === kind).map((pack) => (
              <SettingsNavRow
                key={pack.id}
                title={t(`settings.speech.pack.${pack.id}.title`)}
                preview={packPreview(pack)}
                active={selectedId === pack.id && prefs.installedPackIds.includes(pack.id)}
                onClick={() => openEngineItem(kind, pack.id)}
              />
            ))
          : null}
      </SettingsGroup>
    )
  }

  const renderEngineItem = (kind: 'asr' | 'tts') => {
    const id = speechItemId || ''
    const cloudId = kind === 'asr' ? SPEECH_ASR_CLOUD_ID : SPEECH_TTS_CLOUD_ID
    if (id === cloudId) {
      return (
        <SettingsGroup>
          <SettingsGroupItem>
            <div className="settings-status-block">
              <p className="settings-section-preview">
                {t(kind === 'asr' ? 'settings.speech.cloudAsr' : 'settings.speech.cloudTts')}
              </p>
            </div>
          </SettingsGroupItem>
        </SettingsGroup>
      )
    }
    const pack = getSpeechPack(id)
    if (!pack || pack.kind !== kind) return null
    const installed = prefs.installedPackIds.includes(pack.id)
    const sources = resolveSpeechPackSourceUrls(pack)
    const instructVoice = pack.id === emotionRuntimeId
    return (
      <>
        {instructVoice ? (
          <SettingsGroup>
            <SettingsNavRow
              title={t('settings.speech.emotionEngine')}
              preview={
                isEmotionEnginePackId(busy?.packId)
                  ? t('settings.speech.emotionEngineDownloading')
                  : installed
                    ? t('settings.speech.emotionEngineInstalled')
                    : t('settings.speech.emotionEnginePending', {
                        mb: String(formatEmotionEngineMb()),
                      })
              }
              onClick={() => onNavigate('speech-emotion-engine')}
            />
          </SettingsGroup>
        ) : null}
        <PackSourceLinks bare pocket={sources.pocket} original={sources.original} />
      </>
    )
  }

  const instructPack = SPEECH_PACKS.find((p) => p.id === emotionRuntimeId)
  const showEmotionChips = pluginSupportsTtsEmotion(prefs.speechTtsPluginId)
  const emotionPreparing =
    prefs.speechTtsPluginId === emotionRuntimeId &&
    loadedTtsPackId !== emotionRuntimeId
  const emotionInstalled = prefs.installedPackIds.includes(emotionRuntimeId)
  const emotionLoaded = loadedTtsPackId === emotionRuntimeId
  const emotionEngineBusy = isEmotionEnginePackId(busy?.packId)
  const emotionEngineMb = String(formatEmotionEngineMb())
  const emotionEnginePreview = emotionEngineBusy
    ? t('settings.speech.emotionEngineDownloading')
    : emotionInstalled
      ? emotionLoaded
        ? t('settings.speech.loaded')
        : t('settings.speech.emotionEngineInstalled')
      : t('settings.speech.emotionEnginePending', { mb: emotionEngineMb })
  const emotionRuntimeDetail = ttsStuck
    ? t('settings.speech.stuck')
    : emotionLoaded
      ? t(ttsBusy ? 'settings.speech.runningBusy' : 'settings.speech.running', {
          name: t('settings.speech.emotionEngine'),
        })
      : t('settings.speech.notRunning')

  const advancedBody = (
    <>
      {android ? (
        <SettingsGroup title={t('settings.speech.runtime')}>
          <OnDeviceRuntimeRow
            title={t('settings.ondeviceMemory.asrLoaded')}
            detail={asrDetail}
            stuck={asrStuck}
            busy={asrBusy}
            canLoad={asrInstalled && !loadedAsrPackId}
            canUnload={Boolean(loadedAsrPackId)}
            loadBusy={Boolean(loadBusyId)}
            loadLabel={t('settings.speech.load')}
            loadingLabel={t('settings.speech.loading')}
            unloadLabel={t('settings.speech.unload')}
            stuckHint={t('settings.speech.stuckHint')}
            onLoad={() => {
              const pack = SPEECH_PACKS.find((p) => p.id === (loadedAsrPackId || selectedAsrId))
              if (pack) onLoadPack(pack)
            }}
            onUnload={() => {
              const pack = SPEECH_PACKS.find((p) => p.id === loadedAsrPackId)
              if (pack) onUnloadPack(pack)
            }}
          />
          <OnDeviceRuntimeRow
            title={t('settings.ondeviceMemory.ttsLoaded')}
            detail={ttsDetail}
            stuck={ttsStuck}
            busy={ttsBusy}
            canLoad={ttsInstalled && !loadedTtsPackId}
            canUnload={Boolean(loadedTtsPackId)}
            loadBusy={Boolean(loadBusyId)}
            loadLabel={t('settings.speech.load')}
            loadingLabel={t('settings.speech.loading')}
            unloadLabel={t('settings.speech.unload')}
            stuckHint={t('settings.speech.stuckHint')}
            onLoad={() => {
              const pack = SPEECH_PACKS.find((p) => p.id === (loadedTtsPackId || selectedTtsId))
              if (pack) onLoadPack(pack)
            }}
            onUnload={() => {
              const pack = SPEECH_PACKS.find((p) => p.id === loadedTtsPackId)
              if (pack) onUnloadPack(pack)
            }}
          />
        </SettingsGroup>
      ) : null}
      {android ? (
        <SettingsGroup>
          <SettingsNavRow
            title={t('settings.speech.engine')}
            preview={
              engineInstalled
                ? t('settings.speech.engineInstalled')
                : busy?.packId === SPEECH_ENGINE_PACK_ID
                  ? t('settings.speech.engineDownloading')
                  : t('settings.speech.enginePending', { mb: String(formatSpeechEngineMb()) })
            }
            onClick={() => onNavigate('speech-engine')}
          />
          <SettingsNavRow
            title={t('settings.speech.emotionEngine')}
            preview={emotionEnginePreview}
            onClick={() => onNavigate('speech-emotion-engine')}
          />
        </SettingsGroup>
      ) : null}
      <OnDeviceRuntimeLogPanel compact kinds={['asr', 'tts', 'engine']} />
    </>
  )

  const micBody = (
    <SettingsGroup footer={t('settings.speech.micLevelHint')}>
      <SettingsGroupItem>
        <div className="speech-mic-band">
          <SettingsSlider
            min={ASR_PRESENCE_LEVEL_MIN}
            max={ASR_PRESENCE_LEVEL_MAX}
            step={1}
            value={presenceDraft}
            label={t('settings.speech.micFloor', { value: String(presenceDraft) })}
            onChange={(next) => {
              const band = clampAsrPresenceBand(next, ceilDraft, 'floor')
              setPresenceDraft(band.floor)
              setCeilDraft(band.ceil)
            }}
            onCommit={(next) => {
              const band = clampAsrPresenceBand(next, ceilDraft, 'floor')
              setPresenceDraft(band.floor)
              setCeilDraft(band.ceil)
              setIoPrefs(
                saveSpeechIoPrefs({
                  asrPresenceLevel: band.floor,
                  asrPresenceCeil: band.ceil,
                }),
              )
              if (canUseSpeechImeHost()) {
                try {
                  syncSpeechImePrefs({ presenceLevel: band.floor })
                } catch {
                  /* host slider still saved */
                }
              }
            }}
          />
          <SettingsSlider
            min={ASR_PRESENCE_LEVEL_MIN}
            max={ASR_PRESENCE_LEVEL_MAX}
            step={1}
            value={ceilDraft}
            label={t('settings.speech.micCeil', { value: String(ceilDraft) })}
            onChange={(next) => {
              const band = clampAsrPresenceBand(presenceDraft, next, 'ceil')
              setPresenceDraft(band.floor)
              setCeilDraft(band.ceil)
            }}
            onCommit={(next) => {
              const band = clampAsrPresenceBand(presenceDraft, next, 'ceil')
              setPresenceDraft(band.floor)
              setCeilDraft(band.ceil)
              setIoPrefs(
                saveSpeechIoPrefs({
                  asrPresenceLevel: band.floor,
                  asrPresenceCeil: band.ceil,
                }),
              )
            }}
          />
        </div>
        <LiveMicMeter
          rms={liveRms}
          floorRms={speechRmsForPresenceLevel(presenceDraft)}
          ceilRms={speechRmsForCeilingLevel(ceilDraft)}
          active={meterActive}
        />
      </SettingsGroupItem>
    </SettingsGroup>
  )

  const emotionEngineBody = (
    <>
      <SettingsGroup>
        {emotionInstalled ? (
          <OnDeviceRuntimeRow
            title={t('settings.speech.emotionEngine')}
            detail={emotionRuntimeDetail}
            stuck={ttsStuck}
            busy={ttsBusy}
            canLoad={!emotionLoaded}
            canUnload={emotionLoaded}
            loadBusy={Boolean(loadBusyId)}
            loadLabel={t('settings.speech.load')}
            loadingLabel={t('settings.speech.loading')}
            unloadLabel={t('settings.speech.unload')}
            stuckHint={t('settings.speech.stuckHint')}
            onLoad={() => {
              if (instructPack) onLoadPack(instructPack)
            }}
            onUnload={() => {
              if (instructPack) onUnloadPack(instructPack)
            }}
          />
        ) : emotionEngineBusy ? (
          <SettingsActionRow
            title={t('settings.speech.cancelDownload')}
            preview={
              busy && busy.total > 0
                ? `${t('settings.speech.emotionEngineDownloading')} ${Math.min(99, Math.round((busy.received / busy.total) * 100))}%`
                : t('settings.speech.emotionEngineDownloading')
            }
            onClick={onCancelDownload}
          />
        ) : (
          <SettingsActionRow
            title={t('settings.speech.emotionEngineDownloadMb', { mb: emotionEngineMb })}
            disabled={!android}
            onClick={onDownloadEmotionEngine}
          />
        )}
      </SettingsGroup>
      {emotionInstalled ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.speech.remove')}
            danger
            onClick={() => setRemoveEmotionEngine(true)}
          />
        </SettingsGroup>
      ) : null}
      <PackSourceLinks
        bare
        pocket={EMOTION_ENGINE_SOURCE_URLS.pocket}
        original={EMOTION_ENGINE_SOURCE_URLS.original}
      />
    </>
  )

  const engineMb = String(formatSpeechEngineMb())
  const engineBody = (
    <>
      <SettingsGroup
        footer={
          engineInstalled || busy?.packId === SPEECH_ENGINE_PACK_ID
            ? undefined
            : t('settings.speech.enginePending', { mb: engineMb })
        }
      >
        {engineInstalled ? (
          <SettingsGroupItem>
            <div className="settings-status-block">
              <p className="settings-section-preview">{t('settings.speech.engineInstalled')}</p>
            </div>
          </SettingsGroupItem>
        ) : busy?.packId === SPEECH_ENGINE_PACK_ID ? (
          <SettingsActionRow
            title={t('settings.speech.cancelDownload')}
            preview={
              busy.total > 0
                ? `${t('settings.speech.engineDownloading')} ${Math.min(99, Math.round((busy.received / busy.total) * 100))}%`
                : t('settings.speech.engineDownloading')
            }
            onClick={onCancelDownload}
          />
        ) : (
          <SettingsActionRow
            title={t('settings.speech.engineDownloadMb', { mb: engineMb })}
            disabled={!android}
            onClick={onDownloadEngine}
          />
        )}
      </SettingsGroup>
      {engineInstalled ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.speech.remove')}
            danger
            onClick={() => setRemoveEngine(true)}
          />
        </SettingsGroup>
      ) : null}
      <PackSourceLinks
        bare
        pocket={SPEECH_ENGINE_SOURCE_URLS.pocket}
        original={SPEECH_ENGINE_SOURCE_URLS.original}
      />
    </>
  )

  const hubBody = (
    <>
      {stuck ? (
        <p className="settings-error" role="alert">{t('settings.speech.stuckBanner')}</p>
      ) : null}
      <SettingsGroup title={t('settings.speech.prefer')}>
        <SettingsToggleRow
          title={t('settings.speech.preferInput')}
          checked={ioPrefs.preferVoiceInput}
          onChange={(on) => {
            setIoPrefs(
              saveSpeechIoPrefs({
                preferVoiceInput: on,
                ioAsked: true,
              }),
            )
          }}
        />
        {visibleGenerationPurpose('speech_synthesis') ? (
          <SettingsToggleRow
            title={t('settings.speech.preferPlayback')}
            checked={ioPrefs.preferVoicePlayback}
            onChange={(on) => {
              setIoPrefs(
                saveSpeechIoPrefs({
                  preferVoicePlayback: on,
                  ioAsked: true,
                }),
              )
            }}
          />
        ) : null}
      </SettingsGroup>
      {visibleGenerationPurpose('speech_synthesis') ? (
        <SpeechSettingsVoiceSection
          showEmotionChips={showEmotionChips}
          emotionPreparing={emotionPreparing}
          onOpenInstructPack={
            instructPack ? () => onNavigate('speech-emotion-engine') : undefined
          }
          onMessage={onMessage}
        />
      ) : null}
      <SpeechSettingsTestSection onMessage={onMessage} />
      <SettingsGroup>
        <SettingsNavRow
          title={t('settings.speech.micLevel')}
          onClick={() => onNavigate('speech-mic')}
        />
        {onDeviceModelSettings ? (
          <SettingsNavRow
            title={t('settings.speech.advanced')}
            preview={stuck ? t('settings.speech.stuck') : undefined}
            onClick={() =>
              onNavigate('modules-item', { moduleId: LLM_ENGINE_PACK_ID })
            }
          />
        ) : null}
      </SettingsGroup>
    </>
  )

  const storeSafeSection =
    onDeviceModelSettings ||
    section === 'hub' ||
    section === 'input' ||
    section === 'output' ||
    section === 'mic' ||
    ((section === 'input-item' || section === 'output-item') &&
      (speechItemId === SPEECH_ASR_CLOUD_ID ||
        speechItemId === SPEECH_TTS_CLOUD_ID))
      ? section
      : 'hub'

  const sectionBody =
    storeSafeSection === 'hub'
      ? hubBody
      : storeSafeSection === 'input'
        ? renderEngineList('asr')
        : storeSafeSection === 'output'
          ? renderEngineList('tts')
          : storeSafeSection === 'input-item'
            ? renderEngineItem('asr')
            : storeSafeSection === 'output-item'
              ? renderEngineItem('tts')
              : storeSafeSection === 'mic'
                ? micBody
                : storeSafeSection === 'engine'
                  ? engineBody
                  : storeSafeSection === 'emotion-engine'
                    ? emotionEngineBody
                    : advancedBody

  return (
    <div className="settings-groups">
      {error ? (
        <p className="settings-error" role="alert">{error}</p>
      ) : null}
      {sectionBody}
      {removeEngine || removeEmotionEngine ? (
        <Modal
          title={t('settings.speech.remove')}
          danger
          confirmLabel={t('settings.speech.remove')}
          onConfirm={confirmRemove}
          onCancel={() => {
            setRemoveEngine(false)
            setRemoveEmotionEngine(false)
          }}
        >
          <p>
            {removeEngine
              ? t('settings.speech.removeEngineConfirm')
              : removeEmotionEngine
                ? t('settings.speech.removeEmotionEngineConfirm')
                : t('settings.speech.removeConfirm')}
          </p>
        </Modal>
      ) : null}
    </div>
  )
}
