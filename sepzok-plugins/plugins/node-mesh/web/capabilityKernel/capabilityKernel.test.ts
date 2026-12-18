import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { routeCapability } from './route.ts'
import { invokeCapability } from './invoke.ts'
import type { CapabilityRow } from './contract.ts'
import { registerLocalHostSlotProbe, setHostCapabilityMeshTestHooks } from './meshState.ts'
import {
  readCapabilityJournal,
  resetCapabilityJournal,
  spillOversizedBlobs,
} from './delivery.ts'
import {
  peerProbeCount,
  resetMineDeviceSnapshot,
  seedMineDeviceSnapshot,
} from './snapshot.ts'

describe('capability kernel contract v2', () => {
  afterEach(() => {
    resetMineDeviceSnapshot()
    setHostCapabilityMeshTestHooks(null)
    resetCapabilityJournal()
  })

  it('routes a fixture row without editing the router', () => {
    const row: CapabilityRow = {
      id: 'test.echo',
      shareClass: 'compute',
      consent: 'none',
      sessionFreeMethods: [],
      delivery: 'initiator',
      transport: 'rpc',
      route: 'localFirst',
      blobFields: [],
    }
    registerLocalHostSlotProbe(row.id, () => true)
    const resolved = routeCapability(row)
    assert.equal(resolved.kind, 'local')
    const src = readFileSync(
      fileURLToPath(new URL('./route.ts', import.meta.url)),
      'utf8',
    )
    assert.equal(src.includes('test.echo'), false)
    assert.equal(peerProbeCount(), 0)
  })

  it('does not call the local executor after the callee denies', async () => {
    const row: CapabilityRow = {
      id: 'test.echo',
      shareClass: 'compute',
      consent: 'none',
      sessionFreeMethods: [],
      delivery: 'initiator',
      transport: 'rpc',
      route: 'localFirst',
      blobFields: [],
    }
    seedMineDeviceSnapshot([
      {
        origin: 'http://peer.example',
        name: 'Peer',
        online: true,
        slots: [],
        actions: [],
      },
    ])
    setHostCapabilityMeshTestHooks({
      hostRpc: () => ({
        ok: false,
        status: 403,
        body: { code: 'share_disabled' },
      }),
    })
    let localCalls = 0
    const result = await invokeCapability({
      rows: [row],
      id: row.id,
      method: 'echo',
      target: 'http://peer.example',
      localExec: async () => {
        localCalls += 1
        return { ok: true, status: 200, body: {} }
      },
    })
    assert.equal(result.state, 'denied')
    assert.equal(result.code, 'share_disabled')
    assert.equal(result.receipt?.homeEnv, 'local')
    assert.equal(localCalls, 0)
    assert.equal(readCapabilityJournal().length, 1)
    assert.equal(readCapabilityJournal()[0]?.state, 'denied')
  })

  it('replaces an oversized blob field with a handle before the receipt', async () => {
    const row: CapabilityRow = {
      id: 'test.echo',
      shareClass: 'sensor',
      consent: 'none',
      sessionFreeMethods: [],
      delivery: 'initiator',
      transport: 'rpc',
      route: 'explicit',
      blobFields: [{ field: 'imageBase64', contentType: 'image/jpeg' }],
    }
    const raw = 'AAAA'.repeat(13_000)
    const urlApi = URL as unknown as { createObjectURL?: (blob: Blob) => string }
    const previous = urlApi.createObjectURL
    urlApi.createObjectURL = () => 'blob:camera-handle'
    try {
      const spilled = await spillOversizedBlobs(row, { imageBase64: raw, mime: 'image/jpeg' })
      assert.equal(spilled.imageBase64, undefined)
      assert.equal(spilled.deliveryHandle, 'blob:camera-handle')
      assert.equal(JSON.stringify(spilled).includes(raw), false)
    } finally {
      if (previous) urlApi.createObjectURL = previous
      else delete urlApi.createObjectURL
    }
    seedMineDeviceSnapshot([
      {
        origin: 'http://peer.example',
        name: 'Peer',
        online: true,
        slots: [],
        actions: [],
      },
    ])
    setHostCapabilityMeshTestHooks({
      hostRpc: () => ({
        ok: true,
        status: 200,
        body: {
          deliveryHandle: 'https://appassets.androidplatform.net/delivery/abc',
          deliveryContentType: 'image/jpeg',
        },
      }),
    })
    const result = await invokeCapability({
      rows: [row],
      id: row.id,
      method: 'frame',
      target: 'http://peer.example',
    })
    assert.equal(result.receipt?.shape, 'file')
    assert.equal(
      result.receipt?.handle,
      'https://appassets.androidplatform.net/delivery/abc',
    )
    assert.equal(JSON.stringify(result.body).includes('imageBase64'), false)
  })

  it('registers top-level probes from meshBridge while the barrel is still loading', () => {
    const srcRoot = fileURLToPath(new URL('../../../../src', import.meta.url))
    /** @type {string[]} */
    const files = []
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === 'vendor') continue
        const path = join(dir, entry.name)
        if (entry.isDirectory()) walk(path)
        else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
          files.push(path)
        }
      }
    }
    walk(srcRoot)
    // Speech probes live in the installed plugins, alongside the kernel probes.
    walk(join(srcRoot, '../plugins/speech-capture/web'))
    walk(join(srcRoot, '../plugins/ondevice-engine-sherpa/web'))
    const callers = files.filter((path) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .some((line) => line.startsWith('registerLocalHostSlotProbe(')),
    )
    assert.ok(callers.length >= 6)
    for (const path of callers) {
      const src = readFileSync(path, 'utf8')
      assert.match(
        src,
        /import \{ registerLocalHostSlotProbe \} from ['"][^'"]*meshBridge\.ts['"]/,
        path,
      )
      assert.doesNotMatch(
        src,
        /import \{ registerLocalHostSlotProbe \} from ['"][^'"]*hostCapabilityMesh\.ts['"]/,
        path,
      )
    }
  })
})
