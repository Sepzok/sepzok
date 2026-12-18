import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isLinkedDiscoverSessionActive,
  lanOnlyDiscoverChannels,
  openSessionDiscoverChannels,
} from '../web/home/linkedDiscoverSession.ts'

describe('linkedDiscoverSession', () => {
  it('open session enables both channels; lan-only fallback drops ble', () => {
    assert.deepEqual(openSessionDiscoverChannels(), { ble: true, lan: true })
    assert.deepEqual(lanOnlyDiscoverChannels(), { ble: false, lan: true })
  })

  it('session stays active when switching connect → discover-self', () => {
    assert.equal(
      isLinkedDiscoverSessionActive({
        connectOpen: true,
        discoverSelfOpen: false,
      }),
      true,
    )
    assert.equal(
      isLinkedDiscoverSessionActive({
        connectOpen: false,
        discoverSelfOpen: true,
      }),
      true,
    )
    assert.equal(
      isLinkedDiscoverSessionActive({
        connectOpen: false,
        discoverSelfOpen: false,
      }),
      false,
    )
  })
})
