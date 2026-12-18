import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { displayAppName, isPlaceholderAppName } from './appDisplayName.ts'

describe('app display name', () => {
  it('treats leftover create labels as placeholders', () => {
    assert.equal(isPlaceholderAppName('新应用'), true)
    assert.equal(isPlaceholderAppName('新建应用'), true)
    assert.equal(isPlaceholderAppName('New app'), true)
    assert.equal(isPlaceholderAppName('Untitled app'), true)
    assert.equal(isPlaceholderAppName('未命名应用'), true)
    assert.equal(isPlaceholderAppName('记账本'), false)
  })

  it('shows the unnamed noun instead of a verb-like leftover', () => {
    assert.equal(displayAppName('新应用', '未命名应用'), '未命名应用')
    assert.equal(displayAppName('新建应用', '未命名应用'), '未命名应用')
    assert.equal(displayAppName('  ', '未命名应用'), '未命名应用')
    assert.equal(displayAppName('记账本', '未命名应用'), '记账本')
  })
})
