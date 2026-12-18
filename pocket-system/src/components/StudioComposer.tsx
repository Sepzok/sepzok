import { forwardRef, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import { PointsGateNotice } from './PointsGateNotice'
import { ComposerPlusIcon } from './composer/ComposerIcons'
import {
  StudioComposerPlusPanel,
  type StudioPlusFlowOption,
  type StudioPlusHarnessSwitch,
  type StudioPlusProvider,
  type StudioPlusSecondaryItem,
} from './StudioComposerPlusPanel'
import { VoiceFirstComposer } from './VoiceFirstComposer'
import {
  isHostSpaceActive,
  subscribeHostPlugins,
} from '../lib/capability/context.ts'
import { LLM_IMAGE_MAX_COUNT } from '../lib/llm/messageContent'
import {
  imagesFromFileList,
  pickImageFiles,
  type PickedImage,
} from '../lib/pickImageFiles'
import { isUserQuotaSoftMessage, softErrorMessage } from '../lib/diagnostics/userFacingError'
import type { VoiceComposerMode } from '../lib/speech/voiceComposer.ts'
import { useT } from '../lib/i18n/react'
import { getLocale } from '../lib/i18n/runtime.ts'
import { planBusyComposerAction } from '../views/studio/studioModifyTypes'
import {
  formatCreatePlanQuoteChip,
  type CreatePlanQuote,
} from '../lib/studio/createPlanQuote.ts'

export type StudioComposerProps = {
  variant?: 'full' | 'ask'
  draft: string
  onDraftChange: (value: string) => void
  draftImages: PickedImage[]
  onDraftImagesChange: (
    updater: (prev: PickedImage[]) => PickedImage[],
  ) => void
  composerError: string
  onComposerError: (message: string) => void
  busy: boolean
  placeholder: string
  voiceAvailable: boolean
  voiceMode: VoiceComposerMode
  onVoiceModeChange: (mode: VoiceComposerMode) => void
  recognizeWav: (input: {
    audioBase64: string
    format: string
    sampleRate: number
  }) => Promise<string>
  ondeviceAsrRecognize?: boolean
  onOpenSpeechSettings?: () => void
  onCapabilityHint?: (message: string) => void
  onFocus?: () => void
  onSend: () => void
  onStop?: () => void
  showStop?: boolean
  hasLiveAsk?: boolean
  compact?: boolean
  thinkingEnabled?: boolean
  onThinkingChange?: (on: boolean) => void
  showThinking?: boolean
  liveOutputEnabled?: boolean
  onLiveOutputChange?: (on: boolean) => void
  showHeavy?: boolean
  heavyEnabled?: boolean
  onHeavyChange?: (on: boolean) => void
  plusProviders: StudioPlusProvider[]
  plusSecondaryItems?: StudioPlusSecondaryItem[]
  flowOptions?: StudioPlusFlowOption[]
  harnessSwitches?: StudioPlusHarnessSwitch[]
  onClose?: () => void
  closeLabel?: string
  quote?: CreatePlanQuote | null
  onClearQuote?: () => void
  sendGateBlocked?: boolean
}

export const StudioComposer = forwardRef<
  HTMLTextAreaElement,
  StudioComposerProps
>(function StudioComposer(
  {
    variant = 'full',
    draft,
    onDraftChange,
    draftImages,
    onDraftImagesChange,
    composerError,
    onComposerError,
    busy,
    placeholder,
    voiceAvailable,
    voiceMode,
    onVoiceModeChange,
    recognizeWav,
    ondeviceAsrRecognize,
    onOpenSpeechSettings,
    onCapabilityHint,
    onFocus,
    onSend,
    onStop,
    showStop = false,
    hasLiveAsk = false,
    compact = false,
    thinkingEnabled,
    onThinkingChange,
    showThinking,
    liveOutputEnabled,
    onLiveOutputChange,
    showHeavy,
    heavyEnabled,
    onHeavyChange,
    plusProviders,
    plusSecondaryItems,
    flowOptions,
    harnessSwitches,
    onClose,
    closeLabel,
    quote,
    onClearQuote,
    sendGateBlocked = false,
  },
  ref,
) {
  const tr = useT()
  const [plusOpen, setPlusOpen] = useState(false)
  const albumInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const fieldPlaceholder = quote
    ? tr('studio.createPlan.quotePlaceholder')
    : placeholder
  const sendDisabled =
    sendGateBlocked || (!draft.trim() && !draftImages.length)
  const busyAction = planBusyComposerAction({
    busy,
    draft,
    hasLiveAsk,
  })
  const showStopControl = showStop && busyAction === 'stop'
  const showSend = !sendDisabled || showStopControl

  const addImages = (picked: PickedImage[]) => {
    if (!picked.length) return
    onDraftImagesChange((prev) =>
      [...prev, ...picked].slice(0, LLM_IMAGE_MAX_COUNT),
    )
    onComposerError('')
  }

  const pickAlbum = () => {
    void (async () => {
      if (!albumInputRef.current) return
      try {
        const remain = LLM_IMAGE_MAX_COUNT - draftImages.length
        const picked = await pickImageFiles({
          mode: 'album',
          inputEl: albumInputRef.current,
          maxCount: remain,
        })
        addImages(picked)
      } catch (err) {
        onComposerError(softErrorMessage(err))
      }
    })()
  }

  const pickCamera = () => {
    void (async () => {
      if (!cameraInputRef.current) return
      try {
        const picked = await pickImageFiles({
          mode: 'camera',
          inputEl: cameraInputRef.current,
          maxCount: 1,
        })
        addImages(picked)
      } catch (err) {
        onComposerError(softErrorMessage(err))
      }
    })()
  }

  const mediaDisabled = busy || draftImages.length >= LLM_IMAGE_MAX_COUNT
  const voiceInstalled = useSyncExternalStore(
    subscribeHostPlugins,
    () => isHostSpaceActive('speech.asr'),
    () => false,
  )
  const secondaryItems: StudioPlusSecondaryItem[] = [
    ...(plusSecondaryItems ?? []),
    ...(voiceInstalled && onOpenSpeechSettings
      ? [
          {
            id: 'speech-settings',
            label: tr('studio.composer.speechSettings'),
            onClick: onOpenSpeechSettings,
          },
        ]
      : []),
  ]
  const thinkingLabel = showThinking
    ? thinkingEnabled
      ? tr('studio.composer.thinkingOn')
      : tr('studio.composer.thinkingOff')
    : ''

  const sendOrStop =
    showStopControl ? (
      <Button
        variant="danger"
        size="sm"
        className="studio-composer-send voice-first-composer-send"
        data-testid="create-composer-stop"
        onClick={onStop}
      >
        {tr('studio.menu.stop')}
      </Button>
    ) : (
      <Button
        variant="primary"
        size="sm"
        className="studio-composer-send voice-first-composer-send"
        onClick={onSend}
        disabled={sendDisabled}
      >
        {tr('studio.action.send')}
      </Button>
    )

  /** Images only via + (相册 / 拍照). No separate camera on the bar. */
  const plusMenu =
    variant === 'full' ? (
      <button
        type="button"
        className="studio-composer-icon btn studio-composer-plus"
        aria-label={
          [tr('studio.composer.plus'), thinkingLabel].filter(Boolean).join(' · ')
        }
        aria-expanded={plusOpen}
        disabled={busy}
        onClick={() => {
          setPlusOpen((open) => !open)
        }}
      >
        <ComposerPlusIcon />
      </button>
    ) : null

  const closeBtn = onClose ? (
    <button
      type="button"
      className="studio-composer-field-close"
      aria-label={closeLabel ?? tr('studio.chrome.composer.close')}
      onClick={onClose}
    >
      <svg
        viewBox="0 0 24 24"
        width={12}
        height={12}
        aria-hidden
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
      >
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  ) : null

  const voice = (
    <VoiceFirstComposer
      ref={ref}
      value={draft}
      onChange={onDraftChange}
      textareaClassName="studio-composer-input"
      placeholder={fieldPlaceholder}
      ariaLabel={quote ? fieldPlaceholder : undefined}
      compact={compact}
      aside={plusMenu}
      trailing={
        <>
          {closeBtn}
          {showSend || variant === 'ask' ? sendOrStop : null}
        </>
      }
      voiceAvailable={voiceAvailable}
      showVoiceEntry={voiceInstalled}
      mode={voiceMode}
      onModeChange={onVoiceModeChange}
      recognizeWav={recognizeWav}
      ondeviceAsrRecognize={ondeviceAsrRecognize}
      onOpenSpeechSettings={onOpenSpeechSettings}
      onCapabilityHint={onCapabilityHint}
      onError={onComposerError}
      onFocus={onFocus}
      onPaste={
        variant === 'ask'
          ? undefined
          : (e) => {
              const files = e.clipboardData?.files
              if (!files?.length) return
              const hasImage = Array.from(files).some((f) =>
                f.type.startsWith('image/'),
              )
              if (!hasImage) return
              e.preventDefault()
              void (async () => {
                try {
                  const remain = LLM_IMAGE_MAX_COUNT - draftImages.length
                  if (remain <= 0) {
                    onComposerError(tr('studio.composer.imageLimit'))
                    return
                  }
                  addImages(await imagesFromFileList(files, remain))
                } catch (err) {
                  onComposerError(softErrorMessage(err))
                }
              })()
            }
      }
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault()
          void onSend()
        }
      }}
    />
  )

  return (
    <div className="studio-composer">
      {variant === 'full' ? (
        <>
          <StudioComposerPlusPanel
            open={plusOpen}
            onClose={() => setPlusOpen(false)}
            mediaDisabled={mediaDisabled}
            onPickAlbum={pickAlbum}
            onPickCamera={pickCamera}
            showThinking={showThinking}
            thinkingEnabled={thinkingEnabled}
            onThinkingChange={onThinkingChange}
            liveOutputEnabled={liveOutputEnabled}
            onLiveOutputChange={onLiveOutputChange}
            showHeavy={showHeavy}
            heavyEnabled={heavyEnabled}
            onHeavyChange={onHeavyChange}
            flowOptions={flowOptions}
            harnessSwitches={harnessSwitches}
            providers={plusProviders}
            secondaryItems={secondaryItems}
          />
        </>
      ) : null}
      {composerError && isUserQuotaSoftMessage(composerError) ? (
        <PointsGateNotice message={composerError} appId={null} />
      ) : composerError ? (
        <Notice tone="error" compact sticky>
          {composerError}
        </Notice>
      ) : null}
      {quote ? (
        <div className="studio-composer-quote" data-testid="create-plan-quote">
          <div className="studio-composer-quote-body">
            <span className="studio-composer-quote-label">
              {formatCreatePlanQuoteChip(
                quote,
                getLocale() === 'en' ? 'en' : 'zh-CN',
              )}
            </span>
            <span
              className="studio-composer-quote-hint"
              data-testid="create-plan-quote-hint"
            >
              {tr('studio.createPlan.quoteHint')}
            </span>
          </div>
          {onClearQuote ? (
            <button
              type="button"
              className="studio-composer-quote-clear"
              aria-label={tr('studio.createPlan.cancel')}
              onClick={onClearQuote}
            >
              ×
            </button>
          ) : null}
        </div>
      ) : null}
      {draftImages.length ? (
        <div className="studio-draft-thumbs">
          {draftImages.map((img) => (
            <div key={img.id} className="studio-draft-thumb-wrap">
              <img src={img.dataUrl} alt="" className="studio-draft-thumb" />
              <button
                type="button"
                className="studio-draft-thumb-remove"
                aria-label={tr('studio.composer.removeImage')}
                disabled={busy}
                onClick={() =>
                  onDraftImagesChange((prev) =>
                    prev.filter((x) => x.id !== img.id),
                  )
                }
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        tabIndex={-1}
        aria-hidden
      />
      <div className="studio-composer-bar">{voice}</div>
    </div>
  )
})
