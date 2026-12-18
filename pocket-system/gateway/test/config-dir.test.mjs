import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { resolveGatewayDir } from '../lib/config.mjs'

const dirs = []

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-gateway-'))
  dirs.push(dir)
  return dir
}

describe('resolveGatewayDir', () => {
  it('picks one home tree without mkdir', () => {
    const home = tmp()
    const next = join(home, '.sepzap', 'gateway')
    const old = join(home, '.pocket', 'gateway')
    assert.equal(resolveGatewayDir(home), next)
    mkdirSync(old, { recursive: true })
    assert.equal(resolveGatewayDir(home), old)
    mkdirSync(next, { recursive: true })
    assert.equal(resolveGatewayDir(home), next)
  })
})
