/**
 * One capability query. The map is the channel baked by Vite, unless the
 * host object already carries `capabilities` — then that declaration is the whole set.
 * Injection keys stay __sepzokShipping, __sepzokRegion, __sepzokDistribution.
 */

export type CapabilityState = 'on' | 'off' | 'stub'

export type LocaleGate = 'off' | 'full' | 'other'

export type OfficialShelfConfig = {
  primary: { tcbEnvId: string; apiBase: string; hostingBase: string }
  legacy: { tcbEnvId: string; apiBase: string; hostingBase: string }
  hostSuffixes: string[]
}

export const EMPTY_OFFICIAL_SHELF: OfficialShelfConfig = {
  primary: { tcbEnvId: '', apiBase: '', hostingBase: '' },
  legacy: { tcbEnvId: '', apiBase: '', hostingBase: '' },
  hostSuffixes: [],
}

export type ChannelConfig = {
  channelId: string
  legalPack: string
  localeFallback: 'zh-CN' | 'en'
  localeGate: LocaleGate
  editionLabel: string
  restrictWebTier: boolean
  allowEnginePlugins: boolean
  publicSiteOrigin: string
  legalPaths: Record<string, string>
  updateChannel: string
  retiredUpdateChannels: string[]
  previewUpdatePrefix: string
  legacyUpdateHost: string
  updateHosts: string[]
  desktopDownloadUrl: string
  /** Shelf host data. Domestic channels carry the full set; overseas channels omit domestic endpoints. */
  officialShelf: OfficialShelfConfig
}

export const EMPTY_CHANNEL_CONFIG: ChannelConfig = {
  channelId: '',
  legalPack: 'zh-CN',
  localeFallback: 'zh-CN',
  localeGate: 'off',
  editionLabel: '',
  restrictWebTier: false,
  allowEnginePlugins: true,
  publicSiteOrigin: '',
  legalPaths: {},
  updateChannel: '',
  retiredUpdateChannels: [],
  previewUpdatePrefix: '',
  legacyUpdateHost: '',
  updateHosts: [],
  desktopDownloadUrl: '',
  officialShelf: EMPTY_OFFICIAL_SHELF,
}

const SHIPPING_KEY = '__sepzokShipping'
const DISTRIBUTION_KEY = '__sepzokDistribution'

function readSlot(key: string): unknown {
  const g = globalThis as typeof globalThis & {
    window?: Record<string, unknown>
  }
  const w = g.window
  if (w && typeof w === 'object' && Object.prototype.hasOwnProperty.call(w, key)) {
    return w[key]
  }
  if (Object.prototype.hasOwnProperty.call(g, key)) {
    return (g as Record<string, unknown>)[key]
  }
  return undefined
}

function hostRecord(): Record<string, unknown> | null {
  const raw = readSlot(SHIPPING_KEY)
  if (typeof raw === 'string' && raw.trim()) return { profileId: raw.trim() }
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>
  return null
}

function bakedCapabilities(): Record<string, string> | null {
  if (typeof __CHANNEL_CAPABILITIES__ === 'undefined' || __CHANNEL_CAPABILITIES__ == null) {
    return null
  }
  return __CHANNEL_CAPABILITIES__
}

function bakedConfig(): ChannelConfig {
  if (typeof __CHANNEL_CONFIG__ === 'undefined' || __CHANNEL_CONFIG__ == null) {
    return EMPTY_CHANNEL_CONFIG
  }
  return { ...EMPTY_CHANNEL_CONFIG, ...__CHANNEL_CONFIG__ } as ChannelConfig
}

export function capabilityState(id: string): CapabilityState {
  const host = hostRecord()
  if (host && Object.prototype.hasOwnProperty.call(host, 'capabilities')) {
    const map = host.capabilities
    // Apple ships only enabled IDs in SepzokCapabilities, including an empty list.
    if (Array.isArray(map)) return map.includes(id) ? 'on' : 'off'
    if (map && typeof map === 'object') {
      const value = (map as Record<string, unknown>)[id]
      if (value === 'on' || value === 'off' || value === 'stub') return value
    }
    return 'off'
  }
  const baked = bakedCapabilities()
  if (baked) {
    const value = baked[id]
    if (value === 'on' || value === 'off' || value === 'stub') return value
    return 'off'
  }
  return 'off'
}

export function capabilityOn(id: string): boolean {
  return capabilityState(id) === 'on'
}

export function channelConfig(): ChannelConfig {
  const host = hostRecord()
  let config = bakedConfig()
  if (host && host.config && typeof host.config === 'object') {
    config = { ...config, ...(host.config as Partial<ChannelConfig>) }
  }
  if (!host) return config
  const legalPack =
    typeof host.legalPack === 'string' && host.legalPack.trim()
      ? host.legalPack.trim()
      : config.legalPack
  const channelId =
    typeof host.profileId === 'string' && host.profileId.trim()
      ? host.profileId.trim()
      : config.channelId
  if (legalPack === config.legalPack && channelId === config.channelId) return config
  return { ...config, legalPack, channelId }
}

export function activeChannelId(): string {
  return channelConfig().channelId
}

/** Raw injected label. Empty until the host script runs. */
export function injectedDistributionLabel(): string | null {
  const raw = readSlot(DISTRIBUTION_KEY)
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return trimmed ? trimmed : null
}

export function installChannelSlot(slot: Record<string, unknown> | null): void {
  const g = globalThis as unknown as { window?: Record<string, unknown> }
  const created = !(g.window && typeof g.window === 'object')
  const window = created ? {} : g.window!
  if (
    created ||
    typeof window.dispatchEvent !== 'function' ||
    typeof window.addEventListener !== 'function'
  ) {
    const bus = new EventTarget()
    if (typeof window.addEventListener !== 'function') {
      window.addEventListener = bus.addEventListener.bind(bus)
      window.removeEventListener = bus.removeEventListener.bind(bus)
    }
    if (typeof window.dispatchEvent !== 'function') {
      window.dispatchEvent = bus.dispatchEvent.bind(bus)
    }
  }
  if (slot == null) delete window[SHIPPING_KEY]
  else window[SHIPPING_KEY] = slot
  g.window = window
}

const ONDEVICE_CAPS = [
  'ondevice.llm',
  'ondevice.speech',
  'ondevice.image',
  'ondevice.ocr',
  'ondevice.detect',
  'ondevice.decision',
] as const

export function onDeviceEnginesOn(): boolean {
  return ONDEVICE_CAPS.some((id) => capabilityOn(id))
}

export function hostModulesOn(): boolean {
  return (
    capabilityOn('module.draw') ||
    capabilityOn('module.voxel') ||
    capabilityOn('module.quoin')
  )
}

export function hostModulesEnabled(): boolean {
  return hostModulesOn()
}

export function byokCapabilityOn(): boolean {
  return capabilityOn('ai.byok')
}

export function playerBootOn(): boolean {
  return capabilityOn('player.boot')
}

export function playerLocalToolsEnabled(): boolean {
  return playerBootOn()
}

export function onDeviceLocalToolsEnabled(): boolean {
  return onDeviceEnginesOn()
}

export function onDevicePluginsAllowed(): boolean {
  return channelConfig().allowEnginePlugins
}

export function webTierRestricted(): boolean {
  return channelConfig().restrictWebTier
}

export function editionTag(): string {
  const injected = injectedDistributionLabel()
  if (injected) return injected
  const baked = channelConfig().editionLabel.trim()
  return baked || 'dev'
}
