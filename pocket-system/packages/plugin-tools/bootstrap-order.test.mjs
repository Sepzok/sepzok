import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const read = (name) => readFileSync(join(HERE, name), 'utf8')

// Channel manifests must be synced before the android module map is derived from them.
for (const writer of ['bootstrap.mjs', 'write-android-modules.mjs']) {
  test(`${writer} syncs channel manifests before the android module map`, () => {
    const text = read(writer)
    const sync = text.indexOf('syncChannelManifests(')
    const map = text.indexOf('androidModuleMap({')
    assert.ok(sync >= 0, `${writer} must call syncChannelManifests(`)
    assert.ok(map >= 0, `${writer} must call androidModuleMap({`)
    assert.ok(sync < map, `${writer}: syncChannelManifests must come before androidModuleMap({`)
  })
}
