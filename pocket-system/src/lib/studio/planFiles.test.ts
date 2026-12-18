import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  dirtyPathsMutateApp,
  shouldEmitCreatePlanOnToolEnd,
} from './planFiles.ts'

describe('shouldEmitCreatePlanOnToolEnd', () => {
  it('emits after update_create_plan and plan-doc writes', () => {
    assert.equal(shouldEmitCreatePlanOnToolEnd('update_create_plan', ''), true)
    assert.equal(shouldEmitCreatePlanOnToolEnd('write_file', 'plans/1.md'), true)
    assert.equal(shouldEmitCreatePlanOnToolEnd('edit_file', 'plan.md'), true)
    assert.equal(shouldEmitCreatePlanOnToolEnd('write_file', 'index.html'), false)
    assert.equal(
      shouldEmitCreatePlanOnToolEnd('write_file', 'index.html', { force: true }),
      true,
    )
    assert.equal(shouldEmitCreatePlanOnToolEnd('read_file', 'plans/1.md'), false)
  })
})

describe('dirtyPathsMutateApp', () => {
  it('ignores plan docs and counts app files', () => {
    assert.equal(dirtyPathsMutateApp(['plans/1.md']), false)
    assert.equal(dirtyPathsMutateApp(['plan.md']), false)
    assert.equal(dirtyPathsMutateApp(['plans/1.md', 'index.html']), true)
    assert.equal(dirtyPathsMutateApp(['index.html']), true)
    assert.equal(dirtyPathsMutateApp([]), false)
    assert.equal(dirtyPathsMutateApp(undefined), false)
  })
})
