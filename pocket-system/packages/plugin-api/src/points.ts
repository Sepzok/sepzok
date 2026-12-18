export type SlotPolicy = 'exclusive' | 'facade' | 'multicast'

export type ExtensionPoint = {
  id: string
  policy: SlotPolicy
  stability: 'stable' | 'experimental'
}

/** Kernel extension points. experimental until a plugin is the only provider. */
export const KERNEL_EXTENSION_POINTS: readonly ExtensionPoint[] = [
  { id: 'native.bridge', policy: 'exclusive', stability: 'experimental' },
  { id: 'lightapp.api', policy: 'multicast', stability: 'experimental' },
  { id: 'settings.page', policy: 'multicast', stability: 'experimental' },
  { id: 'settings.nav', policy: 'multicast', stability: 'experimental' },
  { id: 'home.entry', policy: 'multicast', stability: 'experimental' },
  { id: 'shell.tab', policy: 'multicast', stability: 'experimental' },
  { id: 'boot.gate', policy: 'exclusive', stability: 'experimental' },
  { id: 'agent.tool', policy: 'multicast', stability: 'experimental' },
  { id: 'agent.doc', policy: 'multicast', stability: 'experimental' },
  { id: 'llm.chat', policy: 'facade', stability: 'experimental' },
  { id: 'plugin.storage', policy: 'exclusive', stability: 'experimental' },
  { id: 'i18n.string', policy: 'multicast', stability: 'experimental' },
]
