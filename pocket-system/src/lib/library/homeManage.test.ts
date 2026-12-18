import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  enterHomeManage,
  exitHomeManage,
  readHomeManage,
  readPendingHomeManageSheetAppId,
  subscribeHomeManage,
} from './homeManage.ts'

describe('home manage pending sheet', () => {
  afterEach(() => {
    exitHomeManage()
  })

  it('opens manage with a pending icon menu, and a bare enter clears it', () => {
    let notices = 0
    const stop = subscribeHomeManage(() => {
      notices += 1
    })
    enterHomeManage('app-1')
    assert.equal(readHomeManage(), true)
    assert.equal(readPendingHomeManageSheetAppId(), 'app-1')
    assert.equal(notices, 1)
    enterHomeManage('app-2')
    assert.equal(readHomeManage(), true)
    assert.equal(readPendingHomeManageSheetAppId(), 'app-2')
    assert.equal(notices, 2)
    enterHomeManage()
    assert.equal(readHomeManage(), true)
    assert.equal(readPendingHomeManageSheetAppId(), null)
    assert.equal(notices, 3)
    exitHomeManage()
    assert.equal(readHomeManage(), false)
    assert.equal(readPendingHomeManageSheetAppId(), null)
    stop()
  })
})
