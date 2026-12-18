import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  addableHomeWidgetApps,
  pinHomeWidget,
  resizeHomeWidgetPin,
  syncHomeWidgetPins,
  unpinHomeWidget,
  visibleHomeWidgetPins,
} from './homeWidgetPins.ts'
import type { PocketApp } from '../types.ts'

function app(
  id: string,
  widget?: PocketApp['homeWidget'],
): Pick<PocketApp, 'id' | 'homeWidget'> {
  return { id, homeWidget: widget }
}

describe('homeWidgetPins', () => {
  afterEach(() => {})

  it('auto-appends a first valid homeWidget and copies declared size', () => {
    const store = syncHomeWidgetPins(
      [app('a', { entry: 'widget.html', size: 'm' })],
      { pins: [], removed: [] },
      100,
    )
    assert.deepEqual(store.pins, [{ appId: 'a', size: 'm', addedAt: 100 }])
  })

  it('does not overwrite a user size when set_meta size changes', () => {
    const store = syncHomeWidgetPins(
      [app('a', { entry: 'widget.html', size: 'l' })],
      { pins: [{ appId: 'a', size: 's', addedAt: 10 }], removed: [] },
      200,
    )
    assert.equal(store.pins[0]?.size, 's')
    assert.equal(store.pins[0]?.addedAt, 10)
  })

  it('does not auto-add a removed app again', () => {
    const store = syncHomeWidgetPins(
      [app('a', { entry: 'widget.html', size: 's' })],
      { pins: [], removed: ['a'] },
      300,
    )
    assert.deepEqual(store.pins, [])
    assert.deepEqual(store.removed, ['a'])
  })

  it('hides undeclared apps and rejects them from add', () => {
    const store = {
      pins: [
        { appId: 'live', size: 's' as const, addedAt: 1 },
        { appId: 'gone', size: 's' as const, addedAt: 2 },
      ],
      removed: [],
    }
    const apps = [
      app('live', { entry: 'widget.html', size: 's' }),
      app('plain'),
      app('extra', { entry: 'widget.html', size: 'm' }),
    ]
    assert.deepEqual(
      visibleHomeWidgetPins(store, apps).map((row) => row.appId),
      ['live'],
    )
    assert.deepEqual(
      addableHomeWidgetApps(apps, store).map((row) => row.id),
      ['extra'],
    )
    assert.ok(!addableHomeWidgetApps(apps, store).some((row) => row.id === 'plain'))
  })

  it('pin / unpin / resize keep addedAt order', () => {
    let store = { pins: [], removed: [] as string[] }
    store = pinHomeWidget(store, { appId: 'a', size: 's', addedAt: 1 })
    store = pinHomeWidget(store, { appId: 'b', size: 'm', addedAt: 2 })
    store = resizeHomeWidgetPin(store, 'a', 'l')
    assert.equal(store.pins[0]?.size, 'l')
    assert.equal(store.pins[0]?.addedAt, 1)
    store = unpinHomeWidget(store, 'a')
    assert.deepEqual(
      store.pins.map((row) => row.appId),
      ['b'],
    )
    assert.deepEqual(store.removed, ['a'])
    store = syncHomeWidgetPins(
      [app('a', { entry: 'widget.html', size: 's' }), app('b', { entry: 'widget.html', size: 'm' })],
      store,
      9,
    )
    assert.ok(!store.pins.some((row) => row.appId === 'a'))
  })
})
