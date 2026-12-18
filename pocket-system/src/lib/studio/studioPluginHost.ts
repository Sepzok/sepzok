/**
 * Stable session port for studio capability packages.
 * A new package uses these methods only. A missing method is a core contract
 * change, not a field added for one package.
 */
import type { ApiSettings, ChatMessage, PocketApp } from '../../types'

export type StudioPluginSendOverride = {
  text?: string
  images?: { dataUrl: string; name?: string }[]
  skipCustomWrap?: boolean
  asModify?: boolean
  skipBrief?: boolean
  skipUserMessage?: boolean
  asIdea?: boolean
}

export type StudioPluginHost = {
  getApp: () => PocketApp
  subscribe: (fn: () => void) => () => void
  appendTranscript: (msg: ChatMessage) => Promise<void> | void
  runAgent: (
    userContent: string,
    baseApp: PocketApp,
    attachments?: ChatMessage['attachments'],
    opts?: { agentUserPrompt?: string; skipUserMessage?: boolean },
  ) => Promise<{ ok: boolean }>
  persist: (
    next: PocketApp,
    opts?: { preserveDiskFiles?: boolean },
  ) => Promise<PocketApp>
  send: (override?: StudioPluginSendOverride) => Promise<void>
  /** Start the host run inside an already-open run view. Does not pick the frame. */
  openRun: () => void
  setBusy: (busy: boolean) => void
  canRun: () => boolean
  getSettings: () => ApiSettings
}

export type StudioPluginRegistration = {
  id: string
  /** Mount-to-unmount. Keyed by the session host, including a parked session. */
  attach?: (host: StudioPluginHost) => void | (() => void)
  /** Foreground only: pages, commands, and the attachment stack. */
  activate: (host: StudioPluginHost) => void | (() => void)
  deactivate?: () => void
}

const plugins: StudioPluginRegistration[] = []
let cleanups: Array<() => void> = []
const attached = new Map<StudioPluginHost, Array<() => void>>()

export function addStudioPlugin(plugin: StudioPluginRegistration): void {
  const index = plugins.findIndex((row) => row.id === plugin.id)
  if (index >= 0) plugins[index] = plugin
  else plugins.push(plugin)
}

export function listStudioPluginIds(): string[] {
  return plugins.map((row) => row.id)
}

function detachStudioPlugins(host: StudioPluginHost): void {
  const undos = attached.get(host)
  if (!undos) return
  attached.delete(host)
  for (const undo of undos.splice(0)) {
    try {
      undo()
    } catch {
      /* package detach is best-effort on unmount */
    }
  }
}

/** Bind this session's actions, foot, preview, and floors. Returns the undo. */
export function attachStudioPlugins(host: StudioPluginHost): () => void {
  detachStudioPlugins(host)
  const undos: Array<() => void> = []
  for (const plugin of plugins) {
    const undo = plugin.attach?.(host)
    if (typeof undo === 'function') undos.push(undo)
  }
  attached.set(host, undos)
  return () => detachStudioPlugins(host)
}

export function activateStudioPlugins(host: StudioPluginHost): void {
  deactivateStudioPlugins()
  for (const plugin of plugins) {
    const undo = plugin.activate(host)
    if (typeof undo === 'function') cleanups.push(undo)
  }
}

export function deactivateStudioPlugins(): void {
  for (const undo of cleanups.splice(0)) {
    try {
      undo()
    } catch {
      /* package cleanup is best-effort on session leave */
    }
  }
  for (const plugin of [...plugins].reverse()) {
    try {
      plugin.deactivate?.()
    } catch {
      /* already idle */
    }
  }
}

export function resetStudioPluginsForTests(): void {
  deactivateStudioPlugins()
  for (const host of [...attached.keys()]) detachStudioPlugins(host)
  plugins.length = 0
}
