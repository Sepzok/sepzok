// @ts-check

const PRESETS = Object.freeze({
  fast: Object.freeze({
    mode: 'fast',
    headless: true,
    slowMo: 0,
    channel: 'chrome',
  }),
  slow: Object.freeze({
    mode: 'slow',
    headless: false,
    slowMo: 350,
    channel: 'chrome',
  }),
})

/**
 * @param {unknown} raw
 * @returns {'fast' | 'slow'}
 */
function parseMode(raw) {
  if (raw == null || raw === '') return 'fast'
  const mode = String(raw).trim()
  if (mode === 'fast' || mode === 'slow') return mode
  throw new Error(
    `POCKET_E2E_MODE must be fast|slow, got ${JSON.stringify(raw)}`,
  )
}

/**
 * @param {unknown} raw
 * @returns {number | null}
 */
function parseSlowMoOverride(raw) {
  if (raw == null || raw === '') return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(
      `POCKET_E2E_SLOWMO must be a non-negative number, got ${JSON.stringify(raw)}`,
    )
  }
  return n
}

/**
 * @param {{ mode?: unknown, slowMo?: unknown }} [input]
 */
function resolveLaunch(input = {}) {
  const mode = parseMode(
    Object.prototype.hasOwnProperty.call(input, 'mode')
      ? input.mode
      : process.env.POCKET_E2E_MODE,
  )
  const preset = PRESETS[mode]
  const override = parseSlowMoOverride(
    Object.prototype.hasOwnProperty.call(input, 'slowMo')
      ? input.slowMo
      : process.env.POCKET_E2E_SLOWMO,
  )
  return {
    mode: preset.mode,
    headless: preset.headless,
    slowMo: override == null ? preset.slowMo : override,
    channel: preset.channel,
  }
}

module.exports = {
  PRESETS,
  parseMode,
  parseSlowMoOverride,
  resolveLaunch,
}
