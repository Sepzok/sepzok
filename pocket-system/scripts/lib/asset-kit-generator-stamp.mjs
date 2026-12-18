/**
 * Provenance stamp for generated webgl-shared kit sources.
 *
 * A generated source (gitignored) is only trusted when it was written by the
 * generator script that is on disk now. The stamp records the sha256 of the
 * generator script per output file. A missing or different stamp means the
 * source may carry old branding / old generator output and must be regenerated.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const GENERATOR_STAMP_FILE = '.generated-source-stamps.json'

export function generatorHash(scriptPath) {
  return createHash('sha256').update(readFileSync(scriptPath)).digest('hex')
}

export function loadGeneratorStamps(sharedDir) {
  const p = join(sharedDir, GENERATOR_STAMP_FILE)
  if (!existsSync(p)) return {}
  try {
    const v = JSON.parse(readFileSync(p, 'utf8'))
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export function saveGeneratorStamps(sharedDir, stamps) {
  writeFileSync(
    join(sharedDir, GENERATOR_STAMP_FILE),
    JSON.stringify(stamps, null, 2) + '\n',
    'utf8',
  )
}

/**
 * A module is stale when its generated source exists but was not produced by
 * the current generator script (stamp missing or different).
 * Missing sources are not stale here; hosted / packed-only handling covers them.
 */
export function isGeneratedSourceStale(m, { sharedDir, scriptsDir, stamps }) {
  if (!m.generate) return false
  if (!existsSync(join(sharedDir, m.source))) return false
  const expect = generatorHash(join(scriptsDir, m.generate))
  return stamps[m.source] !== expect
}
