import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  activateAttachment,
  clearAttachmentStack,
  deactivateAttachment,
  lightAppAttachment,
  readAttachmentSnapshot,
  setAttachmentBaseTools,
} from './attachmentStack.ts'
import { OFFICIAL_CODING_TOOL_NAMES } from './harnessPacks/official.ts'

describe('attachmentStack', () => {
  afterEach(() => {
    clearAttachmentStack()
    setAttachmentBaseTools(OFFICIAL_CODING_TOOL_NAMES)
  })

  it('empty stack is project mode without preview gates', () => {
    const snap = readAttachmentSnapshot()
    assert.equal(snap.workspaceKind, 'project')
    assert.equal(snap.requirePreview, false)
    assert.equal(snap.requireTests, 'never')
    assert.ok(snap.toolNames.includes('run_command'))
    assert.equal(snap.toolNames.includes('check_preview'), false)
  })

  it('activate light-app attachment adds preview tools and gates', () => {
    activateAttachment(
      lightAppAttachment({
        tools: ['check_preview', 'run_tests', 'update_create_plan'],
        companionStageId: 'plan',
      }),
    )
    const snap = readAttachmentSnapshot()
    assert.equal(snap.workspaceKind, 'light-app')
    assert.equal(snap.requirePreview, true)
    assert.equal(snap.requireTests, 'after_usable')
    assert.ok(snap.toolNames.includes('check_preview'))
    assert.ok(snap.toolNames.includes('run_command'))
    assert.equal(snap.companionStageId, 'plan')
  })

  it('deactivate restores project mode', () => {
    activateAttachment(
      lightAppAttachment({ tools: ['check_preview'] }),
    )
    assert.equal(deactivateAttachment('official.app'), true)
    const snap = readAttachmentSnapshot()
    assert.equal(snap.workspaceKind, 'project')
    assert.equal(snap.requirePreview, false)
    assert.equal(snap.toolNames.includes('check_preview'), false)
  })
})
