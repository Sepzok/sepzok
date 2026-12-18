import { useEffect, useState } from 'react'
import { Button } from './Button'
import { useT } from '../lib/i18n/react'
import {
  buildSpeechAsrProbeWav,
  formatSpeechAsrTestFail,
  formatSpeechAsrTestOk,
  formatSpeechTtsTestFail,
  formatSpeechTtsTestOk,
  hostTestRecognizeWav,
  hostTestSpeak,
  loadSpeechTestCatalog,
  reportSpeechAsrEmptyResult,
  speechAsrTestModelLabel,
  speechTtsTestModelLabel,
  speechTtsTestVoiceLabel,
} from '../lib/speech/hostSpeechTest.ts'
import { previewTextForSpeaker } from '../lib/speech/ttsSpeakers.ts'
import {
  selectedTtsEmotionId,
} from '../lib/speech/ttsEmotions.ts'
import { selectedTtsStyle } from '../lib/speech/ttsStyle.ts'
import { selectedTtsSpeed } from '../lib/speech/ttsSpeed.ts'
import { canUseOnDeviceSpeechInfer } from '../lib/speech/speechBridge.generated.ts'
import {
  isOnDeviceAsrPluginId,
  isOnDeviceTtsPluginId,
} from '../lib/speech/ondevice/ids.ts'
import { isOfficialSpeechCloudReady } from '../lib/speech/hostSpeechPrefs.ts'
import { loadSpeechOnDevicePrefs } from '../lib/speech/speechBridge.generated.ts'

type Props = {
  pluginId: string
  size?: 'sm' | 'md'
  variant?: 'primary' | 'ghost' | 'default'
  className?: string
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

export function speechQuickTestKind(
  pluginId: string,
): 'asr' | 'tts' | null {
  if (pluginId.startsWith('speech-asr') && !pluginId.endsWith('-facade')) {
    return 'asr'
  }
  if (pluginId.startsWith('speech-tts') && !pluginId.endsWith('-facade')) {
    return 'tts'
  }
  return null
}

export function SpeechQuickTestButton({
  pluginId,
  size = 'sm',
  variant = 'ghost',
  className,
  onMessage,
  onError,
}: Props) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [catalog, setCatalog] = useState<
    Awaited<ReturnType<typeof loadSpeechTestCatalog>>
  >(null)
  const kind = speechQuickTestKind(pluginId)
  const prefs = loadSpeechOnDevicePrefs()

  useEffect(() => {
    void loadSpeechTestCatalog().then(setCatalog)
  }, [])

  const onDeviceAsr =
    kind === 'asr' && isOnDeviceAsrPluginId(pluginId)
      ? prefs.installedPackIds.includes(pluginId) && canUseOnDeviceSpeechInfer()
      : null
  const onDeviceTts =
    kind === 'tts' && isOnDeviceTtsPluginId(pluginId)
      ? prefs.installedPackIds.includes(pluginId) && canUseOnDeviceSpeechInfer()
      : null
  const cloudReady =
    kind === 'asr'
      ? isOfficialSpeechCloudReady('asr', catalog)
      : kind === 'tts'
        ? isOfficialSpeechCloudReady('tts', catalog)
        : false
  const ready =
    onDeviceAsr != null
      ? onDeviceAsr
      : onDeviceTts != null
        ? onDeviceTts
        : cloudReady
  const blocked =
    onDeviceAsr === false
      ? t('settings.speech.testAsrNeedDownload')
      : onDeviceTts === false
        ? t('settings.speech.testTtsNeedDownload')
        : !cloudReady
          ? kind === 'asr'
            ? t('settings.speech.testAsrUnavailable')
            : t('settings.speech.testTtsUnavailable')
          : undefined

  const run = () => {
    if (!kind) return
    void (async () => {
      setBusy(true)
      try {
        const catalog = await loadSpeechTestCatalog()
        if (kind === 'asr') {
          const probe = buildSpeechAsrProbeWav()
          const result = await hostTestRecognizeWav({
            ...probe,
            pluginId,
          })
          const text = result.text.trim()
          const model = speechAsrTestModelLabel({
            asrResourceId: result.asrResourceId,
            catalog,
            prefs,
          })
          if (!text) {
            reportSpeechAsrEmptyResult()
            onError?.(
              formatSpeechAsrTestFail(model, t('settings.speech.testAsrEmpty')),
            )
            return
          }
          onMessage?.(formatSpeechAsrTestOk(model, text))
          return
        }
        const result = await hostTestSpeak(previewTextForSpeaker(undefined), undefined, {
          emotion: selectedTtsEmotionId() || undefined,
          style: selectedTtsStyle() || undefined,
          speed: selectedTtsSpeed(),
          pluginId,
        })
        const voice = speechTtsTestVoiceLabel({
          speaker: result.speaker,
          catalog,
        })
        const model = speechTtsTestModelLabel({
          ttsResourceId: result.ttsResourceId,
          catalog,
          prefs,
        })
        onMessage?.(formatSpeechTtsTestOk(voice, model))
        const player = new Audio()
        player.src = result.dataUrl
        player.onended = () => {
          player.removeAttribute('src')
        }
        void player.play()
      } catch (err) {
        const raw =
          err instanceof Error
            ? err.message
            : kind === 'asr'
              ? t('settings.speech.testAsrFailed')
              : t('settings.speech.testTtsFailed')
        const catalog = await loadSpeechTestCatalog().catch(() => null)
        if (kind === 'asr') {
          onError?.(
            formatSpeechAsrTestFail(
              speechAsrTestModelLabel({ catalog, prefs }),
              raw,
            ),
          )
        } else {
          onError?.(
            formatSpeechTtsTestFail(
              speechTtsTestVoiceLabel({ catalog }),
              speechTtsTestModelLabel({ catalog, prefs }),
              raw,
            ),
          )
        }
      } finally {
        setBusy(false)
      }
    })()
  }

  if (!kind) return null

  return (
    <div className="speech-quick-test">
      {!ready && blocked ? (
        <p className="settings-section-preview">{blocked}</p>
      ) : null}
      <Button
        type="button"
        size={size}
        variant={variant}
        className={className}
        disabled={busy || !ready}
        onClick={(e) => {
          e.stopPropagation()
          run()
        }}
      >
        {busy ? t('settings.ai.testing') : t('settings.ai.quickTest')}
      </Button>
    </div>
  )
}
