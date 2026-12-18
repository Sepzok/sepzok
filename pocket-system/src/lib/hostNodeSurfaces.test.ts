import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  hostNodeSurfaceElement,
  readHostNodeSurface,
  registerHostNodeSurfaces,
  resetHostNodeSurfacesForTests,
} from './hostNodeSurfaces.ts'

function PickMarker() {
  return null
}

afterEach(() => {
  resetHostNodeSurfacesForTests()
})

describe('host node surfaces', () => {
  it('is absent before a plugin registers', () => {
    assert.equal(readHostNodeSurface('MineDevicePickModal'), null)
    assert.equal(hostNodeSurfaceElement('MineDevicePickModal', {}), null)
  })

  it('shows the registered surface', () => {
    registerHostNodeSurfaces({ MineDevicePickModal: PickMarker })
    assert.equal(readHostNodeSurface('MineDevicePickModal'), PickMarker)
    const element = hostNodeSurfaceElement('MineDevicePickModal', {})
    assert.equal(element?.type, PickMarker)
  })

  it('disappears after the plugin unregisters', () => {
    const unload = registerHostNodeSurfaces({ MineDevicePickModal: PickMarker })
    assert.equal(readHostNodeSurface('MineDevicePickModal'), PickMarker)
    unload()
    assert.equal(readHostNodeSurface('MineDevicePickModal'), null)
    assert.equal(hostNodeSurfaceElement('MineDevicePickModal', {}), null)
  })
})
