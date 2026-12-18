/**
 * iOS Info.plist privacy keys are merged only for plugins the channel lists.
 * Canonical usage strings live in apps/ios-shell/Sepzok/Info.plist until stripped.
 */

const USAGE_STRING_RE = /\t<key>(NS\w+UsageDescription)<\/key>\n\t<string>[^<]*<\/string>\n/g
const BONJOUR_RE = /\t<key>NSBonjourServices<\/key>\n\t<array>[\s\S]*?\t<\/array>\n/g

/** Canonical privacy blocks; channel assembly copies from here, not from hand-edited channel plists. */
export const IOS_PRIVACY_CATALOG_XML = new Map([
  [
    'NSCameraUsageDescription',
    '\t<key>NSCameraUsageDescription</key>\n\t<string>Sepzok needs camera access when a light app takes photos or scans codes.</string>\n',
  ],
  [
    'NSMicrophoneUsageDescription',
    '\t<key>NSMicrophoneUsageDescription</key>\n\t<string>Sepzok needs microphone access when a light app records audio or uses voice input.</string>\n',
  ],
  [
    'NSMotionUsageDescription',
    '\t<key>NSMotionUsageDescription</key>\n\t<string>Sepzok needs motion access when a light app reads the step count.</string>\n',
  ],
  [
    'NSBluetoothAlwaysUsageDescription',
    '\t<key>NSBluetoothAlwaysUsageDescription</key>\n\t<string>Sepzok uses Bluetooth to find nearby devices on the same network when Wi‑Fi discovery is unavailable.</string>\n',
  ],
  [
    'NSBluetoothPeripheralUsageDescription',
    '\t<key>NSBluetoothPeripheralUsageDescription</key>\n\t<string>Sepzok uses Bluetooth to find nearby devices on the same network when Wi‑Fi discovery is unavailable.</string>\n',
  ],
  [
    'NSPhotoLibraryUsageDescription',
    '\t<key>NSPhotoLibraryUsageDescription</key>\n\t<string>Sepzok needs photo library access when a light app reads images from your album.</string>\n',
  ],
  [
    'NSPhotoLibraryAddUsageDescription',
    '\t<key>NSPhotoLibraryAddUsageDescription</key>\n\t<string>Sepzok needs permission to save photos and videos when a light app writes to your album.</string>\n',
  ],
  [
    'NSLocalNetworkUsageDescription',
    '\t<key>NSLocalNetworkUsageDescription</key>\n\t<string>Sepzok uses the local network to find nearby devices and transfer files or light apps on the same Wi‑Fi.</string>\n',
  ],
  [
    'NSBonjourServices',
    `\t<key>NSBonjourServices</key>
	<array>
		<string>_sepzok._tcp</string>
		<string>_sepzok-lan._tcp</string>
		<string>_sepzok-xfer._tcp</string>
		<string>_sepzod._tcp</string>
		<string>_sepzod-lan._tcp</string>
	</array>
`,
  ],
])

/** Plugin id sets per privacy key. Bonjour is emitted when any LAN plugin is present. */
export const IOS_PRIVACY_PLUGINS = {
  NSMicrophoneUsageDescription: new Set(['speech-capture', 'ondevice-engine-sherpa']),
  NSMotionUsageDescription: new Set(['step-counter']),
  NSBluetoothAlwaysUsageDescription: new Set(['node-nearby', 'node-linked']),
  NSBluetoothPeripheralUsageDescription: new Set(['node-nearby', 'node-linked']),
  NSLocalNetworkUsageDescription: new Set(['lan-core', 'cast-display', 'node-nearby', 'nearby-transfer']),
  NSBonjourServices: new Set(['lan-core', 'cast-display', 'node-nearby', 'nearby-transfer']),
  NSCameraUsageDescription: new Set(['capture-consent']),
  NSPhotoLibraryUsageDescription: new Set(['gallery-wide-read', 'capture-consent']),
  /** Core host saveUserFileRpc writes images/videos into Photos. */
  NSPhotoLibraryAddUsageDescription: new Set(['__core__']),
}

/**
 * @param {string} template Full Sepzok Info.plist with privacy block present
 * @returns {{ stripped: string, catalog: Map<string, string> }}
 */
export function loadIosPrivacyTemplate(template) {
  const catalog = new Map(IOS_PRIVACY_CATALOG_XML)
  let stripped = template
  stripped = stripped.replace(USAGE_STRING_RE, '')
  stripped = stripped.replace(BONJOUR_RE, '')
  stripped = stripped.replace(
    /\t<!-- Privacy usage strings prepared for light-app \/ future native bridges -->\n/g,
    '',
  )
  stripped = stripped.replace(/\t<!-- Privacy usage strings merged from channel plugins -->\n/g, '')
  return { stripped, catalog }
}

/**
 * @param {Iterable<string>} pluginIds
 * @param {Map<string, string>} catalog
 */
export function iosPrivacyPlistBlocks(pluginIds, catalog) {
  const selected = new Set(pluginIds)
  /** @type {string[]} */
  const blocks = []
  for (const [key, plugins] of Object.entries(IOS_PRIVACY_PLUGINS)) {
    const need =
      key === 'NSPhotoLibraryAddUsageDescription' ||
      [...plugins].some((id) => id !== '__core__' && selected.has(id))
    if (!need) continue
    const block = catalog.get(key)
    if (!block) throw new Error(`missing privacy catalog block for ${key}`)
    blocks.push(block)
  }
  return blocks
}

/**
 * @param {string} stripped Template without privacy keys (may already include channel keys)
 * @param {{ plugins?: string[] }} channel
 * @param {Map<string, string>} catalog
 */
export function mergeIosPrivacyPlist(stripped, channel, catalog) {
  const blocks = iosPrivacyPlistBlocks(channel.plugins || [], catalog)
  if (!blocks.length) return stripped
  const insertAt = stripped.indexOf('\t<key>CFBundleURLTypes</key>')
  if (insertAt < 0) throw new Error('Info.plist has no CFBundleURLTypes anchor')
  const privacy = `\t<!-- Privacy usage strings merged from channel plugins -->\n${blocks.join('')}`
  return `${stripped.slice(0, insertAt)}${privacy}${stripped.slice(insertAt)}`
}

export function iosChannelHasPrivacyKey(channel, key) {
  const plugins = IOS_PRIVACY_PLUGINS[key]
  if (!plugins) return false
  const selected = new Set(channel.plugins || [])
  if (key === 'NSPhotoLibraryAddUsageDescription') return true
  return [...plugins].some((id) => selected.has(id))
}