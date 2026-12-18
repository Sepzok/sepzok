import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import {
  SHOWCASE_PREVIEW_BLANK_MS,
  SHOWCASE_PREVIEW_NATIVE_GRACE_MS,
  SHOWCASE_PREVIEW_SCAN_MS,
  SHOWCASE_PREVIEW_SKELETON_MS,
} from '../lib/studio/companionShowcase.ts'
import {
  getCompanionShowcaseState,
  patchCompanionShowcase,
  subscribeCompanionShowcase,
} from '../lib/studio/companionShowcaseStore.ts'
import {
  STUDIO_PREVIEW_REVEAL_EVENT,
  studioAgentPreviewReveal,
} from '../lib/studioAgentNative.ts'

/**
 * Corp homepage `data-build` for the preview device:
 * 0 blank, 1 skeleton pulse, 2 scan line + top-down wipe, 3 settled.
 */
export type PreviewScanBuild = '0' | '1' | '2' | '3'

function reducedMotion(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** 0 = idle; positive epoch = play/restart the wipe for that request. */
function readScanEpoch(): number {
  const s = getCompanionShowcaseState()
  return s.previewScanActive ? s.previewScanEpoch : 0
}

/**
 * Plays the corp skeleton → scan reveal on the create preview device when the
 * showcase asks for it (or a preview reload calls `requestPreviewDeviceScan`).
 * Web: clip-path wipe on the live scene. Installed app: the same effect runs
 * inside the native preview document, on the glass only, so the phone chassis
 * stays whole; it reports back with STUDIO_PREVIEW_REVEAL_EVENT.
 */
export function usePreviewScan({
  enabled,
  native,
}: {
  enabled: boolean
  native: boolean
}): PreviewScanBuild {
  const scanEpoch = useSyncExternalStore(
    subscribeCompanionShowcase,
    readScanEpoch,
    readScanEpoch,
  )
  const run = enabled && scanEpoch > 0
  const [build, setBuild] = useState<PreviewScanBuild>('3')

  useLayoutEffect(() => {
    if (!run) {
      setBuild('3')
      return
    }
    let dead = false
    const timers: number[] = []
    let unlisten: (() => void) | null = null
    const finish = () => {
      if (dead) return
      setBuild('3')
      patchCompanionShowcase({ previewScanActive: false })
    }
    if (reducedMotion()) {
      finish()
      return () => {
        dead = true
      }
    }
    setBuild('0')
    if (native && !studioAgentPreviewReveal('arm')) {
      finish()
      return () => {
        dead = true
      }
    }
    timers.push(
      window.setTimeout(() => {
        if (dead) return
        setBuild('1')
        if (native) studioAgentPreviewReveal('skeleton')
      }, SHOWCASE_PREVIEW_BLANK_MS),
    )
    timers.push(
      window.setTimeout(() => {
        if (dead) return
        setBuild('2')
        if (!native) {
          timers.push(window.setTimeout(finish, SHOWCASE_PREVIEW_SCAN_MS))
          return
        }
        const onDone = (event: Event) => {
          const detail = (event as CustomEvent<{ type?: string }>).detail
          if (detail?.type === 'done') finish()
        }
        window.addEventListener(STUDIO_PREVIEW_REVEAL_EVENT, onDone)
        unlisten = () =>
          window.removeEventListener(STUDIO_PREVIEW_REVEAL_EVENT, onDone)
        if (!studioAgentPreviewReveal('start', SHOWCASE_PREVIEW_SCAN_MS)) {
          finish()
          return
        }
        timers.push(
          window.setTimeout(
            finish,
            SHOWCASE_PREVIEW_SCAN_MS + SHOWCASE_PREVIEW_NATIVE_GRACE_MS,
          ),
        )
      }, SHOWCASE_PREVIEW_BLANK_MS + SHOWCASE_PREVIEW_SKELETON_MS),
    )
    return () => {
      dead = true
      for (const id of timers) window.clearTimeout(id)
      unlisten?.()
      if (native) studioAgentPreviewReveal('cancel')
      setBuild('3')
    }
  }, [run, scanEpoch, native])

  return run ? build : '3'
}
