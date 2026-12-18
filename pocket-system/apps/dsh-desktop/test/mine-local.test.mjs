import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  ensureMineEnvFile,
  mineEnvPath,
  pickLanIPv4,
  resolveMineRoot,
} from '../src/shared/mineLocal.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('lab service uses only configured roots and keeps local paths out of errors', () => {
  const prev = process.env.SEPZOK_MINE_ROOT
  const missing = path.join(root, 'missing-service-fixture')
  try {
    delete process.env.SEPZOK_MINE_ROOT
    assert.throws(() => resolveMineRoot(null), /SEPZOK_MINE_ROOT/)
    process.env.SEPZOK_MINE_ROOT = root
    assert.equal(resolveMineRoot(null), root)
    assert.throws(() => resolveMineRoot(missing), e =>
      e.message.includes('package.json') && !e.message.includes(missing))
    process.env.SEPZOK_MINE_ROOT = missing
    assert.equal(resolveMineRoot(root), root)
  } finally {
    if (prev == null) delete process.env.SEPZOK_MINE_ROOT
    else process.env.SEPZOK_MINE_ROOT = prev
  }
})

test('ensureMineEnvFile still writes historical env shape (lab-only helper)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'service-lab-'))
  try {
    const first = ensureMineEnvFile(dir, { lanIp: '192.168.1.50', port: 8787 })
    assert.equal(first.created, true)
    assert.equal(first.publicBase, 'http://192.168.1.50:8787')
    assert.ok(fs.existsSync(mineEnvPath(dir)))
    const text = fs.readFileSync(mineEnvPath(dir), 'utf8')
    assert.match(text, /CLOUD_SERVICE=mine/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('pickLanIPv4 skips loopback-only and returns string when available', () => {
  const ip = pickLanIPv4()
  assert.equal(typeof ip, 'string')
  if (ip) {
    assert.doesNotMatch(ip, /^127\./)
    assert.doesNotMatch(ip, /^169\.254\./)
  }
})

test('product start path does not prepare or spawn mine', () => {
  const start = fs.readFileSync(path.join(root, 'scripts/start.mjs'), 'utf8')
  assert.doesNotMatch(start, /prepareMineLocal/)
  assert.doesNotMatch(start, /startMineLocal/)
  assert.doesNotMatch(start, /CLOUD_SERVICE=mine/)
})

test('vite plugin retires mine control routes (no spawn)', () => {
  const plugin = fs.readFileSync(
    path.join(root, '../../scripts/vite-dsh-desktop-plugin.mjs'),
    'utf8',
  )
  assert.match(plugin, /mine_local_retired/)
  assert.match(plugin, /mine\/start/)
  assert.doesNotMatch(plugin, /schedulePrepareMineLocal\(/)
  assert.doesNotMatch(plugin, /startMineLocal\(/)
  assert.doesNotMatch(plugin, /prepareMineLocal\(/)
})

test('startMineLocal and prepareMineLocal throw retired', async () => {
  const { startMineLocal, prepareMineLocal } = await import(
    '../src/shared/mineLocal.mjs'
  )
  await assert.rejects(() => prepareMineLocal('/tmp'), /mine_local_retired/)
  await assert.rejects(() => startMineLocal('/tmp'), /mine_local_retired/)
})
