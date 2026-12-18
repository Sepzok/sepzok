import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ZIP_DEFLATED, ZIP_STORED, readZipEntries, writeZipEntries } from './apk-zip.mjs'

describe('apk zip', () => {
  it('round-trips stored and deflated entries', () => {
    const zip = writeZipEntries([
      { name: 'plain.txt', method: ZIP_STORED, data: Buffer.from('hello stored') },
      { name: 'pack.txt', method: ZIP_DEFLATED, data: Buffer.from('hello deflated') },
    ])
    const entries = readZipEntries(zip)
    assert.equal(entries.length, 2)
    assert.equal(entries[0].name, 'plain.txt')
    assert.equal(entries[0].method, ZIP_STORED)
    assert.equal(entries[0].data.toString(), 'hello stored')
    assert.equal(entries[1].name, 'pack.txt')
    assert.equal(entries[1].method, ZIP_DEFLATED)
    assert.equal(entries[1].data.toString(), 'hello deflated')
  })
})
