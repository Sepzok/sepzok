import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  clickPoint,
  dispatchCdpJson,
  hostClickExpr,
  mapIframeBox,
  takeWsFrames,
} from './session.mjs'

const here = dirname(fileURLToPath(import.meta.url))

describe('android e2e session', () => {
  it('maps iframe-local boxes through CSS scale', () => {
    const iframe = { x: 40, y: 80, w: 195, h: 422, cw: 390, ch: 844 }
    const inner = { x: 20, y: 40, w: 80, h: 40 }
    assert.deepEqual(mapIframeBox(iframe, inner), {
      x: 50,
      y: 100,
      w: 40,
      h: 20,
    })
    const identity = { x: 10, y: 20, w: 100, h: 50, cw: 100, ch: 50 }
    assert.deepEqual(mapIframeBox(identity, { x: 8, y: 4, w: 12, h: 6 }), {
      x: 18,
      y: 24,
      w: 12,
      h: 6,
    })
  })

  it('clicks the box center with CDP mouse and host controls with element.click', () => {
    assert.deepEqual(clickPoint({ x: 10, y: 20, w: 40, h: 10 }), { x: 30, y: 25 })
    const src = readFileSync(join(here, 'session.mjs'), 'utf8')
    assert.match(src, /Input\.dispatchMouseEvent/)
    assert.match(src, /Input\.insertText/)
    assert.match(hostClickExpr('document.querySelector("button")'), /el\.click\(\)/)
    assert.doesNotMatch(hostClickExpr('x'), /dispatchMouseEvent/)
  })

  it('parses unmasked, masked, and fragmented websocket frames', () => {
    const payload = Buffer.from('{"id":1}')
    const unmasked = Buffer.concat([Buffer.from([0x81, payload.length]), payload])
    const a = takeWsFrames(unmasked)
    assert.equal(a.frames.length, 1)
    assert.equal(a.frames[0].payload.toString(), '{"id":1}')
    assert.equal(a.rest.length, 0)

    const mask = Buffer.from([1, 2, 3, 4])
    const maskedPayload = Buffer.alloc(payload.length)
    for (let i = 0; i < payload.length; i += 1) maskedPayload[i] = payload[i] ^ mask[i % 4]
    const masked = Buffer.concat([
      Buffer.from([0x81, 0x80 | payload.length]),
      mask,
      maskedPayload,
    ])
    const b = takeWsFrames(masked)
    assert.equal(b.frames[0].payload.toString(), '{"id":1}')

    const part1 = Buffer.from('{"meth')
    const part2 = Buffer.from('od":"Page.screencastFrame"}')
    const frag = Buffer.concat([
      Buffer.from([0x01, part1.length]),
      part1,
      Buffer.from([0x80, part2.length]),
      part2,
    ])
    const c = takeWsFrames(frag)
    assert.equal(c.frames.length, 2)
    assert.equal(c.frames[0].fin, false)
    assert.equal(c.frames[1].fin, true)
    assert.equal(
      Buffer.concat([c.frames[0].payload, c.frames[1].payload]).toString(),
      '{"method":"Page.screencastFrame"}',
    )
  })

  it('dispatches CDP events that have no id', () => {
    const pending = new Map()
    pending.set(7, () => {
      throw new Error('should not resolve')
    })
    const methods = []
    dispatchCdpJson(
      JSON.stringify({ method: 'Page.screencastFrame', params: { data: 'qq' } }),
      pending,
      (method, params) => methods.push({ method, params }),
    )
    assert.deepEqual(methods, [
      { method: 'Page.screencastFrame', params: { data: 'qq' } },
    ])
    assert.equal(pending.size, 1)
    const got = []
    pending.set(3, (msg) => got.push(msg.result))
    dispatchCdpJson(JSON.stringify({ id: 3, result: { ok: true } }), pending, () => {
      throw new Error('not an event')
    })
    assert.deepEqual(got, [{ ok: true }])
    assert.equal(pending.size, 1)
    assert.equal(pending.has(7), true)
  })
})
