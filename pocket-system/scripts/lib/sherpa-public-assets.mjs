/**
 * Sherpa-onnx engine WASM under public/sherpa-onnx ships only when ondevice.speech is on.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
export const SPEECH_CAPABILITY = 'ondevice.speech'
export const SHERPA_PUBLIC_DIR = 'sherpa-onnx'
export const SPA_PRODUCT_BUDGET_META = 'spa-product-budget.json'

/** Capability cell from a baked channel surface. */
export function surfaceShipsSherpaPublic(capabilities) {
  return capabilities?.[SPEECH_CAPABILITY] === 'on'
}

export function writeSpaProductBudgetMeta(outDir, meta) {
  writeFileSync(
    join(outDir, SPA_PRODUCT_BUDGET_META),
    `${JSON.stringify(meta, null, 0)}\n`,
    'utf8',
  )
}

export function readSpaProductBudgetMeta(distRoot) {
  const file = join(distRoot, SPA_PRODUCT_BUDGET_META)
  if (!existsSync(file)) {
    throw new Error(`${SPA_PRODUCT_BUDGET_META} missing under ${distRoot}`)
  }
  let parsed
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'))
  } catch (err) {
    throw new Error(
      `${SPA_PRODUCT_BUDGET_META} is not valid JSON: ${err instanceof Error ? err.message : err}`,
    )
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`${SPA_PRODUCT_BUDGET_META} must be a JSON object`)
  }
  return parsed
}

export function pruneSherpaPublicFromDist(outDir, enabled) {
  const sherpaDir = join(outDir, SHERPA_PUBLIC_DIR)
  if (!enabled && existsSync(sherpaDir)) {
    rmSync(sherpaDir, { recursive: true, force: true })
  }
}

/**
 * Vite plugin: drop copied public/sherpa-onnx when this channel has no speech.
 * @param {{ rootDir: string, enabled: boolean, channelId?: string }} opts
 */
export function sherpaPublicVitePlugin({ rootDir, enabled, channelId = '' }) {
  let outDir = join(rootDir, 'dist')
  return {
    name: 'sherpa-public-assets',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      pruneSherpaPublicFromDist(outDir, enabled)
      writeSpaProductBudgetMeta(outDir, {
        channelId,
        shipsSherpaPublic: enabled,
        ondeviceSpeech: enabled ? 'on' : 'off',
      })
    },
  }
}