/**
 * Decide which generated trees `npm run dev` must fill in.
 * Daily predev skips generators and the asset-kit quality gate.
 */
import { join } from 'node:path'

/** @typedef {{ id: string, label: string, script: string, args: string[], sentinels: string[] }} PredevStepDef */

/** @type {PredevStepDef[]} */
export const PREDEV_STEPS = [
  {
    id: 'packages',
    label: 'official packages',
    script: 'build-packages.mjs',
    args: [],
    sentinels: [
      'public/packages/catalog.json',
      'public/packages/demo-remind.sepzok.json',
    ],
  },
  {
    id: 'constraints',
    label: 'agent constraints',
    script: 'build-agent-constraints.mjs',
    args: [],
    sentinels: [
      'src/lib/agent/constraints/builtin-pack.json',
      'public/agent-constraints/agent-constraints.sepzok.json',
    ],
  },
  {
    id: 'asset-kits',
    label: 'asset kits (no generate)',
    script: 'build-asset-kits.mjs',
    args: ['--no-generate'],
    sentinels: [
      'src/lib/assetKits/builtin-kit.generated.js',
      'public/asset-kits/catalog.json',
    ],
  },
  {
    id: 'sherpa-wasm',
    label: 'sherpa-onnx browser wasm',
    script: 'fetch-sherpa-wasm.mjs',
    args: [],
    sentinels: ['public/sherpa-onnx/sherpa-onnx-wasm-nodejs.wasm'],
  },
]

/**
 * @param {{
 *   root: string,
 *   force?: boolean,
 *   existsFn?: (path: string) => boolean,
 * }} opts
 */
export function planPredev(opts) {
  const existsFn = opts.existsFn
  if (typeof existsFn !== 'function') {
    throw new Error('planPredev: existsFn is required')
  }
  return PREDEV_STEPS.map((step) => {
    const missing = step.sentinels.filter(
      (rel) => !existsFn(join(opts.root, rel)),
    )
    return {
      id: step.id,
      label: step.label,
      script: step.script,
      args: step.args,
      sentinels: step.sentinels,
      missing,
      run: Boolean(opts.force) || missing.length > 0,
    }
  })
}
