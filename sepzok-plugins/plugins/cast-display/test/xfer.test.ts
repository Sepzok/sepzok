import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  appToXferManifest,
  base64ToBytes,
  bytesToBase64,
  decodeXferBytes,
  filesToPocketPackage,
  listAppXferFiles,
  packageChunkProgress,
  sanitizeXferPath,
  splitXferChunks,
  xferByteProgress,
} from '../web/displayCast/xfer.ts'
import { asXferOffer, asXferProgress } from '../web/displayCast/sendXfer.ts'
import { resolveRepairInstallTarget } from '../../../src/lib/diagnostics/applyRepairDelivery.ts'
import type { PocketApp } from '../../../src/types'

function app(partial: Partial<PocketApp> & { files: Record<string, string> }): PocketApp {
  return {
    id: 'app_1',
    name: '展板',
    description: '',
    files: partial.files,
    entry: partial.entry || 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('display xfer helpers', () => {
  it('rejects path escape and builds a pocket package from folder files', () => {
    assert.equal(sanitizeXferPath('../secret'), null)
    assert.equal(sanitizeXferPath('lib/main.js'), 'lib/main.js')
    const rows = listAppXferFiles(
      app({ files: { 'index.html': '<p>旧</p>', 'lib/main.js': 'ok' } }),
    )
    assert.equal(rows.length, 2)
    const pkg = filesToPocketPackage({
      name: '展板',
      appId: 'app_1',
      files: { 'index.html': '<p>新</p>', 'lib/main.js': 'ok' },
    })
    assert.equal(pkg.format, 'sepzok-app')
    assert.equal(pkg.app.id, 'app_1')
    assert.equal(pkg.app.files['index.html'], '<p>新</p>')
    const manifest = appToXferManifest(
      app({ files: { 'index.html': '<p>新</p>' } }),
    )
    assert.equal(manifest.appId, 'app_1')
    assert.equal(manifest.files[0].path, 'index.html')
    assert.ok(splitXferChunks('abcdefghij', 4).length >= 3)
  })

  it('roundtrips binary file bytes through base64', () => {
    const bytes = Uint8Array.from([0, 1, 255, 10, 13])
    const encoded = bytesToBase64(bytes)
    assert.deepEqual(Array.from(base64ToBytes(encoded)), Array.from(bytes))
    assert.deepEqual(Array.from(decodeXferBytes(encoded, 'base64')), Array.from(bytes))
  })

  it('reads a ready to-phone offer with encoding', () => {
    const offer = asXferOffer({
      status: 'ready',
      uploadId: 'u1',
      kind: 'file',
      direction: 'to-phone',
      name: 'shot.jpg',
      files: [{ path: 'shot.jpg', bytes: 4, encoding: 'base64' }],
      ticket: 't1',
    })
    assert.equal(offer?.direction, 'to-phone')
    assert.equal(offer?.files[0]?.encoding, 'base64')
    assert.equal(asXferOffer({ status: 'uploading' }), null)
    const watch = asXferProgress({
      status: 'uploading',
      direction: 'to-phone',
      receivedBytes: 4,
      totalBytes: 8,
    })
    assert.equal(watch?.direction, 'to-phone')
    assert.equal(watch?.ratio, 0.5)
    assert.equal(asXferProgress({ status: 'pending' }), null)
  })

  it('estimates byte progress from filled chunks', () => {
    const mid = xferByteProgress(
      { 'shot.bin': { chunks: ['AAAA', null], total: 2, bytes: 10 } },
      'uploading',
    )
    assert.equal(mid.receivedBytes, 5)
    assert.equal(mid.totalBytes, 10)
    assert.equal(mid.ratio, 0.5)
    const ready = xferByteProgress(
      { 'shot.bin': { chunks: ['AAAA', 'BBBB'], total: 2, bytes: 10 } },
      'ready',
    )
    assert.equal(ready.receivedBytes, 10)
    const pack = packageChunkProgress({ chunks: ['a', null], total: 2 })
    assert.equal(pack?.receivedChunks, 1)
    assert.equal(pack?.totalChunks, 2)
  })

  it('keeps the sent app id so return overwrites that app', () => {
    const pkg = filesToPocketPackage({
      name: '展板',
      appId: 'app_1',
      files: { 'index.html': '<p>改过</p>' },
    })
    assert.equal(
      resolveRepairInstallTarget({
        repairAppId: 'app_1',
        packageAppId: pkg.app.id,
      }),
      'app_1',
    )
    assert.equal(pkg.app.files['index.html'], '<p>改过</p>')
  })
})
