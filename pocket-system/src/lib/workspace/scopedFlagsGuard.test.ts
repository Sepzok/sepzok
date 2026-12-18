import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const root = fileURLToPath(new URL('../../..', import.meta.url))
const libRoot = join(root, 'src', 'lib')

/** Quoted storage keys that name a one-time data migration or dedupe. */
const ONCE_FLAG_LITERAL = /['"`]sepzok\.[^'"`\n]*(?:migrated|deduped)[^'"`\n]*['"`]/

/**
 * Files whose once-flag is not tied to one workspace's data. A new entry
 * needs a reason that holds across workspaces on the same device.
 */
const DEVICE_LEVEL_ONCE_FLAGS: Record<string, string> = {
  'src/lib/hostDataUpgrades/store.ts':
    'retired device-wide flags listed only so they get removed',
  'src/lib/llm/ondeviceModelIds.generated.ts':
    'migrates downloaded model files and engine choice, which belong to the device',
  'src/lib/settings.ts':
    'marker only; the settings blob it guards is parked with the connections',
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full)
  }
  return out
}

describe('once-flags for workspace data', () => {
  it('every migration flag is keyed per workspace or listed as device-level', () => {
    const offenders: string[] = []
    for (const file of walk(libRoot)) {
      const rel = relative(root, file)
      const source = readFileSync(file, 'utf8')
      if (!ONCE_FLAG_LITERAL.test(source)) continue
      if (rel in DEVICE_LEVEL_ONCE_FLAGS) continue
      if (!source.includes('workspaceScopedFlagKey(')) offenders.push(rel)
    }
    assert.deepEqual(
      offenders,
      [],
      'A device-wide once-flag marks every later workspace as migrated. ' +
        'Key it with workspaceScopedFlagKey(), or list the file with a reason.',
    )
  })

  it('device-level allowlist only names files that still carry a flag', () => {
    for (const rel of Object.keys(DEVICE_LEVEL_ONCE_FLAGS)) {
      const source = readFileSync(join(root, rel), 'utf8')
      assert.ok(ONCE_FLAG_LITERAL.test(source), `${rel} no longer has a once-flag`)
    }
  })
})
