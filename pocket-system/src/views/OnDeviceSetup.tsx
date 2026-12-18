import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { useT } from '../lib/i18n/react'
import { formatOnDeviceModelMb } from '../lib/llm/ondevice/catalog.ts'
import {
  formatLlmEngineMb,
  LLM_ENGINE_PACK_ID,
} from '../lib/llm/ondevice/engine.ts'
import {
  canUseOnDeviceLlm,
  listOnDeviceModelsFromNative,
  readOnDeviceLlmEngineStatus,
  readOnDeviceRecommend,
} from '../lib/llm/ondevice/infer.ts'
import { loadOnDeviceLlmPrefs } from '../lib/llm/ondevice/prefs.ts'
import { dismissOnDevicePrompt } from '../lib/firstRun/state.ts'
import {
  buildDefaultSetupJobs,
  estimateDefaultStackBytes,
  resolveDefaultOnDeviceStack,
} from '../lib/ondevice/defaultStack.ts'
import {
  formatModuleListDownloadLabel,
  moduleListDownloadStatus,
} from '../lib/ondevice/moduleListStatus.ts'
import { markOnDeviceSetupSettled } from '../lib/ondevice/setupState.ts'
import { ensureOnDeviceMemoryManager } from '../lib/ondevice/memoryManager.ts'
import {
  bindHostSetupQueueNative,
  getHostSetupQueue,
  type SetupQueueSnapshot,
} from '../lib/ondevice/setupQueue.ts'
import {
  formatSpeechEngineMb,
  SPEECH_ENGINE_PACK_ID,
} from '../lib/speech/speechBridge.generated.ts'
import {
  canUseOnDeviceSpeechInfer,
  listOnDeviceSpeechPacksFromNative,
  readOnDeviceSpeechEngineStatus,
} from '../lib/speech/speechBridge.generated.ts'
import { formatSpeechPackMb } from '../lib/speech/speechBridge.generated.ts'
import {
  SPEECH_ONDEVICE_CHANGE_EVENT,
  loadSpeechOnDevicePrefs,
} from '../lib/speech/speechBridge.generated.ts'

type ItemStatus = 'pending' | 'waiting' | 'downloading' | 'loading' | 'done'

export function OnDeviceSetup(props: {
  onContinue: () => void
  onDecline?: () => void
  firstRunPending?: boolean
}) {
  const t = useT()
  const fail = useCallback(
    (err: unknown, fallback: string) =>
      recordAndKeepMessage(err, fallback, { kind: 'host', tags: ['ondevice-setup'] }),
    [],
  )
  const recommend = useMemo(
    () =>
      canUseOnDeviceLlm()
        ? readOnDeviceRecommend()
        : { recommendedIds: [], totalRamMb: 0, abi: '', availMb: 0, available: false },
    [],
  )
  const stack = useMemo(
    () =>
      resolveDefaultOnDeviceStack({
        abi: recommend.abi,
        totalRamMb: recommend.totalRamMb,
      }),
    [recommend],
  )
  const [engineInstalled, setEngineInstalled] = useState(
    () => Boolean(readOnDeviceSpeechEngineStatus()?.installed),
  )
  const [llmEngineInstalled, setLlmEngineInstalled] = useState(
    () => Boolean(readOnDeviceLlmEngineStatus(LLM_ENGINE_PACK_ID)?.installed),
  )
  const [installedSpeech, setInstalledSpeech] = useState(
    () => loadSpeechOnDevicePrefs().installedPackIds,
  )
  const [installedSlm, setInstalledSlm] = useState(
    () => loadOnDeviceLlmPrefs().installedModelIds,
  )
  const [snap, setSnap] = useState<SetupQueueSnapshot>(() => getHostSetupQueue().snapshot())
  const [error, setError] = useState('')
  const acceptedRef = useRef(false)
  const finishingRef = useRef(false)

  const refreshInstalled = useCallback(() => {
    if (canUseOnDeviceSpeechInfer()) {
      setEngineInstalled(Boolean(readOnDeviceSpeechEngineStatus()?.installed))
      const native = listOnDeviceSpeechPacksFromNative()
      if (native) setInstalledSpeech(native)
      else setInstalledSpeech(loadSpeechOnDevicePrefs().installedPackIds)
    }
    if (canUseOnDeviceLlm()) {
      setLlmEngineInstalled(Boolean(readOnDeviceLlmEngineStatus(LLM_ENGINE_PACK_ID)?.installed))
      const native = listOnDeviceModelsFromNative()
      if (native.length) setInstalledSlm(native)
      else setInstalledSlm(loadOnDeviceLlmPrefs().installedModelIds)
    }
  }, [])

  useEffect(() => {
    refreshInstalled()
    const onChange = () => refreshInstalled()
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onChange)
    return () => window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onChange)
  }, [refreshInstalled])

  const installedEngineIds = useMemo(() => {
    const ids: string[] = []
    if (engineInstalled) ids.push(SPEECH_ENGINE_PACK_ID)
    if (llmEngineInstalled) ids.push(LLM_ENGINE_PACK_ID)
    return ids
  }, [engineInstalled, llmEngineInstalled])
  const pendingJobs = useMemo(
    () =>
      stack
        ? buildDefaultSetupJobs({
            stack,
            installedSpeechIds: installedSpeech,
            installedSlmIds: installedSlm,
            installedEngineIds,
          })
        : [],
    [stack, installedSpeech, installedSlm, installedEngineIds],
  )
  const totalMb = stack
    ? formatOnDeviceModelMb(
        estimateDefaultStackBytes(stack, {
          speechEngine: engineInstalled,
          llmEngine: llmEngineInstalled,
        }),
      )
    : 0
  const slmMb = stack?.slm ? formatOnDeviceModelMb(stack.slm.sizeBytes) : 0
  const running = snap.activeIndex >= 0

  const finish = useCallback(() => {
    if (finishingRef.current) return
    finishingRef.current = true
    markOnDeviceSetupSettled()
    dismissOnDevicePrompt()
    props.onContinue()
  }, [props])

  useEffect(() => {
    const stopMem = ensureOnDeviceMemoryManager()
    const unbind = bindHostSetupQueueNative()
    const unsub = getHostSetupQueue().subscribe((next) => {
      setSnap(next)
      refreshInstalled()
      const failed = next.items.find((row) => row.phase === 'error' && row.error !== 'cancelled')
      if (failed) {
        setError(fail(failed.error, t('chrome.ondeviceSetup.failed')))
      }
      if (
        acceptedRef.current &&
        next.items.length > 0 &&
        next.activeIndex < 0 &&
        next.items.every((row) => row.phase === 'done')
      ) {
        finish()
      }
    })
    return () => {
      unsub()
      unbind()
      stopMem()
    }
  }, [fail, finish, refreshInstalled, t])

  const onAccept = () => {
    setError('')
    acceptedRef.current = true
    if (!pendingJobs.length) {
      finish()
      return
    }
    getHostSetupQueue().enqueue(pendingJobs)
  }

  const onSkip = () => {
    getHostSetupQueue().cancelRemaining()
    if (props.firstRunPending && props.onDecline) {
      props.onDecline()
      return
    }
    finish()
  }

  const itemStatus = (id: string | null, installed: boolean): ItemStatus => {
    if (!id) return 'done'
    const row = snap.items.find((item) => item.id === id)
    if (installed) {
      if (row?.phase === 'loading') return 'loading'
      if (row?.phase === 'done' || !row) return 'done'
    }
    if (!row) return 'pending'
    if (row.phase === 'downloading') return 'downloading'
    if (row.phase === 'loading') return 'loading'
    if (row.phase === 'queued') return 'waiting'
    if (row.phase === 'done') return 'done'
    return 'pending'
  }

  const setupDownloadCopy = {
    engine: t('chrome.ondeviceSetup.engineDownloading'),
    enginePct: (pct: number) =>
      t('chrome.ondeviceSetup.engineDownloadingPct', { pct: String(pct) }),
    model: t('chrome.ondeviceSetup.modelDownloading'),
    modelPct: (pct: number) =>
      t('chrome.ondeviceSetup.modelDownloadingPct', { pct: String(pct) }),
    waiting: t('chrome.ondeviceSetup.itemWaiting'),
    loading: t('chrome.ondeviceSetup.itemLoading'),
  }

  const statusLabel = (status: ItemStatus, id: string) => {
    if (status === 'done') return t('chrome.ondeviceSetup.itemDone')
    const label = formatModuleListDownloadLabel(
      id,
      moduleListDownloadStatus(id, snap),
      setupDownloadCopy,
    )
    if (label) return label
    return t('chrome.ondeviceSetup.itemPending')
  }

  const activeJob = snap.activeIndex >= 0 ? snap.items[snap.activeIndex] : undefined
  const runningLabel = activeJob
    ? formatModuleListDownloadLabel(
        activeJob.id,
        moduleListDownloadStatus(activeJob.id, snap),
        setupDownloadCopy,
      )
    : ''

  if (!stack) return null

  return (
    <div className="page page-with-hero">
      <section className="hero-panel">
        <div className="hero-head">
          <div className="brand-mark">{t('chrome.brand.mark')}</div>
          <LanguageSwitch />
        </div>
        <div className="hero-body">
          <h1>{t('chrome.ondeviceSetup.title')}</h1>
          <p>
            {t(
              props.firstRunPending
                ? 'chrome.ondeviceSetup.firstRunBody'
                : 'chrome.ondeviceSetup.body',
            )}
          </p>
          <ul className="setup-stack">
            <li className="setup-stack-item">
              <div>
                <h3>{t('chrome.ondeviceSetup.speechEngine')}</h3>
                <p>
                  {t('chrome.ondeviceSetup.sizeMb', {
                    mb: String(formatSpeechEngineMb()),
                  })}
                </p>
              </div>
              <span className="setup-stack-status">
                {statusLabel(
                  itemStatus(SPEECH_ENGINE_PACK_ID, engineInstalled),
                  SPEECH_ENGINE_PACK_ID,
                )}
              </span>
            </li>
            {stack.slm ? (
              <li className="setup-stack-item">
                <div>
                  <h3>{t('chrome.ondeviceSetup.llmEngine')}</h3>
                  <p>
                    {t('chrome.ondeviceSetup.sizeMb', {
                      mb: String(formatLlmEngineMb()),
                    })}
                  </p>
                </div>
                <span className="setup-stack-status">
                  {statusLabel(
                    itemStatus(LLM_ENGINE_PACK_ID, llmEngineInstalled),
                    LLM_ENGINE_PACK_ID,
                  )}
                </span>
              </li>
            ) : null}
            {stack.slm ? (
              <li className="setup-stack-item">
                <div>
                  <h3>{t('chrome.ondeviceSetup.slm')}</h3>
                  <p>
                    {t(stack.slm.titleKey)} · {t('chrome.ondeviceSetup.sizeMb', { mb: String(slmMb) })}
                  </p>
                </div>
                <span className="setup-stack-status">
                  {statusLabel(itemStatus(stack.slm.id, installedSlm.includes(stack.slm.id)), stack.slm.id)}
                </span>
              </li>
            ) : null}
            <li className="setup-stack-item">
              <div>
                <h3>{t('chrome.ondeviceSetup.asr')}</h3>
                <p>
                  {t(`settings.speech.pack.${stack.asr.id}.title`)} ·{' '}
                  {t('chrome.ondeviceSetup.sizeMb', {
                    mb: String(formatSpeechPackMb(stack.asr.bytes)),
                  })}
                </p>
              </div>
              <span className="setup-stack-status">
                {statusLabel(
                  itemStatus(stack.asrId, installedSpeech.includes(stack.asrId)),
                  stack.asrId,
                )}
              </span>
            </li>
            <li className="setup-stack-item">
              <div>
                <h3>{t('chrome.ondeviceSetup.tts')}</h3>
                <p>
                  {t(`settings.speech.pack.${stack.tts.id}.title`)} ·{' '}
                  {t('chrome.ondeviceSetup.sizeMb', {
                    mb: String(formatSpeechPackMb(stack.tts.bytes)),
                  })}
                </p>
              </div>
              <span className="setup-stack-status">
                {statusLabel(
                  itemStatus(stack.ttsId, installedSpeech.includes(stack.ttsId)),
                  stack.ttsId,
                )}
              </span>
            </li>
          </ul>
          {error ? <p className="setup-stack-error">{error}</p> : null}
        </div>
        <div className="settings-actions">
          <Button variant="primary" onClick={onAccept} disabled={running}>
            {running
              ? runningLabel || t('chrome.ondeviceSetup.downloading')
              : t('chrome.ondeviceSetup.accept', { mb: String(totalMb) })}
          </Button>
          <Button variant="ghost" onClick={onSkip}>
            {t('chrome.ondeviceSetup.skip')}
          </Button>
        </div>
      </section>
    </div>
  )
}
