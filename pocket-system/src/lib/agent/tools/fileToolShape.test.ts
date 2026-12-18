import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  collectHttpArgPiecesByCallId,
  emptyWriteStreakKind,
  emptyWriteStreakMessage,
  emptyWriteStreakReminder,
  EMPTY_WRITE_STREAK_LIMIT,
  shouldRemindEmptyWrite,
  FILE_TOOL_WIRE_ARGS_MAX,
  formatFileToolWireFold,
  editFileRejectMessage,
  inspectEditFileArgs,
  inspectWriteFileArgs,
  isEmptyWriteRejectKind,
  recordHttpArgPiece,
  slimFileToolLogArgs,
  type FileToolHttpArgPiece,
  wireFileToolArguments,
  wireFileToolHttpPieces,
  writeFileRejectMessage,
  writeFileSuccessReceipt,
} from './fileToolShape.ts'

describe('fileToolShape', () => {
  it('rejects empty contents as empty_contents, not missing', () => {
    const shape = inspectWriteFileArgs({ path: 'index.html', contents: '' })
    assert.equal(shape.rejectKind, 'empty_contents')
    assert.deepEqual(shape.keys, ['path', 'contents'])
    const msg = writeFileRejectMessage(shape, 'zh-CN')
    assert.match(msg, /empty_contents/)
    assert.match(msg, /期望键：path, contents/)
    assert.match(msg, /本轮收到键：path, contents/)
    assert.match(msg, /delete_file/)
    assert.match(msg, /执行未再剥 contents/)
    assert.match(msg, /这不是缺少参数/)
    assert.doesNotMatch(msg, /缺少文件正文/)
  })

  it('rejects whitespace contents as empty_contents', () => {
    const shape = inspectWriteFileArgs({ path: 'a.js', contents: '   \n' })
    assert.equal(shape.rejectKind, 'empty_contents')
  })

  it('rejects chars-only without calling it an empty file', () => {
    const shape = inspectWriteFileArgs({ path: 'd.js', chars: 12 })
    assert.equal(shape.rejectKind, 'chars_only')
    const msg = writeFileRejectMessage(shape, 'zh-CN')
    assert.match(msg, /chars_only/)
    assert.match(msg, /path, chars/)
    assert.match(msg, /不是空文件/)
    assert.match(msg, /执行未再剥 contents/)
    assert.doesNotMatch(msg, /"chars":/)
  })

  it('rejects copied compression marks', () => {
    const shape = inspectWriteFileArgs({
      path: 'index.html',
      _compressed: true,
      _note: '正文已从对话历史压缩，不是文件原文。',
    })
    assert.equal(shape.rejectKind, 'compressed_stub')
    const msg = writeFileRejectMessage(shape, 'zh-CN')
    assert.match(msg, /compressed_stub/)
    assert.match(msg, /_compressed/)
    assert.match(msg, /执行未再剥 contents/)
    assert.match(msg, /不是空文件/)
  })

  it('success receipt includes numbered landed body like read_file', () => {
    const html = '<!doctype html><title>ok</title>'
    const text = writeFileSuccessReceipt('index.html', html, {
      locale: 'zh-CN',
    })
    assert.match(text, /已写入 index\.html/)
    assert.match(text, /\/\/ 文件 index\.html/)
    assert.match(text, /1\|<!doctype html><title>ok<\/title>/)
    assert.doesNotMatch(text, /不要传 chars/)
    assert.doesNotMatch(text, /字数是回执/)
    assert.doesNotMatch(text, /本轮收到键/)
    assert.doesNotMatch(text, /"chars":/)
  })

  it('success receipt returns the full numbered body without a read_file truncate hint', () => {
    const body = Array.from({ length: 900 }, (_, i) => `const n${i} = ${i}`).join('\n')
    const text = writeFileSuccessReceipt('big.js', body, { locale: 'zh-CN' })
    assert.match(text, /已写入 big\.js/)
    assert.match(text, /1\|const n0 = 0/)
    assert.match(text, /900\|const n899 = 899/)
    assert.doesNotMatch(text, /truncated/)
    assert.doesNotMatch(text, /read_file path="big\.js"/)
    assert.doesNotMatch(text, /不要传 chars/)
  })

  it('success receipt for longer js uses the same numbered form', () => {
    const js = ['const greet = (name) => {', "  return `hi ${name}`", '}', 'void greet'].join('\n')
    const text = writeFileSuccessReceipt('main.js', js, { locale: 'zh-CN' })
    assert.match(text, /已写入 main\.js/)
    assert.match(text, /1\|const greet/)
    assert.match(text, /4\|void greet/)
    assert.doesNotMatch(text, /不要传 chars/)
  })

  it('fail log args expose keys and rejectKind without file body', () => {
    const fail = slimFileToolLogArgs(
      'write_file',
      JSON.stringify({ path: 'a.js', contents: 'SECRET_BODY', chars: 3 }),
      { isError: true },
    )
    assert.equal(fail.path, 'a.js')
    assert.ok(Array.isArray(fail.keys))
    assert.ok((fail.keys as string[]).includes('contents'))
    assert.equal(fail.rejectKind, null)
    assert.doesNotMatch(JSON.stringify(fail), /SECRET_BODY/)

    const emptyFail = slimFileToolLogArgs(
      'write_file',
      JSON.stringify({ path: 'a.js', contents: '' }),
      { isError: true },
    )
    assert.equal(emptyFail.rejectKind, 'empty_contents')
    assert.doesNotMatch(JSON.stringify(emptyFail), /"contents":""/)

    const ok = slimFileToolLogArgs(
      'write_file',
      JSON.stringify({ path: 'a.js', contents: 'ok' }),
      { isError: false },
    )
    assert.deepEqual(ok, { path: 'a.js' })
  })

  it('labels truncated JSON as invalid_json, not missing_contents', () => {
    const cut = '{"path":"main.js","contents":"/* === 音律方块 — 界面与玩法主控'
    const shape = inspectWriteFileArgs(cut)
    assert.equal(shape.rejectKind, 'invalid_json')
    assert.equal(isEmptyWriteRejectKind(shape.rejectKind), false)
    assert.equal(emptyWriteStreakKind('write_file', cut), null)
    const zh = writeFileRejectMessage(shape, 'zh-CN')
    assert.match(zh, /rejectKind=invalid_json/)
    assert.match(zh, /输出被截断/)
    assert.doesNotMatch(zh, /缺少文件正文/)
    const en = writeFileRejectMessage(shape, 'en')
    assert.match(en, /rejectKind=invalid_json/)
    assert.match(en, /not valid JSON/)
  })

  it('still treats a closed path-only write as missing_contents', () => {
    const shape = inspectWriteFileArgs('{"path":"main.js"}')
    assert.equal(shape.rejectKind, 'missing_contents')
    assert.equal(emptyWriteStreakKind('write_file', '{"path":"main.js"}'), 'missing_contents')
  })

  it('does not re-slim an already slim fail log', () => {
    const first = slimFileToolLogArgs(
      'write_file',
      '{"path":"main.js","contents":"/* === 音律方块',
      { isError: true },
    )
    assert.equal(first.rejectKind, 'invalid_json')
    assert.deepEqual(first.keys, [])
    const second = slimFileToolLogArgs('write_file', JSON.stringify(first), { isError: true })
    assert.deepEqual(second, first)
    assert.doesNotMatch(JSON.stringify(second.keys), /"keys"/)
  })

  it('only empty-write kinds count toward the streak', () => {
    assert.equal(isEmptyWriteRejectKind('empty_contents'), true)
    assert.equal(isEmptyWriteRejectKind('missing_contents'), true)
    assert.equal(isEmptyWriteRejectKind('missing_pair'), true)
    assert.equal(isEmptyWriteRejectKind('chars_only'), true)
    assert.equal(isEmptyWriteRejectKind('compressed_stub'), true)
    assert.equal(isEmptyWriteRejectKind('stripped'), false)
    assert.equal(isEmptyWriteRejectKind('invalid_json'), false)
    assert.equal(isEmptyWriteRejectKind(null), false)
    assert.equal(
      emptyWriteStreakKind('edit_file', {
        path: 'a.js',
        old_string: 'const a = 1',
        new_string: 'const a = 2',
      }),
      null,
    )
    assert.equal(
      emptyWriteStreakKind('edit_file', { path: 'a.js', _compressed: true }),
      'compressed_stub',
    )
    assert.equal(emptyWriteStreakKind('edit_file', { path: 'a.js' }), 'missing_pair')
  })

  it('edit_file path-only receipt names old_string, not write_file contents', () => {
    const shape = inspectEditFileArgs({ path: 'tests/ui.js' })
    assert.equal(shape.rejectKind, 'missing_pair')
    assert.deepEqual(shape.keys, ['path'])
    const zh = editFileRejectMessage(shape, 'zh-CN')
    assert.match(zh, /rejectKind=missing_pair/)
    assert.match(zh, /期望键：path, old_string, new_string/)
    assert.match(zh, /本轮收到键：path/)
    assert.match(zh, /old_string/)
    assert.match(zh, /new_string/)
    assert.doesNotMatch(zh, /write_file/)
    assert.doesNotMatch(zh, /必须带 contents/)
    const en = editFileRejectMessage(shape, 'en')
    assert.match(en, /rejectKind=missing_pair/)
    assert.match(en, /old_string/)
    assert.doesNotMatch(en, /write_file/)
    assert.doesNotMatch(en, /needs contents/)
    const fail = slimFileToolLogArgs('edit_file', JSON.stringify({ path: 'tests/ui.js' }), {
      isError: true,
    })
    assert.equal(fail.rejectKind, 'missing_pair')
    assert.equal(fail.path, 'tests/ui.js')
    const write = writeFileRejectMessage(inspectWriteFileArgs({ path: 'tests/ui.js' }), 'zh-CN')
    assert.match(write, /write_file 必须带 contents/)
    assert.match(write, /期望键：path, contents/)
    assert.match(en, /expected: path, old_string, new_string/)
    assert.match(en, /received: path/)
  })

  it('does not label an edit_file with a pair as missing_contents', () => {
    const fail = slimFileToolLogArgs(
      'edit_file',
      JSON.stringify({
        path: 'a.js',
        old_string: 'const a = 1',
        new_string: 'const a = 2',
      }),
      { isError: true },
    )
    assert.notEqual(fail.rejectKind, 'missing_contents')
    assert.equal(fail.rejectKind, null)
    assert.equal(emptyWriteStreakKind('edit_file', {
      path: 'a.js',
      old_string: 'const a = 1',
      new_string: 'const a = 2',
    }), null)
  })

  it('reminds at 2 and 4 empty writes and stops at 5', () => {
    assert.equal(EMPTY_WRITE_STREAK_LIMIT, 5)
    assert.equal(shouldRemindEmptyWrite(2), true)
    assert.equal(shouldRemindEmptyWrite(4), true)
    assert.equal(shouldRemindEmptyWrite(1), false)
    assert.equal(shouldRemindEmptyWrite(3), false)
    assert.equal(shouldRemindEmptyWrite(5), false)
    assert.match(emptyWriteStreakMessage('zh-CN'), /连续 5 次/)
    assert.doesNotMatch(emptyWriteStreakMessage('zh-CN'), /连续 3 次/)
    assert.match(emptyWriteStreakMessage('en'), /Stopped after 5 writes/)
    assert.match(emptyWriteStreakReminder('zh-CN'), /不要再用同一套缺参/)
    assert.match(emptyWriteStreakReminder('en'), /expected keys/)
  })

  it('keeps raw write/edit arguments on success and errors', () => {
    assert.equal(
      wireFileToolArguments('write_file', '{"path":"a.js"}', true),
      '{"path":"a.js"}',
    )
    assert.equal(
      wireFileToolArguments('edit_file', '{"path":"a.js"}', true),
      '{"path":"a.js"}',
    )
    assert.equal(
      wireFileToolArguments(
        'write_file',
        '{"path":"a.js","contents":"<p>ok</p>"}',
        false,
      ),
      '{"path":"a.js","contents":"<p>ok</p>"}',
    )
    assert.equal(wireFileToolArguments('read_file', '{"path":"a.js"}', true), undefined)
    assert.equal(wireFileToolArguments('read_file', '{"path":"a.js"}', false), undefined)
    const huge = `{"path":"a.js","contents":"${'x'.repeat(FILE_TOOL_WIRE_ARGS_MAX + 20)}"}`
    const clipped = wireFileToolArguments('write_file', huge, false) || ''
    assert.ok(clipped.length < huge.length)
    assert.match(clipped, /chars\]$/)
    assert.match(clipped, new RegExp(String(huge.length)))
  })

  it('records HTTP argument pieces and keeps a later object after a closed string', () => {
    const pieces: FileToolHttpArgPiece[] = []
    recordHttpArgPiece(pieces, '{"path":"a.js"}')
    recordHttpArgPiece(pieces, { path: 'a.js', contents: '<p>hi</p>' })
    assert.deepEqual(pieces, [
      { kind: 'string', text: '{"path":"a.js"}' },
      { kind: 'object', text: '{"path":"a.js","contents":"<p>hi</p>"}' },
    ])
    const ok = wireFileToolHttpPieces('write_file', pieces, false)
    assert.equal(ok?.length, 2)
    assert.equal(ok?.[1]?.kind, 'object')
    assert.equal(wireFileToolHttpPieces('read_file', pieces, true), undefined)
    assert.equal(wireFileToolHttpPieces('read_file', pieces, false), undefined)
    const kept = wireFileToolHttpPieces('edit_file', pieces, true)
    assert.equal(kept?.length, 2)
    assert.match(
      formatFileToolWireFold({
        wireArguments: '{"path":"a.js"}',
        httpArgPieces: kept,
      }),
      /1\. string \{\"path\":\"a\.js\"\}\n2\. object .*contents/,
    )
    const byId = collectHttpArgPiecesByCallId({
      choices: [
        {
          message: {
            tool_calls: [
              {
                id: 'c1',
                function: { name: 'write_file', arguments: '{"path":"a.js"}' },
                httpArgPieces: pieces,
              },
            ],
          },
        },
      ],
    })
    assert.equal(byId.c1.length, 2)
    assert.equal(byId.c1[1]?.kind, 'object')
  })

  it('web and native loops keep write_file arguments intact for the next model turn', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const loop = readFileSync(join(here, '../kernel/runToolLoop.ts'), 'utf8')
    assert.match(
      loop,
      /tool_calls: toolCalls\.map\(\(tc\) => \(\{[\s\S]*arguments: tc\.function\.arguments/,
    )
    assert.doesNotMatch(loop, /slimFileToolArgumentsForLlm/)

    const studio = join(
      here,
      '../../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio',
    )
    const nativeLoop = readFileSync(join(studio, 'StudioAgentLoop.kt'), 'utf8')
    const nativeLlm = readFileSync(join(studio, 'StudioAgentLlm.kt'), 'utf8')
    assert.doesNotMatch(nativeLoop, /ageAgedFileToolCalls/)
    assert.doesNotMatch(nativeLoop, /slimFileToolArgumentsForLlm/)
    assert.doesNotMatch(nativeLlm, /slimFileToolArgumentsForLlm/)
    assert.doesNotMatch(nativeLlm, /argumentsForLlmHistory/)
    assert.doesNotMatch(nativeLlm, /recentFileToolAssistantIndexes/)
    assert.match(nativeLlm, /\.put\("arguments", tc\.arguments\)/)
  })
})
