import {
  useEffect,
  useLayoutEffect,
  useCallback,
} from 'react'
import { bindStudioScreenshotAttach } from '../../../lib/diagnostics/screenshotFeedback'
import { LLM_IMAGE_MAX_COUNT } from '../../../lib/llm/messageContent'
import {
  isSessionUsageDisplayEnabled,
  subscribeSessionUsageDisplay,
} from '../../../lib/llm/sessionUsageDisplay.ts'
import { pickedImageFromDataUrl } from '../../../lib/pickImageFiles'
import { requestPreviewOverlayAttention } from '../../../lib/studio/previewFloat.ts'
import { openChat } from '../../../lib/studioPanel'
import {
  setLiveStudioAppId,
  adoptStudioAppSnapshot,
} from '../../../lib/studioPersist'
import { scrollChatToLatest } from '../scrollChatToLatest'

export function useStudioHostEffects(studioBag: Record<string, any>) {
  const {
    app,
    appRef,
    chatEndRef,
    chatOpen,
    composerInputRef,
    initialDraft,
    onAppChange,
    pendingFocusAskRef,
    sessionActive,
    setDraft,
    setDraftImages,
    setNameDraft,
    setPanelState,
    setShowSessionUsage,
    setVoiceMode,
    tr,
    userPinnedChatRef,
  } = studioBag
  useEffect(() => {
    setShowSessionUsage(isSessionUsageDisplayEnabled())
    return subscribeSessionUsageDisplay(() => {
      setShowSessionUsage(isSessionUsageDisplayEnabled())
    })
  }, [])


  useEffect(() => {
    return bindStudioScreenshotAttach((dataUrl) => {
      void (async () => {
        userPinnedChatRef.current = true
        setPanelState((prev) => openChat(prev))
        if (dataUrl) {
          const img = await pickedImageFromDataUrl(dataUrl)
          if (img) {
            setDraftImages((cur) => {
              if (cur.some((row) => row.dataUrl === img.dataUrl)) return cur
              if (cur.length >= LLM_IMAGE_MAX_COUNT) return cur
              return [...cur, img]
            })
          }
        }
        setDraft((cur) =>
          cur.trim()
            ? cur
            : tr('settings.userFeedback.chip.studio.draft'),
        )
      })()
    })
  }, [tr])


  useEffect(() => {
    setLiveStudioAppId(app.id)
    return () => setLiveStudioAppId(null)
  }, [app.id])

  // Adopt props only when not older than in-flight chain writes (avoids wiping user msg).
  // Push the ref back only when it is strictly newer. `onAppChange` stays out of
  // the deps so a fresh callback identity cannot re-enter this effect.
  useEffect(() => {
    const adopted = adoptStudioAppSnapshot(appRef.current, app)
    appRef.current = adopted
    if (adopted.id !== app.id || adopted.updatedAt <= app.updatedAt) return
    const liveHtml = adopted.files?.['index.html'] || ''
    const propHtml = app.files?.['index.html'] || ''
    if (liveHtml === propHtml && adopted.messages === app.messages) return
    onAppChange(adopted)
  }, [app])

  useEffect(() => {
    setNameDraft(app.name)
  }, [app.id, app.name])

  useEffect(() => {
    if (initialDraft) setDraft(initialDraft)
  }, [app.id, initialDraft])

  useLayoutEffect(() => {
    // The create transcript follows its own size and manual scroll position.
    if (!chatOpen || chatEndRef.current?.closest('.studio-im-transcript')) return
    const jump = () => scrollChatToLatest(chatEndRef.current)
    jump()
    const id = requestAnimationFrame(jump)
    return () => cancelAnimationFrame(id)
  }, [app.messages, chatOpen])

  const runFocusComposerInput = useCallback(() => {
    scrollChatToLatest(chatEndRef.current)
    setVoiceMode('text')
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        composerInputRef.current?.focus()
      })
    })
  }, [setVoiceMode])

  const focusAskComposer = useCallback(() => {
    if (!sessionActive) {
      requestPreviewOverlayAttention(app.id, 'inspect')
      setVoiceMode('text')
      window.setTimeout(() => runFocusComposerInput(), 320)
      return
    }
    setVoiceMode('text')
    runFocusComposerInput()
  }, [
    app.id,
    runFocusComposerInput,
    sessionActive,
    setVoiceMode,
  ])

  useEffect(() => {
    if (!sessionActive || !pendingFocusAskRef.current) return
    pendingFocusAskRef.current = false
    focusAskComposer()
  }, [focusAskComposer, sessionActive])

  const focusComposer = runFocusComposerInput
  return { runFocusComposerInput, focusAskComposer, focusComposer }
}
