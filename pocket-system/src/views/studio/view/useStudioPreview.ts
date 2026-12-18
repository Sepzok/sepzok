import {
  useCallback,
  useRef,
  useEffect,
} from 'react'
import { recordAndKeepMessage } from '../../../lib/diagnostics/userFacingError'
import {
  shouldShowGhostCodeRain,
  buildCodeRainSource,
} from '../../../lib/studio/codeRainSource'
import {
  filesForPreviewRain,
  isEmptyStarterApp,
  shouldShowCreateCodeRain,
  nextCreateCoverHold,
} from '../../../lib/studio/emptyStarter'
import {
  canStartStudioCapture,
  acceptCaptureDataUrl,
  captureStudioPreview,
} from '../../../lib/studio/previewCapture'
import { usePreviewRailNodes, usePreviewStageNode } from '../../../lib/studio/studioSlots.tsx'
import { studioAgentPreviewCapture } from '../../../lib/studioAgentNative'

export function useStudioPreview(studioBag: Record<string, any>) {
  const {
    app,
    beginStudioPreviewCaptureRef,
    busy,
    captureBusy,
    captureImage,
    draft,
    features,
    ghostBurstDone,
    ghostHandoff,
    holdCreateCover,
    isolatePreviewRef,
    nativeIsolatePreview,
    occupancy,
    pluginHost,
    previewFiles,
    previewReload,
    sessionActive,
    setCaptureBusy,
    setCaptureImage,
    setDismissBusyNote,
    setError,
    setGhostBurstDone,
    setGhostHandoff,
    setHoldCreateCover,
    tr,
  } = studioBag
  const entrySeenRef = useRef<{ appId: string; has: boolean }>({
    appId: '',
    has: false,
  })
  // Streaming writes live on previewFiles. The installed create underlay hides
  // the native overlay and paints a host frame, so it must not use the empty
  // map reserved for that overlay slot.
  const livePreviewFiles = previewFiles || app.files
  useEffect(() => {
    const entry = app.entry || 'index.html'
    const has = Boolean(
      livePreviewFiles?.[entry] || livePreviewFiles?.['index.html'],
    )
    const prev = entrySeenRef.current
    if (prev.appId !== app.id) {
      entrySeenRef.current = { appId: app.id, has }
      return
    }
    if (!prev.has && has) previewReload?.flush()
    entrySeenRef.current = { appId: app.id, has }
  }, [app.id, app.entry, livePreviewFiles, previewReload])
  const previewStageNode = usePreviewStageNode(pluginHost)
  const previewRailNodes = usePreviewRailNodes(pluginHost)
  const isolatePreview = nativeIsolatePreview && !previewStageNode
  const previewMap = isolatePreview ? {} : livePreviewFiles
  const rainFiles = filesForPreviewRain({
    nativeIsolatePreview: isolatePreview,
    previewMap,
    appFiles: app.files,
  })
  const emptyStarterPreview = isEmptyStarterApp(rainFiles)
  const previewCaptureEnabled = !emptyStarterPreview && !previewStageNode
  isolatePreviewRef.current = isolatePreview
  const beginStudioPreviewCapture = useCallback(() => {
    if (
      !canStartStudioCapture({
        busy,
        captureBusy,
        captureImage: Boolean(captureImage),
      })
    ) {
      return
    }
    void (async () => {
      setCaptureBusy(true)
      try {
        const shot = isolatePreviewRef.current
          ? await acceptCaptureDataUrl(studioAgentPreviewCapture())
          : await captureStudioPreview()
        if (!shot) {
          setError(
            recordAndKeepMessage(tr('studio.capture.fail'), tr('studio.capture.fail'), {
              kind: 'host',
              tags: ['studio', 'capture'],
              appId: app.id,
              appName: app.name,
            }),
          )
          return
        }
        setError('')
        setCaptureImage(shot)
      } finally {
        setCaptureBusy(false)
      }
    })()
  }, [app.id, app.name, busy, captureBusy, captureImage, tr])
  beginStudioPreviewCaptureRef.current = beginStudioPreviewCapture

  const showCoverRain =
    occupancy === 'preview' &&
    shouldShowCreateCodeRain({
    skinMode: !features.showCreateGuide,
    files: rainFiles,
    holdCreateCover,
  })
  const showGhostRain =
    occupancy === 'preview' &&
    !showCoverRain &&
    shouldShowGhostCodeRain({
      skinMode: !features.showCreateGuide,
      files: rainFiles,
      busy,
      handoff: ghostHandoff,
      messages: app.messages,
    }) &&
    !ghostBurstDone
  const nativeRain = isolatePreview
    ? showCoverRain
      ? {
          variant: 'cover' as const,
          source: buildCodeRainSource({
            draft,
            messages: app.messages,
            files: rainFiles,
          }),
          active: sessionActive,
          persist: false,
        }
      : showGhostRain
        ? {
            variant: 'ghost' as const,
            source: buildCodeRainSource({
              draft: '',
              messages: app.messages,
            }),
            active: sessionActive,
            persist: busy,
          }
        : null
    : null
  const coverRainRef = useRef(showCoverRain)

  useEffect(() => {
    setHoldCreateCover(
      nextCreateCoverHold({
        busy,
        filesAreStarter: isEmptyStarterApp(rainFiles),
        coverAlreadyShowing: coverRainRef.current,
      }),
    )
  }, [busy, rainFiles])

  useEffect(() => {
    if (!busy) {
      setDismissBusyNote('')
      setGhostBurstDone(false)
    }
  }, [busy])

  useEffect(() => {
    if (coverRainRef.current && !showCoverRain) {
      setGhostHandoff(true)
      setGhostBurstDone(false)
    }
    coverRainRef.current = showCoverRain
  }, [showCoverRain])
  return {
    previewStageNode,
    previewRailNodes,
    isolatePreview,
    livePreviewFiles,
    previewMap,
    rainFiles,
    emptyStarterPreview,
    previewCaptureEnabled,
    beginStudioPreviewCapture,
    showCoverRain,
    showGhostRain,
    nativeRain,
    coverRainRef,
  }
}
