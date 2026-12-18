import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveDevTestTransport } from './devTestAuth.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('resolveDevTestTransport', () => {
  it('prefers android and macos rpc over vite', () => {
    assert.equal(
      resolveDevTestTransport({
        androidShell: true,
        hasEmuRpc: true,
        dev: true,
        hostname: '127.0.0.1',
      }),
      'android',
    )
    assert.equal(
      resolveDevTestTransport({
        macShell: true,
        hasEmuRpc: true,
        dev: false,
        hostname: 'appassets.sepzok.desktop',
      }),
      'macos',
    )
    assert.equal(
      resolveDevTestTransport({
        iosShell: true,
        hasEmuRpc: true,
        dev: false,
        hostname: 'appassets.sepzok.runtime',
      }),
      'ios',
    )
  })

  it('uses vite only on DEV loopback without native rpc', () => {
    assert.equal(
      resolveDevTestTransport({
        androidShell: false,
        macShell: false,
        hasEmuRpc: false,
        dev: true,
        hostname: '127.0.0.1',
      }),
      'vite',
    )
    assert.equal(
      resolveDevTestTransport({
        androidShell: false,
        macShell: false,
        hasEmuRpc: false,
        dev: true,
        hostname: '192.168.1.8',
      }),
      'none',
    )
    assert.equal(
      resolveDevTestTransport({
        androidShell: false,
        macShell: false,
        hasEmuRpc: false,
        dev: false,
        hostname: '127.0.0.1',
      }),
      'none',
    )
  })

  it('App and nativeRpc wire Mac emuDevSessionRpc', () => {
    const app = readAppSource()
    assert.match(app, /installDevTestAuthBridge/)
    const rpc = readFileSync(join(here, 'durableStore/nativeRpc.ts'), 'utf8')
    assert.match(rpc, /isMacShell\(\)/)
    assert.match(rpc, /SepzokMac/)
    assert.match(rpc, /isIosShell\(\)/)
    assert.match(rpc, /SepzokIos/)
    assert.match(rpc, /emuDevSessionRpc/)
    const devSession = readFileSync(join(here, 'devSession.ts'), 'utf8')
    assert.match(devSession, /isIosShell\(\)/)
    assert.match(devSession, /SepzokIos\?\.emuDevSessionRpc/)
  })
})
