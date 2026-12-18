import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  appMenusEnsureIsScoped,
  forbiddenScriptInstalls,
} from '../scripts/check-opt-in-module-install.mjs'
import {
  assertHostToolingHasNoModuleJson,
  assertPackBenchPathGate,
  assertStartWiresHostTooling,
} from '../scripts/check-session-feature-form.mjs'
import { resolveHostToolingPluginRoots } from '../scripts/resolve-host-tooling-plugins.mjs'

const here = dirname(fileURLToPath(import.meta.url))

test('product scripts never bulk-install non-sepzok modules', () => {
  assert.deepEqual(forbiddenScriptInstalls(), [])
  assert.equal(appMenusEnsureIsScoped(), '')
})

test('appMenus keeps sepzok ensure on contrib spaces only', () => {
  const text = readFileSync(join(here, '../src/client/appMenus.ts'), 'utf8')
  assert.match(text, /Does not install sepzok on every project space/)
  assert.ok(!/pack_bench/.test(text), 'appMenus must not mention pack_bench install')
})

test('pack-bench is Cordis host tooling, not a space module', () => {
  assert.deepEqual(assertHostToolingHasNoModuleJson(), [])
  assert.equal(assertStartWiresHostTooling(), '')
  assert.equal(assertPackBenchPathGate(), '')
  const roots = resolveHostToolingPluginRoots()
  assert.ok(
    roots.some((r) => r.endsWith('dsh-pack-bench')),
    'start must be able to resolve dsh-pack-bench as host tooling',
  )
})
