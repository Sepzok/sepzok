import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatPreviewCheckContent } from '../previewCheck.ts'
import {
  createErrorRepeatState,
  ERROR_REPEAT_BUDGET,
  ERROR_REPEAT_LIMIT,
  FINISH_EMPTY_STARTER_REPEAT_LIMIT,
  errorFingerprint,
  errorRepeatMessage,
  normalizeErrorText,
  noteToolErrorRepeat,
  RUN_TESTS_SPIN_LIMIT,
} from './errorRepeat.ts'

function previewFail(line: number, col: number, count: number, waitMs: number) {
  return formatPreviewCheckContent(
    {
      ok: false,
      waitMs,
      errors: [
        {
          type: 'error',
          message: 'foo is not defined',
          source: 'about:srcdoc',
          lineno: line,
          colno: col,
          stack: `ReferenceError: foo is not defined\n    at run (about:srcdoc:${line}:${col})`,
        },
      ],
      consoles: [
        {
          type: 'console',
          message: `tick ${count}`,
        },
      ],
    },
    count,
    null,
  )
}

describe('errorRepeat', () => {
  it('strips srcdoc line/col, stack, count, waitMs, and console notes', () => {
    const a = previewFail(10, 2, 1, 500)
    const b = previewFail(40, 8, 3, 800)
    assert.match(a, /(?:约 |~)10:2/)
    assert.match(b, /(?:约 |~)40:8/)
    assert.notEqual(a, b)
    assert.equal(
      errorFingerprint('check_preview', a),
      errorFingerprint('check_preview', b),
    )
    assert.match(normalizeErrorText(a), /\[error\] foo is not defined/)
    assert.doesNotMatch(normalizeErrorText(a), /tick /)
  })

  it('keeps different JS messages apart', () => {
    const foo = formatPreviewCheckContent(
      {
        ok: false,
        waitMs: 500,
        errors: [{ type: 'error', message: 'foo is not defined' }],
        consoles: [],
      },
      1,
      null,
    )
    const bar = formatPreviewCheckContent(
      {
        ok: false,
        waitMs: 500,
        errors: [{ type: 'error', message: 'bar is not defined' }],
        consoles: [],
      },
      1,
      null,
    )
    assert.notEqual(
      errorFingerprint('check_preview', foo),
      errorFingerprint('check_preview', bar),
    )
  })

  it('stops on the 7th identical failure in a row, not the 6th', () => {
    assert.equal(ERROR_REPEAT_LIMIT, 7)
    const state = createErrorRepeatState()
    for (let i = 1; i < ERROR_REPEAT_LIMIT; i++) {
      assert.equal(
        noteToolErrorRepeat(state, 'check_preview', true, previewFail(12 * i, i, i, 500)),
        false,
      )
    }
    assert.equal(state.stop, null)
    assert.equal(
      noteToolErrorRepeat(state, 'check_preview', true, previewFail(99, 9, 9, 900)),
      true,
    )
    assert.equal(state.stop, 'same')
  })

  it('any tool success in between resets the same-error count', () => {
    const state = createErrorRepeatState()
    const unknown = '未知工具：grep。最接近的工具是 grep_file，请改用它。'
    for (let i = 1; i < ERROR_REPEAT_LIMIT; i++) {
      assert.equal(noteToolErrorRepeat(state, 'grep', true, unknown), false)
    }
    assert.equal(noteToolErrorRepeat(state, 'read_file', false, '// 文件 a.js'), false)
    for (let i = 1; i < ERROR_REPEAT_BUDGET - (ERROR_REPEAT_LIMIT - 1); i++) {
      assert.equal(noteToolErrorRepeat(state, 'grep', true, unknown), false)
    }
    assert.equal(state.stop, null)
  })

  it('a run_tests pass also resets other tools counts', () => {
    const state = createErrorRepeatState()
    const writeErr = 'old_text not found'
    for (let i = 1; i < ERROR_REPEAT_LIMIT; i++) {
      noteToolErrorRepeat(state, 'edit_file', true, writeErr)
    }
    assert.equal(noteToolErrorRepeat(state, 'run_tests', false, '应用测试通过'), false)
    assert.equal(noteToolErrorRepeat(state, 'edit_file', true, writeErr), false)
  })

  it('strips run_tests count from the fingerprint so repeats of one failure match', () => {
    const state = createErrorRepeatState()
    const fail = (n: number) =>
      [
        '应用测试失败（suite=ui, capability=stub）',
        '#stage=0x0@0,0/block/visible ~',
        `本轮 run_tests ${n}/20`,
      ].join('\n')
    assert.equal(
      errorFingerprint('run_tests', fail(1)),
      errorFingerprint('run_tests', fail(7)),
    )
    // run_tests 不走 ERROR_REPEAT_LIMIT：3 次相同失败不停，要到空转阈值才停
    assert.equal(noteToolErrorRepeat(state, 'run_tests', true, fail(1)), false)
    assert.equal(noteToolErrorRepeat(state, 'run_tests', true, fail(2)), false)
    assert.equal(noteToolErrorRepeat(state, 'run_tests', true, fail(3)), false)
    assert.equal(state.stop, null)
  })

  it('does not stop on three identical run_tests failures', () => {
    const state = createErrorRepeatState()
    const fail = '应用测试失败（suite=ui, capability=stub）\n✗ 点击开始 — 未找到 #start'
    for (let i = 0; i < 5; i++) {
      assert.equal(noteToolErrorRepeat(state, 'run_tests', true, fail), false)
    }
    assert.equal(state.stop, null)
  })

  it('stops on the RUN_TESTS_SPIN_LIMIT-th identical run_tests failure in a row', () => {
    const state = createErrorRepeatState()
    const fail = '应用测试失败（suite=ui, capability=stub）\n✗ 点击开始 — 未找到 #start'
    for (let i = 1; i < RUN_TESTS_SPIN_LIMIT; i++) {
      assert.equal(noteToolErrorRepeat(state, 'run_tests', true, fail), false)
    }
    assert.equal(noteToolErrorRepeat(state, 'run_tests', true, fail), true)
    assert.equal(state.stop, 'spin')
  })

  it('run_tests success or a different failure resets the spin streak', () => {
    const state = createErrorRepeatState()
    const a = '应用测试失败\n✗ a'
    const b = '应用测试失败\n✗ b'
    for (let i = 0; i < RUN_TESTS_SPIN_LIMIT - 1; i++) {
      noteToolErrorRepeat(state, 'run_tests', true, a)
    }
    assert.equal(noteToolErrorRepeat(state, 'run_tests', true, b), false)
    for (let i = 0; i < RUN_TESTS_SPIN_LIMIT - 2; i++) {
      noteToolErrorRepeat(state, 'run_tests', true, b)
    }
    assert.equal(noteToolErrorRepeat(state, 'run_tests', false, '应用测试通过'), false)
    for (let i = 0; i < RUN_TESTS_SPIN_LIMIT - 1; i++) {
      assert.equal(noteToolErrorRepeat(state, 'run_tests', true, a), false)
    }
    assert.equal(state.stop, null)
  })

  it('run_tests failures do not count toward the tool failure budget', () => {
    const state = createErrorRepeatState()
    for (let i = 1; i <= ERROR_REPEAT_BUDGET + 5; i++) {
      assert.equal(
        noteToolErrorRepeat(state, 'run_tests', true, `应用测试失败\n✗ case ${i}`),
        false,
      )
    }
    assert.equal(state.totalErrors, 0)
    assert.equal(state.stop, null)
  })

  it('run_tests failures do not reset other tools counts nor hide their budget', () => {
    const state = createErrorRepeatState()
    for (let i = 1; i < ERROR_REPEAT_BUDGET; i++) {
      assert.equal(
        noteToolErrorRepeat(state, 'edit_file', true, `missing ${i}`),
        false,
      )
      assert.equal(
        noteToolErrorRepeat(state, 'run_tests', true, `应用测试失败\n✗ ${i}`),
        false,
      )
    }
    assert.equal(
      noteToolErrorRepeat(state, 'edit_file', true, 'missing 12'),
      true,
    )
    assert.equal(state.stop, 'budget')
  })

  it('stops write_file / check_preview at the limit', () => {
    const state = createErrorRepeatState()
    const writeErr = 'old_text not found'
    for (let i = 1; i <= ERROR_REPEAT_LIMIT; i++) {
      assert.equal(
        noteToolErrorRepeat(state, 'write_file', true, writeErr),
        i === ERROR_REPEAT_LIMIT,
      )
    }
    assert.equal(state.stop, 'same')
    const s2 = createErrorRepeatState()
    for (let i = 1; i <= ERROR_REPEAT_LIMIT; i++) {
      const stopped = noteToolErrorRepeat(s2, 'check_preview', true, previewFail(12, 1, i, 500))
      assert.equal(stopped, i === ERROR_REPEAT_LIMIT)
    }
  })

  it('has zh and en stop copy', () => {
    assert.match(errorRepeatMessage('zh-CN'), /同一处连续失败了 7 次/)
    assert.match(errorRepeatMessage('en'), /same error repeated 7 times in a row/)
    assert.match(errorRepeatMessage('zh-CN', 'budget'), /工具失败已经很多/)
    assert.match(errorRepeatMessage('en', 'budget'), /12 tool failures/)
    assert.match(errorRepeatMessage('zh-CN', 'spin'), /同一条测试失败连续 6 次.*测试没过不能 finish/)
    assert.match(errorRepeatMessage('en', 'spin'), /same test failure repeated 6 times.*finish stays blocked/)
    assert.match(
      errorRepeatMessage('zh-CN', 'empty_finish'),
      /应用内容仍是空白，已暂停。请在对话里补充想做的内容/,
    )
    assert.match(
      errorRepeatMessage('en', 'empty_finish'),
      /still blank.*Tell the assistant in chat/,
    )
    // 面向用户的停轮文案不出现工具名与文件名
    for (const locale of ['zh-CN', 'en'] as const) {
      assert.doesNotMatch(
        errorRepeatMessage(locale, 'empty_finish'),
        /write_file|finish|index\.html|main\.js|styles\.css/,
      )
    }
  })

  it('stops finish on blank starter after two tries, not three', () => {
    const zh =
      '还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js 再 check_preview → finish。'
    const en =
      'This is still the blank starter page. write_file index.html / styles.css / main.js, then check_preview → finish.'
    const state = createErrorRepeatState()
    assert.equal(FINISH_EMPTY_STARTER_REPEAT_LIMIT, 2)
    assert.equal(noteToolErrorRepeat(state, 'finish', true, zh), false)
    assert.equal(noteToolErrorRepeat(state, 'finish', true, zh), true)
    assert.equal(state.stop, 'empty_finish')

    const enState = createErrorRepeatState()
    assert.equal(noteToolErrorRepeat(enState, 'finish', true, en), false)
    assert.equal(noteToolErrorRepeat(enState, 'finish', true, en), true)
    assert.equal(enState.stop, 'empty_finish')

    const other = createErrorRepeatState()
    for (let i = 1; i <= ERROR_REPEAT_LIMIT; i++) {
      assert.equal(noteToolErrorRepeat(other, 'write_file', true, zh), i === ERROR_REPEAT_LIMIT)
    }
    assert.equal(other.stop, 'same')
  })

  it('stops after a budget of different error texts', () => {
    const state = createErrorRepeatState()
    for (let i = 1; i < 12; i++) {
      assert.equal(
        noteToolErrorRepeat(state, 'edit_file', true, `missing ${i}`),
        false,
      )
    }
    assert.equal(
      noteToolErrorRepeat(state, 'edit_file', true, 'missing 12'),
      true,
    )
    assert.equal(state.stop, 'budget')
  })
})
