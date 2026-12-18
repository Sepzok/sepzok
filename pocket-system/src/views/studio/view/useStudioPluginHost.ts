import { useEffect, useLayoutEffect, useRef } from 'react'
import { bindCreateSessionRuntime } from '../../../lib/studio/createSessionRuntime.ts'
import {
  bindForegroundSessionHost,
  clearForegroundSessionHost,
  emitCreateFloors,
  releaseCreateFloors,
} from '../../../lib/studio/createSurfaceBridge.tsx'
import { releaseStudioSlots } from '../../../lib/studio/studioSlots.tsx'
import {
  activateStudioPlugins,
  attachStudioPlugins,
  deactivateStudioPlugins,
  type StudioPluginHost,
} from '../../../lib/studio/studioPluginHost.ts'
import { installStudioPlugins } from '../../../studio-plugins/manifest.ts'

export function useStudioPluginHostRefs(studioBag: Record<string, any>) {
  const { appRef, settings } = studioBag
  const pluginListenersRef = useRef(new Set<() => void>())
  Object.assign(studioBag, { pluginListenersRef })
  const pluginHostRef = useRef<StudioPluginHost | null>(null)
  Object.assign(studioBag, { pluginHostRef })
  if (!pluginHostRef.current) {
    pluginHostRef.current = {
      getApp: () => appRef.current,
      subscribe: (fn) => {
        pluginListenersRef.current.add(fn)
        return () => {
          pluginListenersRef.current.delete(fn)
        }
      },
      appendTranscript: () => {},
      runAgent: async () => ({ ok: true }),
      persist: async (next) => next,
      send: async () => {},
      openRun: () => {},
      setBusy: () => {},
      canRun: () => false,
      getSettings: () => settings,
    }
  }
  const pluginHost = pluginHostRef.current
  Object.assign(studioBag, { pluginHost })
  return { pluginHost, pluginListenersRef, pluginHostRef }
}

export function useStudioPluginHostAfterRun(studioBag: Record<string, any>) {
  const { createSessionRuntime, dismissPendingAskRef, pluginHost } = studioBag
  bindCreateSessionRuntime(pluginHost, createSessionRuntime)
  dismissPendingAskRef.current = studioBag.dismissPendingAsk
}

export function useStudioPluginHostWire(studioBag: Record<string, any>) {
  const {
    appendTranscript,
    createModeRunEnabled,
    openCreateRun,
    persist,
    pluginHost,
    runAgent,
    send,
    sessionActive,
    setBusy,
    settings,
  } = studioBag

  pluginHost.appendTranscript = appendTranscript
  pluginHost.runAgent = runAgent
  pluginHost.persist = persist
  pluginHost.send = send
  pluginHost.openRun = () => openCreateRun()
  pluginHost.setBusy = setBusy
  pluginHost.canRun = () => createModeRunEnabled
  pluginHost.getSettings = () => settings

  // Body mounts only after enter, with sessionActive already true. Passive
  // effects on that first commit (idea handoff) call requireSessionActions.
  // Layout runs before those effects, so a missing bind cannot take down the page.
  useLayoutEffect(() => {
    installStudioPlugins()
    const detach = attachStudioPlugins(pluginHost)
    return () => {
      detach()
      releaseCreateFloors(pluginHost)
      releaseStudioSlots(pluginHost)
    }
  }, [pluginHost])

  useEffect(() => {
    if (!sessionActive) return
    bindForegroundSessionHost(pluginHost)
    activateStudioPlugins(pluginHost)
    return () => {
      clearForegroundSessionHost(pluginHost)
      deactivateStudioPlugins()
    }
  }, [sessionActive, pluginHost])
}

export function useStudioPluginFloorsTick(studioBag: Record<string, any>) {
  const { pluginHost, pluginListenersRef } = studioBag
  useLayoutEffect(() => {
    emitCreateFloors(pluginHost)
    for (const fn of pluginListenersRef.current) fn()
  })
}