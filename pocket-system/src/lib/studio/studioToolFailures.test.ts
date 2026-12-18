import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../../types.ts'
import {
  collectStudioToolFailures,
  isEmptyAppWriteGateFailure,
  parseToolFailureDetail,
  toolFailureDetail,
} from './studioToolFailures.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> & Partial<ChatMessage>,
): ChatMessage {
  return { createdAt: 1, ...partial }
}

const enFail = `Tool set_icon
Args {"icon":"settings","color":"#2563eb"}
Error
set_icon 需要 id，或 clear=true。请先 list_icons 或 search_icons。`

const zhFail = `工具 update_create_plan
参数 {"plan":"一键检测系统信息"}
错误
计划内容被清掉了。请用用户能看懂的短句，不要写文件名或工具名。`

describe('studioToolFailures', () => {
  it('exposes tool failure detail and ignores hint-only rows', () => {
    const tool = msg({
      id: 't',
      role: 'assistant',
      kind: 'tool',
      content: 'Failed: Set app icon',
      detail: enFail,
    })
    const hint = msg({
      id: 'h',
      role: 'assistant',
      kind: 'hint',
      content: 'soft',
      detail: 'NotAllowedError: stack',
    })
    assert.equal(toolFailureDetail(tool), enFail)
    assert.equal(toolFailureDetail(hint), undefined)
    assert.equal(
      toolFailureDetail({
        kind: 'tool',
        content: 'ok',
        detail: 'Tool set_icon\nArgs {}\nResult\nok',
      }),
      undefined,
    )
  })

  it('parses English and Chinese detail blocks', () => {
    assert.deepEqual(parseToolFailureDetail(enFail), {
      tool: 'set_icon',
      args: '{"icon":"settings","color":"#2563eb"}',
      error: 'set_icon 需要 id，或 clear=true。请先 list_icons 或 search_icons。',
    })
    assert.deepEqual(parseToolFailureDetail(zhFail), {
      tool: 'update_create_plan',
      args: '{"plan":"一键检测系统信息"}',
      error:
        '计划内容被清掉了。请用用户能看懂的短句，不要写文件名或工具名。',
    })
  })

  it('collects recent failures in chronological order', () => {
    const rows = collectStudioToolFailures([
      msg({
        id: 'a',
        role: 'assistant',
        kind: 'tool',
        content: 'Failed: Set app icon',
        detail: enFail,
      }),
      msg({
        id: 'b',
        role: 'assistant',
        kind: 'chat',
        content: 'ignore',
      }),
      msg({
        id: 'c',
        role: 'assistant',
        kind: 'tool',
        content: 'Failed: Update plan',
        detail: zhFail,
      }),
    ])
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.tool, 'set_icon')
    assert.match(rows[0]?.args || '', /"icon":"settings"/)
    assert.equal(rows[1]?.tool, 'update_create_plan')
    assert.equal(rows[1]?.narrative, 'Failed: Update plan')
  })

  it('flags empty-app writes before a usable plans/1.md', () => {
    assert.equal(
      isEmptyAppWriteGateFailure({
        error:
          'Empty app: write plans/1.md (or call update_create_plan with at least two checkable steps). Do not write app files. When the plan is usable, stop — the host countdown starts making. Do not ask_user whether to start. adopt_idea does not replace a making request.',
      }),
      true,
    )
    assert.equal(
      isEmptyAppWriteGateFailure({
        error: '空应用先写 plans/1.md，至少两条能勾的步骤。',
      }),
      true,
    )
    assert.equal(
      isEmptyAppWriteGateFailure({
        error: 'set_icon 需要 id，或 clear=true。',
      }),
      false,
    )
  })
})
