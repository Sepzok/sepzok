import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  encodeJoinText,
  startNearbyPickHost,
  startNearbySendHost,
} from '../../../scripts/lib/nearby-pick-host.mjs'
import { BrowserNearbyReceive } from '../web/packageTransfer/browserReceive.ts'
import type { PackageTransferNativeEvent } from '../../../src/lib/transferTypes.ts'

function waitEvent(
  events: PackageTransferNativeEvent[],
  name: PackageTransferNativeEvent['event'],
  timeoutMs = 4000,
): Promise<PackageTransferNativeEvent> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const tick = () => {
      const found = events.find((row) => row.event === name)
      if (found) {
        resolve(found)
        return
      }
      if (Date.now() - started > timeoutMs) {
        reject(new Error(`timeout waiting ${name}`))
        return
      }
      setTimeout(tick, 20)
    }
    tick()
  })
}

describe('browser nearby receive', () => {
  const hosts: Array<{ cancel: () => void }> = []
  afterEach(() => {
    for (const host of hosts) host.cancel()
    hosts.length = 0
  })

  it('receives a direct pocket-app package and keeps packageText', async () => {
    const host = await startNearbySendHost({
      fileName: 'Demo.sepzok.json',
      packageText: '{"format":"sepzok-app","name":"Demo"}',
    })
    hosts.push(host)
    const events: PackageTransferNativeEvent[] = []
    const client = new BrowserNearbyReceive((ev) => events.push(ev))
    const join = encodeJoinText({ ...host.joinPayload, host: '127.0.0.1' })
    const joined = await client.joinReceive(join)
    assert.equal(joined.kind, 'pocket-app')
    assert.equal(joined.apps.length, 0)
    const complete = await waitEvent(events, 'transferComplete')
    assert.equal(complete.event, 'transferComplete')
    if (complete.event === 'transferComplete') {
      assert.equal(complete.payload.kind, 'pocket-app')
      assert.match(String(complete.payload.packageText), /Demo/)
      assert.equal(complete.payload.role, 'receiver')
    }
  })

  it('does not treat a pick session as a direct send', async () => {
    const host = await startNearbyPickHost({
      apps: [
        { id: 'hello-official', name: '官方示例：你好' },
        { id: 'today-workbench', name: '今日工作台' },
      ],
    })
    hosts.push(host)
    const events: PackageTransferNativeEvent[] = []
    const client = new BrowserNearbyReceive((ev) => events.push(ev))
    const join = encodeJoinText({ ...host.joinPayload, host: '127.0.0.1' })
    const joined = await client.joinReceive(join)
    assert.equal(joined.kind, 'pick')
    assert.deepEqual(
      joined.apps?.map((row) => row.id),
      ['hello-official', 'today-workbench'],
    )
    assert.equal(
      events.some((row) => row.event === 'transferComplete'),
      false,
    )
    client.pickApp('today-workbench')
    const picked = await host.whenPicked()
    assert.equal(picked, 'today-workbench')
    host.fulfill(
      '{"format":"sepzok-app","name":"今日工作台"}',
      'today-workbench.sepzok.json',
    )
    const complete = await waitEvent(events, 'transferComplete')
    assert.equal(complete.event, 'transferComplete')
    if (complete.event === 'transferComplete') {
      assert.equal(complete.payload.kind, 'pocket-app')
      assert.match(String(complete.payload.packageText), /今日工作台/)
    }
  })
})
