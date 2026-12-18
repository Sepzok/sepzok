import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRuntimeDocument } from '../runtime.ts'
import { VOXEL_HUD_CSS, VOXEL_HUD_STYLE_ID } from './hud.ts'

describe('voxel overlay HUD', () => {
  it('injects stable HUD classes into the overlay document', () => {
    const { srcdoc } = buildRuntimeDocument(
      { 'index.html': '<!doctype html><html><head></head><body></body></html>' },
      'index.html',
      { voxelBridge: true },
    )
    assert.match(srcdoc, new RegExp(VOXEL_HUD_STYLE_ID))
    assert.match(srcdoc, /\.wz-speech/)
    assert.match(srcdoc, /\.wz-name/)
    assert.match(srcdoc, /\.wz-choices/)
    assert.match(srcdoc, /\.wz-bar/)
    assert.match(srcdoc, /\.wz-toast/)
    assert.match(srcdoc, /--wz-bubble-bg/)
    assert.match(srcdoc, /--wz-bubble-fg/)
    assert.match(srcdoc, /--wz-accent/)
    assert.match(srcdoc, /pointer-events:\s*none/)
    assert.match(srcdoc, /html, body \{[\s\S]*pointer-events:\s*auto/)
    assert.match(srcdoc, /\[data-wz-click\]/)
    assert.match(srcdoc, /\.wz-panel, \.wz-btn, \.overlay/)
    assert.match(srcdoc, /pointer-events:\s*auto/)
    assert.match(srcdoc, /onTap: function \(cb\)/)
    assert.match(srcdoc, /type === 'tap'/)
    assert.match(VOXEL_HUD_CSS, /rgba\(10,\s*16,\s*24,\s*0\.72\)/)
    assert.match(VOXEL_HUD_CSS, /\.wz-choices button/)
    assert.match(VOXEL_HUD_CSS, /appearance:\s*none/)
    assert.doesNotMatch(VOXEL_HUD_CSS, /rgba\(255,\s*255,\s*255,\s*0\.92\)/)
    assert.doesNotMatch(VOXEL_HUD_CSS, /background:\s*#fff/)
  })

  it('does not inject HUD when voxel bridge is off', () => {
    const { srcdoc } = buildRuntimeDocument(
      { 'index.html': '<!doctype html><html><head></head><body></body></html>' },
      'index.html',
      { voxelBridge: false },
    )
    assert.doesNotMatch(srcdoc, new RegExp(VOXEL_HUD_STYLE_ID))
  })
})
