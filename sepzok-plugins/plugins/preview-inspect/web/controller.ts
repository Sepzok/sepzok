import {
  capturePreviewForProbe,
  onPreviewProbeMessage,
  postToPreviewProbe,
} from '../../../src/lib/studio/previewProbe'
import type { StudioPluginHost } from '../../../src/lib/studio/studioPluginHost'
import { getLocale } from '../../../src/lib/i18n/runtime'
import { pickedImageFromDataUrl } from '../../../src/lib/pickImageFiles'
import { PREVIEW_INSPECT_PROBE_ID } from './probeScript'
import { composeInspectNote, locateElementInFiles, parseInspectInfo, type InspectInfo } from './compose'

export const INSPECT_START_TIMEOUT_MS = 1500

export type InspectState =
  | { status: 'idle' }
  | { status: 'starting' }
  | { status: 'picking' }
  | { status: 'capturing'; info: InspectInfo }
  | { status: 'compose'; info: InspectInfo; shot: string | null }
  | { status: 'error'; error: 'notReady' | 'badReport' | 'sendFailed'; info?: InspectInfo; shot?: string | null }

export type InspectController = {
  toggle: () => void
  cancel: () => void
  submit: (note: string) => Promise<void>
  dispose: () => void
  subscribe: (fn: () => void) => () => void
  getState: () => InspectState
}

type Deps = {
  post: (id: string, message: { type: string } & Record<string, unknown>) => boolean
  onMessage: (id: string, fn: (msg: { type: string } & Record<string, unknown>) => void) => () => void
  capture: () => Promise<string | null>
  timeoutMs: number
  pickImage: (dataUrl: string, name: string) => Promise<{ dataUrl: string; name?: string } | null>
}

const defaultDeps: Deps = {
  post: postToPreviewProbe,
  onMessage: onPreviewProbeMessage,
  capture: capturePreviewForProbe,
  timeoutMs: INSPECT_START_TIMEOUT_MS,
  pickImage: (dataUrl, name) => pickedImageFromDataUrl(dataUrl, name),
}

export function createInspectController(host: StudioPluginHost, deps: Deps = defaultDeps): InspectController {
  let state: InspectState = { status: 'idle' }
  let offMessage: (() => void) | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let disposed = false
  const listeners = new Set<() => void>()

  const emit = () => {
    for (const fn of [...listeners]) fn()
  }
  const set = (next: InspectState) => {
    state = next
    emit()
  }
  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  const handle = (msg: { type: string } & Record<string, unknown>) => {
    if (disposed) return
    const cur = state
    if (msg.type === 'entered') {
      if (cur.status === 'starting') {
        clearTimer()
        set({ status: 'picking' })
      }
      return
    }
    if (msg.type === 'cancel') {
      if (cur.status === 'picking' || cur.status === 'starting') {
        clearTimer()
        set({ status: 'idle' })
      }
      return
    }
    if (msg.type !== 'picked') return
    if (cur.status !== 'picking') return
    clearTimer()
    const info = parseInspectInfo(msg)
    if (!info) {
      deps.post(PREVIEW_INSPECT_PROBE_ID, { type: 'clear' })
      set({ status: 'error', error: 'badReport' })
      return
    }
    set({ status: 'capturing', info })
    void deps.capture().then((shot) => {
      if (disposed) return
      if (state.status === 'capturing' && state.info === info) {
        set({ status: 'compose', info, shot })
      }
    })
  }

  const ensureListener = () => {
    if (!offMessage) offMessage = deps.onMessage(PREVIEW_INSPECT_PROBE_ID, handle)
  }

  const toggle = () => {
    if (disposed) return
    const cur = state
    if (cur.status === 'idle' || cur.status === 'error') {
      ensureListener()
      const ok = deps.post(PREVIEW_INSPECT_PROBE_ID, { type: 'enter' })
      if (!ok) {
        set({ status: 'error', error: 'notReady' })
        return
      }
      set({ status: 'starting' })
      clearTimer()
      timer = setTimeout(() => {
        if (!disposed && state.status === 'starting') {
          deps.post(PREVIEW_INSPECT_PROBE_ID, { type: 'exit' })
          set({ status: 'error', error: 'notReady' })
        }
      }, deps.timeoutMs)
      return
    }
    if (cur.status === 'picking' || cur.status === 'starting') {
      clearTimer()
      deps.post(PREVIEW_INSPECT_PROBE_ID, { type: 'exit' })
      set({ status: 'idle' })
    }
  }

  const cancel = () => {
    if (disposed) return
    clearTimer()
    deps.post(PREVIEW_INSPECT_PROBE_ID, { type: 'clear' })
    set({ status: 'idle' })
  }

  const submit = async (note: string) => {
    if (disposed) return
    const cur = state
    if (cur.status !== 'compose') return
    const info = cur.info
    const { shot } = cur
    const app = host.getApp()
    const candidates = locateElementInFiles(app.files ?? {}, info)
    const text = composeInspectNote({ info, note, candidates, locale: getLocale() })
    let images: { dataUrl: string; name?: string }[] | undefined
    if (shot) {
      const picked = await deps.pickImage(shot, 'inspect.jpg')
      if (picked) images = [{ dataUrl: picked.dataUrl, name: picked.name }]
    }
    try {
      await host.send({ text, images, skipCustomWrap: true, asModify: true })
    } catch {
      set({ status: 'error', error: 'sendFailed', info, shot })
      return
    }
    deps.post(PREVIEW_INSPECT_PROBE_ID, { type: 'clear' })
    set({ status: 'idle' })
  }

  const dispose = () => {
    disposed = true
    clearTimer()
    offMessage?.()
    offMessage = null
    listeners.clear()
  }

  return {
    toggle,
    cancel,
    submit,
    dispose,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    getState: () => state,
  }
}
