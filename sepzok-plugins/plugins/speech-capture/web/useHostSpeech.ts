import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchSpeechCatalog, isCloudEnabled } from '../../../src/lib/cloud/index.ts'
import { runOrWaitBootIdle } from '../../../src/lib/hostDockFirst.ts'
import {
  FIRST_RUN_CHANGE_EVENT,
  shouldForceCloudSpeech,
} from '../../../src/lib/firstRun/state.ts'
import { invokeHostSpeechRecognize } from './gatewaySpeechInvoke.ts'
import { CLOUD_SESSION_CHANGED_EVENT, getCloudSessionToken } from '../../../src/lib/cloud/prefs.ts'
import { readHostSpeechAsrPath } from '../../../src/lib/capability/hostAiPath.ts'
import { isOnDeviceAsrReady, loadSpeechOnDevicePrefs } from '../../ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { canUseOnDeviceSpeechInfer } from '../../ondevice-engine-sherpa/web/ondevice/infer.ts'
import { SPEECH_ONDEVICE_CHANGE_EVENT } from '../../ondevice-engine-sherpa/web/ondevice/prefs.ts'
import {
  SPEECH_IO_CHANGE_EVENT,
  loadSpeechIoPrefs,
} from '../../../src/lib/speech/ioPrefs.ts'
import {
  composerModeAfterIoChange,
  initialComposerMode,
  isSpeechAsrReady,
  resolveVoiceAvailable,
  type SpeechCatalogView,
  type VoiceComposerMode,
} from '../../../src/lib/speech/voiceComposer.ts'

// The catalog loads the host plugin registry, which imports this speech hook.
// Load it only when voice input actually needs the catalog.
async function ensureSpeechCatalog(): Promise<void> {
  const catalog = await import('../../../src/lib/speech/ensureSpeechCatalog.ts')
  return catalog.ensureSpeechCatalog()
}

function currentSpeechPath() {
  return readHostSpeechAsrPath(loadSpeechOnDevicePrefs(), {
    hasSession: Boolean(getCloudSessionToken()),
  })
}

function ondeviceAsrCounts(): boolean {
  if (shouldForceCloudSpeech()) return false
  if (currentSpeechPath() !== 'ondevice') return false
  return isOnDeviceAsrReady() && canUseOnDeviceSpeechInfer()
}

const UNAVAILABLE: SpeechCatalogView = {
  configured: false,
  tts: false,
  asr: false,
}

export function useHostSpeechInput(): {
  voiceAvailable: boolean
  cloudSpeechReady: boolean
  mode: VoiceComposerMode
  setMode: (mode: VoiceComposerMode) => void
  recognizeWav: (input: {
    audioBase64: string
    format: string
    sampleRate: number
  }) => Promise<string>
  ondeviceAsrReady: boolean
} {
  const [catalog, setCatalog] = useState<SpeechCatalogView | null>(null)
  const [ondeviceTick, setOndeviceTick] = useState(0)
  const ondeviceAsrReady = ondeviceAsrCounts()
  const cloudSpeechReady = isSpeechAsrReady(catalog)
  const voiceAvailable = resolveVoiceAvailable({
    catalog,
    ondeviceAsrReady,
    speechPath: currentSpeechPath(),
  })
  const availableRef = useRef(false)
  const preferInputRef = useRef(loadSpeechIoPrefs().preferVoiceInput)
  const [mode, setMode] = useState<VoiceComposerMode>(() =>
    initialComposerMode(false, preferInputRef.current),
  )

  const applyCatalog = useCallback(
    (next: SpeechCatalogView | null) => {
      const view = next ?? UNAVAILABLE
      const nextAvail = resolveVoiceAvailable({
        catalog: view,
        ondeviceAsrReady: ondeviceAsrCounts(),
        speechPath: currentSpeechPath(),
      })
      if (nextAvail && !availableRef.current) {
        setMode(initialComposerMode(true, loadSpeechIoPrefs().preferVoiceInput))
      }
      if (!nextAvail) setMode('text')
      availableRef.current = nextAvail
      setCatalog(view)
    },
    [],
  )

  const refresh = useCallback(async () => {
    const path = currentSpeechPath()
    if (path === 'ondevice') {
      applyCatalog(null)
      return
    }
    if (path === 'none' || !isCloudEnabled()) {
      applyCatalog(UNAVAILABLE)
      return
    }
    try {
      applyCatalog(await fetchSpeechCatalog())
    } catch {
      setCatalog((prev) => prev ?? UNAVAILABLE)
      if (!availableRef.current) setMode('text')
    }
  }, [applyCatalog])

  useEffect(() => {
    let cancelled = false
    const run = () => {
      if (cancelled) return
      void ensureSpeechCatalog().then(() => {
        if (!cancelled) void refresh()
      }).catch((error) => console.error('[speech] catalog load failed', error))
    }
    const onOndevice = () => setOndeviceTick((n) => n + 1)
    const onFirstRun = () => {
      setOndeviceTick((n) => n + 1)
      runOrWaitBootIdle(run, 'speech_host')
    }
    const onIo = () => {
      const nextPrefer = loadSpeechIoPrefs().preferVoiceInput
      const nextMode = composerModeAfterIoChange({
        voiceAvailable: availableRef.current,
        prevPreferInput: preferInputRef.current,
        nextPreferInput: nextPrefer,
      })
      preferInputRef.current = nextPrefer
      if (nextMode) setMode(nextMode)
      if (nextMode === 'voice') runOrWaitBootIdle(run, 'speech_host')
    }
    const onCloud = () => runOrWaitBootIdle(run, 'speech_host')
    window.addEventListener(CLOUD_SESSION_CHANGED_EVENT, onCloud)
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onOndevice)
    window.addEventListener(FIRST_RUN_CHANGE_EVENT, onFirstRun)
    window.addEventListener(SPEECH_IO_CHANGE_EVENT, onIo)
    return () => {
      cancelled = true
      window.removeEventListener(CLOUD_SESSION_CHANGED_EVENT, onCloud)
      window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onOndevice)
      window.removeEventListener(FIRST_RUN_CHANGE_EVENT, onFirstRun)
      window.removeEventListener(SPEECH_IO_CHANGE_EVENT, onIo)
    }
  }, [refresh])

  const modeRef = useRef(mode)
  useEffect(() => {
    const prev = modeRef.current
    modeRef.current = mode
    // First switch into voice — not cold-boot preferVoiceInput alone.
    if (mode !== 'voice' || prev === 'voice') return
    void ensureSpeechCatalog().then(() => {
      void refresh()
    }).catch((error) => console.error('[speech] catalog load failed', error))
  }, [mode, refresh])

  useEffect(() => {
    const nextAvail = resolveVoiceAvailable({
      catalog,
      ondeviceAsrReady,
      speechPath: currentSpeechPath(),
    })
    if (nextAvail && !availableRef.current) {
      setMode(initialComposerMode(true, loadSpeechIoPrefs().preferVoiceInput))
    }
    if (!nextAvail) setMode('text')
    availableRef.current = nextAvail
  }, [catalog, ondeviceAsrReady, ondeviceTick])

  const recognizeWav = useCallback(
    async (input: {
      audioBase64: string
      format: string
      sampleRate: number
    }) => {
      const data = await invokeHostSpeechRecognize(input)
      return data.text
    },
    [],
  )

  return {
    voiceAvailable,
    cloudSpeechReady,
    mode,
    setMode,
    recognizeWav,
    ondeviceAsrReady,
  }
}
