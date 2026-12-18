import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { closestToolName, unknownToolMessage } from './unknownTool.ts'

const OFFERED = [
  'list_files',
  'read_file',
  'grep_file',
  'write_file',
  'edit_file',
  'run_tests',
  'check_preview',
  'finish',
]

describe('unknownTool', () => {
  it('points a bare short name at the offered tool that contains it', () => {
    assert.equal(closestToolName('grep', OFFERED), 'grep_file')
    assert.equal(
      unknownToolMessage('grep', OFFERED, 'zh-CN'),
      '未知工具：grep。最接近的工具是 grep_file，请改用它。',
    )
  })

  it('follows the agent locale', () => {
    assert.equal(
      unknownToolMessage('grep', OFFERED, 'en'),
      'Unknown tool: grep. The closest tool is grep_file; use it instead.',
    )
    assert.equal(unknownToolMessage('curl', OFFERED, 'en'), 'Unknown tool: curl')
  })

  it('catches small typos', () => {
    assert.equal(closestToolName('read_flie', OFFERED), 'read_file')
    assert.equal(closestToolName('run_test', OFFERED), 'run_tests')
  })

  it('gives no suggestion for an unrelated name', () => {
    assert.equal(closestToolName('curl', OFFERED), null)
    assert.equal(unknownToolMessage('curl', OFFERED, 'zh-CN'), '未知工具：curl')
  })

  it('only suggests names from the offered list', () => {
    assert.equal(closestToolName('grep', ['read_file', 'finish']), null)
  })
})
