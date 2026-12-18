import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const script = path.join(root, 'scripts', 'host-service.mjs')

describe('host-service.mjs', () => {
  it('status exits 0 or 1 with JSON body', () => {
    const r = spawnSync(process.execPath, [script, 'status'], {
      encoding: 'utf8',
      cwd: root,
    })
    assert.ok(r.status === 0 || r.status === 1, `status code ${r.status}`)
    const line = String(r.stdout || '')
      .trim()
      .split('\n')
      .filter(Boolean)
      .pop()
    const body = JSON.parse(line)
    assert.equal(typeof body.ok, 'boolean')
    assert.match(String(body.healthUrl), /__sepzok_dsh\/ok/)
    assert.ok(Array.isArray(body.listenPids))
  })

  it('rejects unknown action', () => {
    const r = spawnSync(process.execPath, [script, 'nope'], {
      encoding: 'utf8',
      cwd: root,
    })
    assert.equal(r.status, 2)
  })
})
