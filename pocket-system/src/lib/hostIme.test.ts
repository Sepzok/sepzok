import { readRunnerFrameSource } from '../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  HOST_LAYOUT_MESSAGE_SOURCE,
  buildHostLayoutImeMessage,
  residualKeyboardInset,
  residualSafeBottom,
  residualSafeTop,
} from './hostIme.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('hostIme', () => {
  it('buildHostLayoutImeMessage uses sepzok-host-layout source', () => {
    const msg = buildHostLayoutImeMessage(120, { vvh: 640, offsetTop: 0 })
    assert.equal(msg.source, HOST_LAYOUT_MESSAGE_SOURCE)
    assert.equal(msg.type, 'ime')
    assert.equal(msg.keyboardInset, 120)
    assert.equal(msg.vvh, 640)
    assert.equal(msg.offsetTop, 0)
    assert.equal(msg.safeTop, undefined)
    assert.equal(msg.safeBottom, undefined)
  })

  it('includes hostImeOpen when provided', () => {
    const open = buildHostLayoutImeMessage(120, {
      vvh: 640,
      offsetTop: 0,
      hostImeOpen: true,
    })
    assert.equal(open.hostImeOpen, true)
    const closed = buildHostLayoutImeMessage(0, {
      vvh: 640,
      offsetTop: 0,
      hostImeOpen: false,
    })
    assert.equal(closed.hostImeOpen, false)
    const omitted = buildHostLayoutImeMessage(0, { vvh: 640, offsetTop: 0 })
    assert.equal(omitted.hostImeOpen, undefined)
  })

  it('includes safeTop/safeBottom when provided', () => {
    const msg = buildHostLayoutImeMessage(0, {
      vvh: 640,
      offsetTop: 0,
      safeTop: 47,
      safeBottom: 21,
    })
    assert.equal(msg.safeTop, 47)
    assert.equal(msg.safeBottom, 21)
  })

  it('residualKeyboardInset is 0 when frame already sits above IME', () => {
    // host visible 800, frame bottom 500, IME 300 → gap 300 → residual 0
    assert.equal(residualKeyboardInset(300, 500, 800), 0)
  })

  it('residualKeyboardInset reports uncovered overlap', () => {
    assert.equal(residualKeyboardInset(280, 800, 800), 280)
    assert.equal(residualKeyboardInset(280, 700, 800), 180)
    assert.equal(residualKeyboardInset(0, 800, 800), 0)
  })

  it('residual safe top is what the iframe has not already cleared', () => {
    assert.equal(residualSafeTop(32, 32, 0), 0)
    assert.equal(residualSafeTop(32, 0, 0), 32)
    assert.equal(residualSafeTop(32, 40, 0), 0)
    assert.equal(residualSafeBottom(21, 800, 800), 21)
    assert.equal(residualSafeBottom(21, 779, 800), 0)
  })

  it('sandbox listens for the same source the host posts', () => {
    assert.equal(HOST_LAYOUT_MESSAGE_SOURCE, 'sepzok-host-layout')
    const runtime = readFileSync(join(here, 'runtime/sandboxBridges.ts'), 'utf8')
    assert.match(runtime, /data\.source !== 'sepzok-host-layout'/)
    const runner = readRunnerFrameSource()
    assert.match(runner, /residualSafeInsetsForFrame/)
  })

  it('forwards residual --ime-bottom only, not raw native IME tokens', () => {
    const src = readFileSync(join(here, 'hostIme.ts'), 'utf8')
    assert.match(src, /getPropertyValue\('--ime-bottom'\)/)
    assert.doesNotMatch(src, /getPropertyValue\('--android-ime-bottom'\)/)
    assert.doesNotMatch(src, /getPropertyValue\('--ios-keyboard-bottom'\)/)
    assert.doesNotMatch(src, /getPropertyValue\('--keyboard-inset'\)/)
  })
})
