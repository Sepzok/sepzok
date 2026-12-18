import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isDshHomeOpenMessage,
  isDshHomeOpenMineCloudMessage,
  isDshHomeSelectMineAppMessage,
  postDshHomeSelectMineApp,
  postDshOpenMineCloud,
} from './dshHomeBridge.ts'

describe('dshHomeBridge', () => {
  it('detects open-mine-cloud messages', () => {
    assert.equal(
      isDshHomeOpenMineCloudMessage({
        source: 'sepzok-dsh-home',
        type: 'open-mine-cloud',
      }),
      true,
    )
    assert.equal(
      isDshHomeOpenMineCloudMessage({
        source: 'sepzok-dsh-home',
        type: 'open',
        appId: 'x',
      }),
      false,
    )
    assert.equal(
      isDshHomeOpenMessage({
        source: 'sepzok-dsh-home',
        type: 'open',
        appId: 'x',
      }),
      true,
    )
  })

  it('detects select-mine-app messages', () => {
    assert.equal(
      isDshHomeSelectMineAppMessage({
        source: 'sepzok-dsh-home',
        type: 'select-mine-app',
        appId: 'demo',
      }),
      true,
    )
    assert.equal(
      isDshHomeSelectMineAppMessage({
        source: 'sepzok-dsh-home',
        type: 'open-mine-cloud',
      }),
      false,
    )
  })

  it('posts open-mine-cloud to parent', () => {
    const posted: unknown[] = []
    const parent = {
      postMessage(data: unknown) {
        posted.push(data)
      },
    } as Window
    postDshOpenMineCloud(parent)
    assert.deepEqual(posted, [
      { source: 'sepzok-dsh-home', type: 'open-mine-cloud' },
    ])
  })

  it('posts select-mine-app to parent', () => {
    const posted: unknown[] = []
    const parent = {
      postMessage(data: unknown) {
        posted.push(data)
      },
    } as Window
    postDshHomeSelectMineApp('app-1', parent)
    assert.deepEqual(posted, [
      {
        source: 'sepzok-dsh-home',
        type: 'select-mine-app',
        appId: 'app-1',
      },
    ])
  })
})
