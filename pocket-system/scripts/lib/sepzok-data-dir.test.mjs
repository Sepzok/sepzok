import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  assertPocketDataRootShape,
  resolvePocketDataDir,
  resolvePocketDataDirForHost,
} from './sepzok-data-dir.mjs'

describe('assertPocketDataRootShape', () => {
  it('rejects Application Support container', () => {
    assert.throws(
      () =>
        assertPocketDataRootShape(
          '/Users/demo/Library/Application Support',
        ),
      /Application Support/,
    )
  })

  it('allows sepzok-data under Application Support', () => {
    const p = '/Users/demo/Library/Application Support/sepzok-data'
    assert.equal(assertPocketDataRootShape(p), p)
  })

  it('rejects shell-truncated …/Library/Application', () => {
    assert.throws(
      () => assertPocketDataRootShape('/Users/demo/Library/Application'),
      /截断/,
    )
  })
})

describe('resolvePocketDataDirForHost', () => {
  it('honors SEPZOK_DATA_DIR for every host', () => {
    const env = { SEPZOK_DATA_DIR: '/tmp/custom-sepzok-data' }
    assert.equal(resolvePocketDataDirForHost('web', env), '/tmp/custom-sepzok-data')
    assert.equal(resolvePocketDataDirForHost('macos', env), '/tmp/custom-sepzok-data')
    assert.equal(resolvePocketDataDirForHost('windows', env), '/tmp/custom-sepzok-data')
  })

  it('rejects SEPZOK_DATA_DIR pointing at Application Support', () => {
    const env = {
      SEPZOK_DATA_DIR: '/Users/demo/Library/Application Support',
    }
    assert.throws(() => resolvePocketDataDirForHost('macos', env), /Application Support/)
  })

  it('web defaults: Darwin Application Support; else ~/.sepzok chain', () => {
    const home = '/Users/example'
    const path = resolvePocketDataDirForHost('web', {}, home)
    if (process.platform === 'darwin') {
      assert.equal(
        path,
        join(home, 'Library', 'Application Support', 'sepzok-data'),
      )
    } else {
      assert.equal(path, join(home, '.sepzok', 'sepzok-data'))
    }
  })

  it('uses Application Support for macos when no env', () => {
    const home = '/Users/example'
    const path = resolvePocketDataDirForHost('macos', {}, home)
    assert.equal(path, join(home, 'Library', 'Application Support', 'sepzok-data'))
  })

  it('uses AppData for windows when no env', () => {
    const home = 'C:\\Users\\example'
    const path = resolvePocketDataDirForHost(
      'windows',
      { APPDATA: 'C:\\Users\\example\\AppData\\Roaming' },
      home,
    )
    assert.equal(path, join('C:\\Users\\example\\AppData\\Roaming', 'sepzok-data'))
  })

  it('resolvePocketDataDir matches web host', () => {
    const home = homedir()
    assert.equal(resolvePocketDataDir({}, home), resolvePocketDataDirForHost('web', {}, home))
  })
})
