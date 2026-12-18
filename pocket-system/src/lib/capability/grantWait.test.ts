import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it, beforeEach, mock } from 'node:test'
import {
  bindGrantWaitOpener,
  unbindGrantWaitOpener,
  waitForAppGrant,
  resetGrantWaitForTests,
  resolveGrantWait,
  GRANT_WAIT_TIMEOUT_MS,
} from './grantWait.ts'
import type { PocketApp } from '../../types.ts'

function app(): PocketApp {
  return {
    id: 'a1',
    name: 't',
    description: '',
    files: { 'index.html': '<!doctype html>' },
    entry: 'index.html',
    createdAt: 1,
    updatedAt: 1,
    messages: [],
  }
}

describe('grantWait opener ownership', () => {
  beforeEach(() => {
    resetGrantWaitForTests()
  })

  it('does not clear Run opener when Studio unbinds after Run rebound', async () => {
    let studioOpen = 0
    let runOpen = 0
    const studioFn = () => {
      studioOpen += 1
    }
    const runFn = () => {
      runOpen += 1
    }
    bindGrantWaitOpener(studioFn)
    bindGrantWaitOpener(runFn)
    unbindGrantWaitOpener(studioFn)
    const pending = waitForAppGrant(app())
    assert.equal(runOpen, 1)
    assert.equal(studioOpen, 0)
    resolveGrantWait('granted')
    assert.equal(await pending, 'granted')
  })

  it('restores Run opener when Studio binds on top then unbinds', async () => {
    let studioOpen = 0
    let runOpen = 0
    const studioFn = () => {
      studioOpen += 1
    }
    const runFn = () => {
      runOpen += 1
    }
    bindGrantWaitOpener(runFn)
    bindGrantWaitOpener(studioFn)
    unbindGrantWaitOpener(studioFn)
    const pending = waitForAppGrant(app())
    assert.equal(runOpen, 1)
    assert.equal(studioOpen, 0)
    resolveGrantWait('granted')
    assert.equal(await pending, 'granted')
  })

  it('clears only when the same opener unbinds', async () => {
    const fn = () => {}
    bindGrantWaitOpener(fn)
    unbindGrantWaitOpener(fn)
    assert.equal(await waitForAppGrant(app()), 'cancelled')
  })

  it('only the owning surface cancels its outstanding sheet', async () => {
    const run = () => {}
    const studio = () => {}
    bindGrantWaitOpener(run)
    const first = waitForAppGrant(app())
    bindGrantWaitOpener(studio)
    unbindGrantWaitOpener(run)
    assert.equal(await first, 'cancelled')
    const second = waitForAppGrant(app())
    unbindGrantWaitOpener(run)
    resolveGrantWait('granted')
    assert.equal(await second, 'granted')
  })

  it('shares one pending grant and timeout settles every waiter', async () => {
    mock.timers.enable({ apis: ['setTimeout'] })
    try {
      let openCount = 0
      const fn = () => {
        openCount += 1
      }
      bindGrantWaitOpener(fn)
      const first = waitForAppGrant(app())
      const second = waitForAppGrant(app())
      assert.equal(openCount, 1)
      mock.timers.tick(GRANT_WAIT_TIMEOUT_MS)
      assert.equal(await first, 'cancelled')
      assert.equal(await second, 'cancelled')

      const retry = waitForAppGrant(app())
      assert.equal(openCount, 2)
      resolveGrantWait('granted')
      assert.equal(await retry, 'granted')
    } finally {
      mock.timers.reset()
    }
  })

  it('opener throw releases wait so invoke can retry', async () => {
    bindGrantWaitOpener(() => {
      throw new Error('open failed')
    })
    assert.equal(await waitForAppGrant(app()), 'cancelled')

    let opens = 0
    bindGrantWaitOpener(() => {
      opens += 1
    })
    const pending = waitForAppGrant(app())
    assert.equal(opens, 1)
    resolveGrantWait('granted')
    assert.equal(await pending, 'granted')
  })

  it('unbind last opener cancels an in-flight grant wait', async () => {
    const fn = () => {}
    bindGrantWaitOpener(fn)
    const pending = waitForAppGrant(app())
    unbindGrantWaitOpener(fn)
    assert.equal(await pending, 'cancelled')
    assert.equal(await waitForAppGrant(app()), 'cancelled')
  })

  it('Studio only binds the grant opener while sessionActive', () => {
    const view = readStudioViewSource()
    const at = view.indexOf('bindGrantWaitOpener(openGrant)')
    assert.ok(at > 0)
    const block = view.slice(Math.max(0, at - 320), at + 160)
    assert.match(block, /if \(!sessionActive\)/)
    assert.match(block, /openGrant = \(target/)
    assert.match(block, /setGrantTarget\(target\)/)
    assert.match(block, /\[sessionActive\]/)
  })
})
