import { it } from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync, gunzipSync } from 'fflate'
import { backupJson, compressBackupText, decompressBackupText } from './backupCodec.ts'

it('preserves UTF-8 across chunk boundaries and reads legacy gzip without detaching its source', async () => {
  const text = 'x'.repeat(262143) + '𠮷' + '中'.repeat(900000)
  const raw = new TextEncoder().encode(text)
  let size = 0
  const packed = await compressBackupText([text], n => { size = n })
  assert.equal(size, raw.length)
  assert.deepEqual(gunzipSync(packed), raw)
  const legacy = gzipSync(raw)
  const copy = legacy.slice()
  assert.equal(await decompressBackupText(legacy), text)
  assert.deepEqual(legacy, copy)
})

it('processes multiple compressed blocks and rejects interrupted encoding', async () => {
  const text = Array.from({ length: 40000 }, (_, i) => i.toString(36)).join('随造')
  const packed = await compressBackupText([text], () => {})
  assert.ok(packed.length > 16384)
  assert.equal(await decompressBackupText(packed), text)
  await assert.rejects(compressBackupText([text], n => {
    if (n > 262144) throw Error('limit')
  }), /limit/)
  await assert.rejects(decompressBackupText(new Uint8Array([31,139,0,1])))
})

it('matches JSON.stringify byte for byte when streaming app attachments', async () => {
  const data = {
    name: '随造', omitted: undefined,
    apps: [{ appDb: { blobs: { 'a"b': { mime: 'x', dataBase64: 'A'.repeat(1500000) } },
      collections: { items: [{ title: '😀', amount: 1.5 }] } } }, { title: 'next', appDb: undefined }],
  }
  const expected = JSON.stringify(data)
  const packed = await compressBackupText(backupJson(data), () => {})
  assert.equal(await decompressBackupText(packed), expected)
})

it('rejects truncated or altered gzip trailers even if the JSON body is complete', async () => {
  const packed = gzipSync(new TextEncoder().encode('{"apps":[]}'))
  for (const n of [1, 8]) await assert.rejects(decompressBackupText(packed.subarray(0, -n)))
  for (const n of [4, 8]) {
    const damaged = packed.slice()
    damaged[damaged.length - n] ^= 1
    await assert.rejects(decompressBackupText(damaged))
  }
  const padded = new Uint8Array(packed.length + 6)
  padded.set(packed, 3)
  assert.equal(await decompressBackupText(padded.subarray(3, -3)), '{"apps":[]}')
})
