import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import {
  createPhoneHostRegistry,
  listPhoneHostEntries,
  readModuleJson,
} from '../lib/phoneHostRegistry.mjs'

describe('phoneHostRegistry', () => {
  it('loads phone_host from a fixture module and serves rpc', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-host-'))
    fs.writeFileSync(
      path.join(root, 'module.json'),
      JSON.stringify({
        id: 'fixture_remote',
        phone: {
          hosts: [{ slot: 'fixture.slot', entry: 'host.mjs' }],
          actions: {
            'fixture.action': { surface: 'remote', slot: 'fixture.slot' },
          },
        },
      }),
      'utf8',
    )
    fs.writeFileSync(
      path.join(root, 'host.mjs'),
      `
export function ready() { return true }
export function descriptor() {
  return { commands: [{ method: 'ping', label: 'Ping' }], pollMethod: 'state' }
}
export async function rpc(method, body) {
  if (method === 'state') return { ok: true, echo: body }
  if (method === 'ping') return { pong: true }
  throw Object.assign(new Error('bad'), { status: 400 })
}
`,
      'utf8',
    )

    const reg = await createPhoneHostRegistry({ roots: [root] })
    assert.equal(reg.has('fixture.slot'), true)
    assert.equal(reg.phoneActions.get('fixture.action')?.surface, 'remote')
    const desc = await reg.rpc('fixture.slot', 'descriptor', {})
    assert.equal(desc.commands[0].method, 'ping')
    const ping = await reg.rpc('fixture.slot', 'ping', {})
    assert.equal(ping.pong, true)
    const adverts = await reg.listAdverts()
    assert.equal(adverts.some((a) => a.slot === 'fixture.slot' && a.ready), true)
  })

  it('listPhoneHostEntries reads hosts array', () => {
    const man = readModuleJson
    void man
    const entries = listPhoneHostEntries('/tmp/x', {
      phone: {
        hosts: [{ slot: 'a.b', entry: 'phone_host.mjs' }],
      },
    })
    assert.deepEqual(entries, [
      { slot: 'a.b', entry: 'phone_host.mjs', moduleRoot: '/tmp/x' },
    ])
  })
})
