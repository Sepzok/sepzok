/**
 * Runs the probe script against a minimal fake DOM and drives the host
 * protocol: enter -> entered -> picked, cancel, and source checks.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PREVIEW_INSPECT_PROBE_ID, PREVIEW_INSPECT_PROBE_SCRIPT } from '../web/probeScript.ts'

type Handler = (event: unknown) => void

function makeEl(tag: string): Record<string, unknown> {
  const el: Record<string, unknown> = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    innerText: '',
    textContent: '',
    children: [],
    parentElement: null,
    isConnected: true,
    style: {},
    getAttribute: () => null,
    setAttribute: () => {},
    appendChild: (child: unknown) => {
      ;(el.children as unknown[]).push(child)
      return child
    },
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 100, height: 40 }),
    cloneNode: () => ({ outerHTML: `<${tag.toLowerCase()}></${tag.toLowerCase()}>` }),
    closest: () => null,
  }
  return el
}

function makeWorld() {
  const parentPosts: Record<string, unknown>[] = []
  const parent = {
    postMessage: (msg: Record<string, unknown>) => {
      parentPosts.push(msg)
    },
  }
  const handlers = new Map<string, Handler[]>()
  const body = makeEl('body')
  const documentElement = makeEl('html')
  const windowObj: Record<string, unknown> = {
    parent,
    innerWidth: 400,
    innerHeight: 600,
    addEventListener: (type: string, fn: Handler) => {
      const list = handlers.get(type) ?? []
      list.push(fn)
      handlers.set(type, list)
    },
    getComputedStyle: () => ({
      color: 'rgb(0, 0, 0)',
      backgroundColor: 'rgb(255, 255, 255)',
      fontSize: '16px',
      fontWeight: '400',
      display: 'block',
      position: 'static',
    }),
  }
  windowObj.window = windowObj
  const documentObj = {
    body,
    documentElement,
    createElement: (tag: string) => makeEl(tag),
  }
  windowObj.document = documentObj
  const run = new Function('window', 'document', 'requestAnimationFrame', PREVIEW_INSPECT_PROBE_SCRIPT)
  run(windowObj, documentObj, (fn: () => void) => {
    fn()
    // Sync harness: the frame is already painted, so report handle 0 to keep
    // the script's `if (!raf)` scheduling working on the next hover.
    return 0
  })
  const fire = (type: string, event: Record<string, unknown>) => {
    for (const fn of handlers.get(type) ?? []) fn({ type, ...event })
  }
  const hostMessage = (msg: Record<string, unknown>, source: unknown = parent) => {
    fire('message', { source, data: msg })
  }
  return { parent, parentPosts, body, fire, hostMessage, handlers }
}

function buttonEl(): Record<string, unknown> {
  const el = makeEl('button')
  el.id = 'go'
  el.className = 'btn primary'
  el.innerText = 'Buy now'
  el.cloneNode = () => ({ outerHTML: '<button id="go" class="btn primary">Buy now</button>' })
  return el
}

function enter(world: ReturnType<typeof makeWorld>) {
  world.hostMessage({ source: 'sepzok-probe-host', probe: PREVIEW_INSPECT_PROBE_ID, type: 'enter' })
}

function clickEvent(target: Record<string, unknown>): Record<string, unknown> {
  return {
    target,
    preventDefault: () => {},
    stopPropagation: () => {},
    stopImmediatePropagation: () => {},
    cancelable: false,
  }
}

describe('preview-inspect probe script', () => {
  it('announces ready on load', () => {
    const world = makeWorld()
    assert.equal(world.parentPosts.length, 1)
    assert.equal(world.parentPosts[0].source, 'sepzok-probe')
    assert.equal(world.parentPosts[0].probe, 'preview-inspect')
    assert.equal(world.parentPosts[0].type, 'ready')
  })

  it('ignores messages from another source', () => {
    const world = makeWorld()
    world.hostMessage(
      { source: 'sepzok-probe-host', probe: 'preview-inspect', type: 'enter' },
      { postMessage: () => {} },
    )
    assert.equal(world.parentPosts.some((m) => m.type === 'entered'), false)
  })

  it('ignores messages for another probe id', () => {
    const world = makeWorld()
    world.hostMessage({ source: 'sepzok-probe-host', probe: 'other-probe', type: 'enter' })
    assert.equal(world.parentPosts.some((m) => m.type === 'entered'), false)
  })

  it('answers enter with entered', () => {
    const world = makeWorld()
    enter(world)
    assert.equal(world.parentPosts.at(-1)?.type, 'entered')
  })

  it('does not pick when picking is off', () => {
    const world = makeWorld()
    world.fire('click', clickEvent(buttonEl()))
    assert.equal(world.parentPosts.some((m) => m.type === 'picked'), false)
  })

  it('reports the picked element on click', () => {
    const world = makeWorld()
    enter(world)
    world.fire('click', clickEvent(buttonEl()))
    const picked = world.parentPosts.find((m) => m.type === 'picked')
    assert.ok(picked)
    const info = picked.info as Record<string, unknown>
    assert.equal(info.tag, 'button')
    assert.equal(info.id, 'go')
    assert.equal(info.text, 'Buy now')
    assert.match(String(info.selector), /button#go/)
    assert.deepEqual(info.rect, { x: 10, y: 20, w: 100, h: 40 })
  })

  it('shows a highlight box while hovering', () => {
    const world = makeWorld()
    enter(world)
    world.fire('pointermove', { target: buttonEl() })
    const children = world.body.children as Record<string, unknown>[]
    assert.ok(children.length >= 1)
    const box = children[children.length - 1]
    assert.equal((box.style as Record<string, string>).display, 'block')
  })

  it('cancels on Escape and stops picking', () => {
    const world = makeWorld()
    enter(world)
    world.fire('keydown', { key: 'Escape', stopPropagation: () => {} })
    assert.equal(world.parentPosts.at(-1)?.type, 'cancel')
    world.fire('click', clickEvent(buttonEl()))
    assert.equal(world.parentPosts.some((m) => m.type === 'picked'), false)
  })

  it('exit stops picking without a picked report', () => {
    const world = makeWorld()
    enter(world)
    world.hostMessage({ source: 'sepzok-probe-host', probe: 'preview-inspect', type: 'exit' })
    world.fire('click', clickEvent(buttonEl()))
    assert.equal(world.parentPosts.some((m) => m.type === 'picked'), false)
  })

  it('swallows contextmenu while picking', () => {
    const world = makeWorld()
    enter(world)
    let prevented = false
    world.fire('contextmenu', { target: buttonEl(), preventDefault: () => { prevented = true }, cancelable: true, stopPropagation: () => {} })
    assert.equal(prevented, true)
  })

  it('swallows contextmenu not at all when idle', () => {
    const world = makeWorld()
    let prevented = false
    world.fire('contextmenu', { target: buttonEl(), preventDefault: () => { prevented = true }, cancelable: true, stopPropagation: () => {} })
    assert.equal(prevented, false)
  })

  it('re-entering works after a pick', () => {
    const world = makeWorld()
    enter(world)
    world.fire('click', clickEvent(buttonEl()))
    assert.ok(world.parentPosts.some((m) => m.type === 'picked'))
    enter(world)
    assert.equal(world.parentPosts.at(-1)?.type, 'entered')
  })
})
