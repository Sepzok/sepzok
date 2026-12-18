import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const ROOT = join(import.meta.dirname, '../..')
const BRIDGE_FILES = ['src/lib/gamepadBridge.ts', 'src/lib/runtime/gamepadBridge.ts']
const SCAN_FILES = [
  ...BRIDGE_FILES,
  'src/lib/capability/kernel-host-units/device-gamepad.ts',
  'src/lib/capability/kernel-host-units/device-gamepad.point.json',
]

const BANNED = /gamepad-bridge|\bnx\b|\bswitch\b|\bnintendo\b|\bjoycon\b/i

test('kernel gamepad sources stay generic (no plugin id or vendor words)', () => {
  for (const rel of BRIDGE_FILES) {
    const text = readFileSync(join(ROOT, rel), 'utf8')
    assert.match(text, /sepzok\.gamepad|sepzok-gamepad/)
  }
  for (const rel of SCAN_FILES) {
    const text = readFileSync(join(ROOT, rel), 'utf8')
    const hit = text.match(BANNED)
    assert.equal(hit, null, `${rel} must not contain ${hit?.[0]}`)
  }
})