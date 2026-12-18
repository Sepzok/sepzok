/**
 * iOS Simulator helpers for the device hub.
 */

/** Default handset when several sims are available. */
export const DEFAULT_IOS_SIMULATOR_NAME = 'iPhone 17e'

/**
 * Device-hub rows use `Name (Runtime…)` from simctl `row.name`.
 * @param {string} label
 * @param {string} preferredName
 */
export function iosSimulatorLabelMatches(label, preferredName) {
  const name = String(label || '').trim()
  const want = String(preferredName || '').trim()
  if (!name || !want) return false
  if (name === want) return true
  // Exact device name before runtime suffix: "iPhone 17e (iOS-26-…"
  return name.startsWith(`${want} (`)
}

/**
 * Prefer preferred name (Booted first among matches), else first row.
 * @param {Array<{ udid?: string, name?: string, state?: string }>} devices
 * @param {string} [preferredName]
 * @returns {string}
 */
export function pickDefaultIosSimulatorUdid(
  devices,
  preferredName = DEFAULT_IOS_SIMULATOR_NAME,
) {
  const rows = Array.isArray(devices) ? devices.filter((d) => d && d.udid) : []
  if (!rows.length) return ''
  const matches = rows.filter((d) =>
    iosSimulatorLabelMatches(String(d.name || ''), preferredName),
  )
  if (!matches.length) return String(rows[0].udid)
  const booted = matches.find((d) => /booted/i.test(String(d.state || '')))
  return String((booted || matches[0]).udid)
}

/**
 * Sort: preferred name first, then locale name.
 * @param {Array<{ udid: string, name: string, state: string }>} devices
 * @param {string} [preferredName]
 */
export function sortIosSimulatorDevices(
  devices,
  preferredName = DEFAULT_IOS_SIMULATOR_NAME,
) {
  const rows = Array.isArray(devices) ? [...devices] : []
  rows.sort((a, b) => {
    const ap = iosSimulatorLabelMatches(a.name, preferredName) ? 0 : 1
    const bp = iosSimulatorLabelMatches(b.name, preferredName) ? 0 : 1
    if (ap !== bp) return ap - bp
    return String(a.name).localeCompare(String(b.name), 'zh')
  })
  return rows
}
