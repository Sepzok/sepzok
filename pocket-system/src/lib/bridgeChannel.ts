/** postMessage / CustomEvent channels: emit `sepzok-*`, accept eng-id leftovers. */

const CURRENT_BRIDGE_PREFIX = 'sepzok-'
const LEGACY_BRIDGE_PREFIXES = [
  'sepzap-',
  'zaoget-',
  'pocket-',
  'suyzoy-',
  'sepzod-',
] as const

export function legacyBridgeChannels(current: string): string[] {
  if (!current.startsWith(CURRENT_BRIDGE_PREFIX)) return []
  const rest = current.slice(CURRENT_BRIDGE_PREFIX.length)
  return LEGACY_BRIDGE_PREFIXES.map((prefix) => `${prefix}${rest}`)
}

/**
 * @deprecated Prefer legacyBridgeChannels. Historical helper named after pocket-*.
 * With one leftover, returns sepzod-* when given current or leftover.
 */
export function legacyPocketChannel(current: string): string | null {
  if (current.startsWith(CURRENT_BRIDGE_PREFIX)) {
    return `sepzod-${current.slice(CURRENT_BRIDGE_PREFIX.length)}`
  }
  if (current.startsWith('sepzod-')) return current
  return null
}

function allBridgeNames(name: string): string[] {
  let rest: string | null = null
  for (const prefix of [CURRENT_BRIDGE_PREFIX, ...LEGACY_BRIDGE_PREFIXES]) {
    if (name.startsWith(prefix)) {
      rest = name.slice(prefix.length)
      break
    }
  }
  if (rest == null) return [name]
  return [
    CURRENT_BRIDGE_PREFIX + rest,
    ...LEGACY_BRIDGE_PREFIXES.map((p) => p + rest),
  ]
}

export function isBridgeSource(
  source: unknown,
  currentChannel: string,
): boolean {
  if (source === currentChannel) return true
  if (typeof source !== 'string') return false
  return allBridgeNames(currentChannel).includes(source)
}

export function addHostCustomEventListener(
  currentName: string,
  handler: EventListenerOrEventListenerObject,
  options?: AddEventListenerOptions,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const unique = [...new Set(allBridgeNames(currentName))]
  for (const name of unique) window.addEventListener(name, handler, options)
  return () => {
    for (const name of unique)
      window.removeEventListener(name, handler, options)
  }
}

/** Emit current name only. Native dual-emits; do not pair this with dual-listen on that path. */
export function dispatchHostCustomEvent(
  currentName: string,
  detail?: unknown,
): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(currentName, { detail }))
}

/** Emit current + leftover listeners (once). */
export function dispatchHostEventBoth(currentName: string): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(currentName))
  for (const legacy of legacyBridgeChannels(currentName)) {
    window.dispatchEvent(new Event(legacy))
  }
}
