import assert from 'node:assert/strict'
import test from 'node:test'
import { kernelBootEnv } from './check-kernel-boot.mjs'

test('kernel boot keeps a minimal Vite environment', () => {
  const env = kernelBootEnv({
    PATH: '/usr/bin',
    KEEP: '1',
    VITE_KERNEL_BOOT: '0',
    VITE_CHANNEL_PROBE: 'secret',
  })
  assert.equal(env.PATH, '/usr/bin')
  assert.equal(env.KEEP, '1')
  assert.equal(env.VITE_KERNEL_BOOT, '1')
  assert.equal(env.VITE_CHANNEL_PROBE, undefined)
  assert.equal(Object.keys(env).some((key) => key.startsWith('VITE_') && key !== 'VITE_KERNEL_BOOT'), false)
})
