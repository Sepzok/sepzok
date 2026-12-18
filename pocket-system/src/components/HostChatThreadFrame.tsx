import {
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { ActionMenu } from './ActionMenu'
import { BaseChatPage } from './BaseChatPage'
import { PageBackButton } from './PageBackButton'
import { ComposerPlusIcon, ComposerSendIcon } from './composer/ComposerIcons'
import { VoiceFirstComposer } from './VoiceFirstComposer'
import { LLM_IMAGE_MAX_COUNT } from '../lib/llm/messageContent'
import {
  imagesFromFileList,
  pickImageFiles,
  type PickedImage,
} from '../lib/pickImageFiles'
import { useT } from '../lib/i18n/react'
import { useHostSpeechInput } from '../lib/speech/speechBridge.generated.ts'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'
import {
  isHostSpaceActive,
  subscribeHostPlugins,
} from '../lib/capability/context.ts'
import { mediaEntryOn } from '../lib/composer/composerEntries.ts'
import {
  readHostChatDraftImages,
  subscribeHostChatDraftImages,
  updateHostChatDraftImages,
} from '../lib/mobile/hostChatDraft.ts'

/**
 * Host conversation page frame (head, chat chrome, thread slot, composer).
 * Voice chat pages mount thread chrome; the live composer stays on App root.
 */
export function HostChatThreadFrame({
  testId,
  title,
  onBack,
  dataSvScope,
  dataSvCwd,
  foot,
  headerEnd,
  threadClassName,
  children,
}: {
  testId: string
  title: string
  onBack: () => void
  dataSvScope?: string
  dataSvCwd?: string
  foot: ReactNode
  /** 页头右侧的操作（如「新对话」）。 */
  headerEnd?: ReactNode
  threadClassName?: string
  children: ReactNode
}) {
  const pageClass = [
    'page',
    'library-store',
    'host-page',
    'host-chat-thread',
    threadClassName,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <BaseChatPage
      testId={testId}
      className={pageClass}
      dataSvScope={dataSvScope}
      dataSvCwd={dataSvCwd}
      head={
        <header className="host-page-head host-page-head-back">
          <PageBackButton onClick={onBack} />
          <h1 className="host-page-title">{title}</h1>
          {headerEnd ? <div className="host-page-head-end">{headerEnd}</div> : null}
        </header>
      }
      foot={foot}
    >
      {children}
    </BaseChatPage>
  )
}

export type HostChatSendPayload = {
  text: string
  images: PickedImage[]
}

/**
 * Dictation / home-hold composer — same VoiceFirst chrome as library assistant
 * and Studio (mic / hold / keyboard), not a bare TextArea + Send.
 * Images only via + → 拍照 / 相册 (no separate camera on the bar).
 * Keeps `.host-chat-composer` for chat-hold drop hit testing.
 */
export function HostChatComposer({
  draft,
  busy,
  blocked = false,
  onDraft,
  onKeyDown,
  onSend,
  allowMedia = true,
  placeholder,
  textareaRef,
  onComposerFocus,
  onOpenSpeechSettings,
  className,
  sharedImages = false,
}: {
  draft: string
  busy: boolean
  /** Points / route gate: keep mic, send, and typing inert. */
  blocked?: boolean
  onDraft: (value: string) => void
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onSend: (payload: HostChatSendPayload) => void
  /** Local dictation: show + attach. Node scoped chat: hide. */
  allowMedia?: boolean
  placeholder?: string
  textareaRef?: RefObject<HTMLTextAreaElement | null>
  onComposerFocus?: () => void
  /** Open host speech settings when dictation needs a model. */
  onOpenSpeechSettings?: () => void
  className?: string
  /**
   * Keep attached photos in the shared host draft (like the text), so a photo
   * taken on the home strip is still attached once the conversation opens.
   */
  sharedImages?: boolean
}) {
  const t = useT()
  const [error, setError] = useState('')
  const [localImages, setLocalImages] = useState<readonly PickedImage[]>([])
  const storeImages = useSyncExternalStore(
    subscribeHostChatDraftImages,
    readHostChatDraftImages,
    readHostChatDraftImages,
  )
  const draftImages = sharedImages ? storeImages : localImages
  const setDraftImages = (
    update: (prev: readonly PickedImage[]) => readonly PickedImage[],
  ) => {
    if (sharedImages) updateHostChatDraftImages(update)
    else setLocalImages(update)
  }
  const albumInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const {
    voiceAvailable,
    mode: voiceMode,
    setMode: setVoiceMode,
    recognizeWav,
  } = useHostSpeechInput()
  // Dictation needs the speech-capture / ASR plugin in this package. Without it
  // the mic is not a "set speech up" hint worth a permanent slot: leave it out.
  const voiceInstalled = useSyncExternalStore(
    subscribeHostPlugins,
    () => isHostSpaceActive('speech.asr'),
    () => false,
  )
  // Photo and album go through the host file plugin; no plugin, no entry.
  const fileImportOn = mediaEntryOn()

  const inert = busy || blocked
  const mediaOn = allowMedia && fileImportOn
  const mediaDisabled = inert || draftImages.length >= LLM_IMAGE_MAX_COUNT
  const canSend = !blocked && Boolean(draft.trim() || draftImages.length)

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
        if (!picked.length) return
        setDraftImages((prev) =>
          [...prev, ...picked].slice(0, LLM_IMAGE_MAX_COUNT),
        )
        setError('')
      } catch (err) {
        setError(recordAndSoftMessage(err, { tags: ['HostChatThreadFrame'] }))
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
        if (!picked.length) return
        setDraftImages((prev) =>
          [...prev, ...picked].slice(0, LLM_IMAGE_MAX_COUNT),
        )
        setError('')
      } catch (err) {
        setError(recordAndSoftMessage(err, { tags: ['HostChatThreadFrame'] }))
      }
    })()
  }

  const submit = () => {
    const text = draft.trim()
    const images = draftImages.slice()
    if ((!text && !images.length) || inert) return
    onDraft('')
    setDraftImages(() => [])
    onSend({ text, images })
  }

  return (
    <div
      className={['host-chat-composer', className].filter(Boolean).join(' ')}
      data-composer-blocked={blocked ? '1' : undefined}
    >
      {error ? (
        <p className="host-chat-composer-error" role="alert">
          {error}
        </p>
      ) : null}
      {mediaOn && draftImages.length ? (
        <div
          className="host-chat-draft-thumbs"
          data-testid="host-chat-draft-thumbs"
        >
          {draftImages.map((img) => (
            <div key={img.id} className="host-chat-draft-thumb-wrap">
              <img
                src={img.dataUrl}
                alt=""
                className="host-chat-draft-thumb"
              />
              <button
                type="button"
                className="host-chat-draft-thumb-remove"
                aria-label={t('library.assistant.removeImage')}
                disabled={inert}
                onClick={() =>
                  setDraftImages((prev) => prev.filter((x) => x.id !== img.id))
                }
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {mediaOn ? (
        <>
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
        </>
      ) : null}
      <VoiceFirstComposer
        ref={textareaRef}
        value={draft}
        onChange={onDraft}
        placeholder={placeholder}
        ariaLabel={placeholder ?? t('studio.composer.placeholderTyped')}
        disabled={inert}
        compact
        copyPrefix="library.assistant"
        voiceAvailable={voiceAvailable}
        showVoiceEntry={voiceInstalled}
        mode={voiceMode}
        onModeChange={setVoiceMode}
        recognizeWav={recognizeWav}
        onError={setError}
        onOpenSpeechSettings={onOpenSpeechSettings}
        listenVoiceArm
        onFocus={onComposerFocus}
        aside={
          mediaOn ? (
            <ActionMenu
              label={<ComposerPlusIcon />}
              ariaLabel={t('library.assistant.plus')}
              align="end"
              disabled={inert}
              className="library-compose-plus"
              items={[
                {
                  id: 'album',
                  group: 'media',
                  priority: true,
                  label: t('library.assistant.album'),
                  disabled: mediaDisabled,
                  onClick: pickAlbum,
                },
                {
                  id: 'camera',
                  group: 'media',
                  priority: true,
                  label: t('library.assistant.camera'),
                  disabled: mediaDisabled,
                  onClick: pickCamera,
                },
                ...(onOpenSpeechSettings
                  ? [
                      {
                        id: 'speech-settings',
                        group: 'session',
                        label: t('library.assistant.speechSettings'),
                        onClick: onOpenSpeechSettings,
                      },
                    ]
                  : []),
              ]}
            />
          ) : null
        }
        onPaste={
          mediaOn
            ? (e) => {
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
                      setError(t('library.assistant.imageLimit'))
                      return
                    }
                    const picked = await imagesFromFileList(files, remain)
                    setDraftImages((prev) =>
                      [...prev, ...picked].slice(0, LLM_IMAGE_MAX_COUNT),
                    )
                    setError('')
                  } catch (err) {
                    setError(recordAndSoftMessage(err, { tags: ['HostChatThreadFrame'] }))
                  }
                })()
              }
            : undefined
        }
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (event.defaultPrevented) return
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            submit()
          }
        }}
        trailing={
          <button
            type="button"
            className="host-chat-composer-send"
            aria-label={t('studio.action.send')}
            disabled={inert || !canSend}
            onClick={submit}
          >
            <ComposerSendIcon />
          </button>
        }
      />
    </div>
  )
}
