import { useMemo, useRef, useState } from 'react'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../lib/ondevice/testError.ts'
import { useT } from '../lib/i18n/react'
import { getOnDeviceModel } from '../lib/llm/ondevice/catalog.ts'
import { canUseOnDeviceLlm, readOnDeviceRecommend } from '../lib/llm/ondevice/infer.ts'
import {
  VISION_TEST_DEFAULT_PROMPT,
  resolveVisionTestAvailability,
  runOnDeviceVisionTest,
} from '../lib/llm/ondevice/visionTest.ts'
import { pickImageFiles, type PickedImage } from '../lib/pickImageFiles.ts'
import { Button } from './Button'
import { TextArea } from './Field'
import { SettingsGroup } from './SettingsGroup'
import { SettingsGroupItem } from './SettingsGroupItem'

export function OnDeviceVisionTestSection(props: {
  installedModelIds: string[]
  activeModelId?: string
  preferredModelId?: string
}) {
  const t = useT()
  const fail = (err: unknown, fallback: string) =>
    recordAndKeepMessage(err, fallback, {
      kind: 'host',
      tags: ['settings', 'ondevice'],
      uiMessage: onDeviceTestErrorFromUnknown(err, fallback),
    })
  const android = canUseOnDeviceLlm() && readOnDeviceRecommend().available
  const albumRef = useRef<HTMLInputElement | null>(null)
  const cameraRef = useRef<HTMLInputElement | null>(null)
  const [image, setImage] = useState<PickedImage | null>(null)
  const [prompt, setPrompt] = useState(VISION_TEST_DEFAULT_PROMPT)
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const availability = useMemo(
    () =>
      resolveVisionTestAvailability({
        installedModelIds: props.installedModelIds,
        activeModelId: props.activeModelId,
        preferredModelId: props.preferredModelId,
      }),
    [props.installedModelIds, props.activeModelId, props.preferredModelId],
  )
  const modelTitle = availability.modelId
    ? t(getOnDeviceModel(availability.modelId)?.titleKey || 'settings.ondevice.model.imported.title')
    : ''

  const pick = (mode: 'album' | 'camera') => {
    const inputEl = mode === 'album' ? albumRef.current : cameraRef.current
    if (!inputEl) return
    void (async () => {
      setError('')
      try {
        const picked = await pickImageFiles({
          mode,
          inputEl,
          maxCount: 1,
          requestPermission: mode === 'camera',
        })
        if (!picked.length) return
        setImage(picked[0] ?? null)
        setReply('')
      } catch (err) {
        setError(fail(err, t('settings.ondevice.visionTestFailed')))
      }
    })()
  }

  const run = () => {
    if (!image || busy || !availability.ready) return
    setBusy(true)
    setError('')
    setReply('')
    void (async () => {
      try {
        const result = await runOnDeviceVisionTest({
          dataUrl: image.dataUrl,
          modelId: availability.modelId,
          prompt,
          onToken: (chunk) => setReply(chunk),
        })
        setReply(result.text)
      } catch (err) {
        setError(fail(err, t('settings.ondevice.visionTestFailed')))
      } finally {
        setBusy(false)
      }
    })()
  }

  return (
    <SettingsGroup
      title={t('settings.ondevice.visionTest')}
      footer={t('settings.ondevice.visionTestHint')}
    >
      <input
        ref={albumRef}
        type="file"
        accept="image/*"
        hidden
        tabIndex={-1}
        aria-hidden
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        tabIndex={-1}
        aria-hidden
      />
      <SettingsGroupItem>
        {!android ? null : availability.blocked ? (
          <p className="settings-section-preview speech-test-blocked">{availability.blocked}</p>
        ) : (
          <p className="settings-section-preview">
            {t('settings.ondevice.visionTestUsing', { name: modelTitle })}
          </p>
        )}
        <div className="speech-test-actions">
          <Button
            size="sm"
            variant="ghost"
            disabled={!android || !availability.ready || busy}
            onClick={() => pick('album')}
          >
            {t('settings.ondevice.visionTestPickAlbum')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!android || !availability.ready || busy}
            onClick={() => pick('camera')}
          >
            {t('settings.ondevice.visionTestPickCamera')}
          </Button>
          {image ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setImage(null)
                setReply('')
                setError('')
              }}
            >
              {t('settings.ondevice.visionTestClear')}
            </Button>
          ) : null}
        </div>
        {image ? (
          <div className="ondevice-vision-preview">
            <img src={image.dataUrl} alt="" />
          </div>
        ) : (
          <p className="settings-section-preview">{t('settings.ondevice.visionTestNeedImage')}</p>
        )}
      </SettingsGroupItem>
      <SettingsGroupItem>
        <p className="speech-test-tts-label" id="ondevice-vision-prompt-label">
          {t('settings.ondevice.visionTestPrompt')}
        </p>
        <div className="speech-test-tts-composer">
          <TextArea
            rows={3}
            maxLength={200}
            value={prompt}
            disabled={!android || !availability.ready || busy}
            onChange={(e) => setPrompt(e.target.value)}
            className="speech-test-tts-input"
            aria-labelledby="ondevice-vision-prompt-label"
          />
          <div className="speech-test-tts-toolbar">
            <Button
              size="sm"
              disabled={!android || !availability.ready || busy || !image}
              onClick={run}
            >
              {busy
                ? t('settings.ondevice.visionTestRunning')
                : t('settings.ondevice.visionTestRun')}
            </Button>
          </div>
        </div>
        {reply ? <p className="settings-section-preview speech-test-asr-result">{reply}</p> : null}
        {error ? <p className="settings-speech-error">{error}</p> : null}
      </SettingsGroupItem>
    </SettingsGroup>
  )
}
