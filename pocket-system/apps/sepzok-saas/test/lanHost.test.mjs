import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  dialableLanWireOrigin,
  isLocalSepzokDevOrigin,
  resolveLanAdvertiseForLocalOrigin,
} from '../lib/lanHost.mjs'

describe('lanHost', () => {
  it('detects local.sepzok.dev placeholder', () => {
    assert.equal(
      isLocalSepzokDevOrigin('https://abc.local.sepzok.dev'),
      true,
    )
    assert.equal(isLocalSepzokDevOrigin('https://node.example.test'), false)
    assert.equal(isLocalSepzokDevOrigin('http://192.168.1.1:9'), false)
  })

  it('dialableLanWireOrigin keeps LAN http only', () => {
    assert.equal(
      dialableLanWireOrigin('http://10.0.0.2:1234'),
      'http://10.0.0.2:1234',
    )
    assert.equal(dialableLanWireOrigin('http://127.0.0.1:1234'), '')
    assert.equal(dialableLanWireOrigin('https://abc.local.sepzok.dev'), '')
  })

  it('resolveLanAdvertiseForLocalOrigin fails when no LAN', () => {
    assert.throws(
      () =>
        resolveLanAdvertiseForLocalOrigin(
          'https://n.local.sepzok.dev',
          {},
          () => '',
        ),
      /局域网地址/,
    )
  })

  it('resolveLanAdvertiseForLocalOrigin prefers env and skips non-local', () => {
    assert.equal(
      resolveLanAdvertiseForLocalOrigin(
        'https://n.local.sepzok.dev',
        { SEPZOK_SAAS_ADVERTISE_HOST: '192.168.8.8' },
        () => '',
      ),
      '192.168.8.8',
    )
    assert.equal(
      resolveLanAdvertiseForLocalOrigin('https://alpha.example', {}, () => ''),
      null,
    )
  })
})
