import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createInspectController } from '../web/controller.ts'
import type { StudioPluginHost } from '../../../src/lib/studio/studioPluginHost.ts'

type SendCall = { text?: string; images?: { dataUrl: string; name?: string }[]; skipCustomWrap?: boolean; asModify?: boolean }

function pickedInfo() {
  return {
    tag: 'button',
    id: 'go',
    classes: 'btn',
    text: 'Buy',
    selector: 'button#go',
    attrs: {},
    openTag: '<button id="go">Buy</button>',
    ancestors: [],
    rect: { x: 1, y: 2, w: 3, h: 4 },
    viewport: { w: 400, h: 600 },
    style: { color: 'rgb(0,0,0)', backgroundColor: 'rgb(255,255,255)', fontSize: '16px', fontWeight: '400', display: 'block', position: 'static' },
  }
}

function setup(opts: { postOk?: boolean; sendThrows?: boolean; timeoutMs?: number } = {}) {
  const posted: Array<{ type: string }> = []
  const sent: SendCall[] = []
  let handler: ((msg: { type: string } & Record<string, unknown>) => void) | null = null
  const host = {
    getApp: () => ({ files: { 'index.html': '<button id="go">Buy</button>' } }),
    send: async (override: SendCall) => {
      if (opts.sendThrows) throw new Error('nope')
      sent.push(override)
    },
  } as unknown as StudioPluginHost
  const controller = createInspectController(host, {
    post: (_id: string, message: { type: string }) => {
      posted.push(message)
      return opts.postOk !== false
    },
    onMessage: (_id: string, fn: (msg: { type: string } & Record<string, unknown>) => void) => {
      handler = fn
      return () => {}
    },
    capture: async () => 'data:image/jpeg;base64,AAA',
    timeoutMs: opts.timeoutMs ?? 50,
    pickImage: async (dataUrl: string, name: string) => ({ dataUrl, name }),
  })
  const emit = (msg: { type: string } & Record<string, unknown>) => handler?.(msg)
  const settle = () => new Promise((r) => setTimeout(r, 5))
  return { controller, posted, sent, emit, settle }
}

describe('inspect controller', () => {
  it('enters picking on entered and composes on picked', async () => {
    const { controller, emit, settle } = setup()
    controller.toggle()
    assert.equal(controller.getState().status, 'starting')
    emit({ type: 'entered' })
    assert.equal(controller.getState().status, 'picking')
    emit({ type: 'picked', info: pickedInfo() })
    assert.equal(controller.getState().status, 'capturing')
    await settle()
    assert.equal(controller.getState().status, 'compose')
  })

  it('submits the note with a screenshot to the agent', async () => {
    const { controller, emit, settle, sent } = setup()
    controller.toggle()
    emit({ type: 'entered' })
    emit({ type: 'picked', info: pickedInfo() })
    await settle()
    await controller.submit('改成红色')
    assert.equal(sent.length, 1)
    assert.equal(sent[0].skipCustomWrap, true)
    assert.equal(sent[0].asModify, true)
    assert.match(sent[0].text ?? '', /改成红色/)
    assert.equal(sent[0].images?.length, 1)
    assert.equal(controller.getState().status, 'idle')
  })

  it('surfaces notReady when the preview does not answer', async () => {
    const { controller, settle } = setup({ timeoutMs: 20 })
    controller.toggle()
    await new Promise((r) => setTimeout(r, 40))
    const state = controller.getState()
    assert.equal(state.status, 'error')
    assert.equal((state as { error: string }).error, 'notReady')
    void settle
  })

  it('surfaces notReady when no preview is bound', () => {
    const { controller } = setup({ postOk: false })
    controller.toggle()
    const state = controller.getState()
    assert.equal(state.status, 'error')
    assert.equal((state as { error: string }).error, 'notReady')
  })

  it('surfaces badReport on an unreadable payload', () => {
    const { controller, emit } = setup()
    controller.toggle()
    emit({ type: 'entered' })
    emit({ type: 'picked', info: { tag: '' } })
    const state = controller.getState()
    assert.equal(state.status, 'error')
    assert.equal((state as { error: string }).error, 'badReport')
  })

  it('surfaces sendFailed when the send throws', async () => {
    const { controller, emit, settle } = setup({ sendThrows: true })
    controller.toggle()
    emit({ type: 'entered' })
    emit({ type: 'picked', info: pickedInfo() })
    await settle()
    await controller.submit('改成红色')
    const state = controller.getState()
    assert.equal(state.status, 'error')
    assert.equal((state as { error: string }).error, 'sendFailed')
  })

  it('cancel posts clear and returns to idle', () => {
    const { controller, posted } = setup()
    controller.toggle()
    controller.cancel()
    assert.ok(posted.some((m) => m.type === 'clear'))
    assert.equal(controller.getState().status, 'idle')
  })

  it('toggling while picking exits to idle', () => {
    const { controller, emit, posted } = setup()
    controller.toggle()
    emit({ type: 'entered' })
    controller.toggle()
    assert.ok(posted.some((m) => m.type === 'exit'))
    assert.equal(controller.getState().status, 'idle')
  })
})
