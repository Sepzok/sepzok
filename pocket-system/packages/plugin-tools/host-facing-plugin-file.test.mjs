import assert from 'node:assert/strict'
import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { hostFacingPluginFile } from './host-bundle-index.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

test('a realpathed plugin file maps back onto this checkout plugins directory', () => {
  const logical = join(root, 'plugins/node-hosted/web/components/OfficialNodesScanSection.tsx')
  const faced = hostFacingPluginFile(root, realpathSync(logical))
  assert.equal(realpathSync(faced), realpathSync(logical))
  assert.equal(faced.startsWith(join(root, 'plugins')), true)
})

test('a host source file stays on its own path', () => {
  const file = join(root, 'src/main.tsx')
  assert.equal(hostFacingPluginFile(root, file), file)
})
