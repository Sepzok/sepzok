import assert from 'node:assert/strict'
import test from 'node:test'
import { deflateSync, crc32 } from 'node:zlib'
import { embeddedPngErrors, scanEmbeddedPng } from './check-embedded-png.mjs'

function chunk(type, data) {
  const head = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(body) >>> 0)
  return Buffer.concat([head, body, tail])
}

function tinyPng() {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(1, 0)
  ihdr.writeUInt32BE(1, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.from([0, 1, 2, 3, 4]))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

test('an intact embedded png passes', () => {
  const url = `data:image/png;base64,${tinyPng().toString('base64')}`
  assert.deepEqual(embeddedPngErrors(`x = "${url}"`, 'a.js'), [])
})

test('a text rewrite inside the base64 body fails', () => {
  const b64 = tinyPng().toString('base64')
  const damaged = `${b64.slice(0, 40)}ZZZZ${b64.slice(44)}`
  const errors = embeddedPngErrors(`"data:image/png;base64,${damaged}"`, 'a.js')
  assert.equal(errors.length, 1)
})

test('every embedded png in the tree is intact', () => {
  assert.deepEqual(scanEmbeddedPng(), [])
})
