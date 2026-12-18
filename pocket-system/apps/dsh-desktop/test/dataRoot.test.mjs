import assert from 'node:assert/strict'
import { join } from 'node:path'
import test from 'node:test'
import { resolveDshDesktopDataRoot } from '../src/shared/dataRoot.mjs'

test('explicit --data wins over env and platform default', () => {
  const path = resolveDshDesktopDataRoot('/tmp/explicit-data', {
    SEPZOK_DATA_DIR: '/tmp/env-data',
  }, '/Users/example', 'darwin')
  assert.equal(path, '/tmp/explicit-data')
})

test('darwin defaults to macOS Application Support sepzok-data', () => {
  const home = '/Users/example'
  const path = resolveDshDesktopDataRoot(null, {}, home, 'darwin')
  assert.equal(path, join(home, 'Library', 'Application Support', 'sepzok-data'))
})

// The web host picks its default from the running OS, so this only holds off macOS.
test('non-darwin defaults to web ~/.sepzok/sepzok-data', { skip: process.platform === 'darwin' }, () => {
  const home = '/home/example'
  const path = resolveDshDesktopDataRoot(null, {}, home, 'linux')
  assert.equal(path, join(home, '.sepzok', 'sepzok-data'))
})

test('SEPZOK_DATA_DIR wins when no explicit path', () => {
  const path = resolveDshDesktopDataRoot(null, {
    SEPZOK_DATA_DIR: '/tmp/env-sepzok-data',
  }, '/Users/example', 'darwin')
  assert.equal(path, '/tmp/env-sepzok-data')
})
