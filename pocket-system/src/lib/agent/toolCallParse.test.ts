import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  isSalvageableToolCall,
  lengthTruncateUserHint,
  recoverTruncatedWriteFile,
  recoverWriteFileToolCalls,
  resolveLengthTruncateToolCalls,
} from './toolCallParse.ts'

describe('isSalvageableToolCall', () => {
  it('accepts valid JSON arguments', () => {
    assert.equal(
      isSalvageableToolCall({
        id: '1',
        function: { name: 'list_files', arguments: '{}' },
      }),
      true,
    )
  })

  it('rejects truncated / invalid JSON arguments', () => {
    assert.equal(
      isSalvageableToolCall({
        id: '1',
        function: {
          name: 'write_file',
          arguments: '{"path":"main.js","content":"<html',
        },
      }),
      false,
    )
  })

  it('rejects missing name', () => {
    assert.equal(
      isSalvageableToolCall({
        id: '1',
        function: { name: '', arguments: '{}' },
      }),
      false,
    )
  })
})

describe('recoverTruncatedWriteFile', () => {
  it('recovers path and unescaped partial content', () => {
    const raw = '{"path":"main.js","content":"function go() {\\n  const x = 1;\\n'
    const got = recoverTruncatedWriteFile(raw)
    assert.ok(got)
    assert.equal(got.path, 'main.js')
    assert.equal(got.content, 'function go() {\n  const x = 1;\n')
  })

  it('recovers contents as the write_file body', () => {
    const raw = '{"path":"main.js","contents":"function go() {\\n  const x = 1;\\n'
    const got = recoverTruncatedWriteFile(raw)
    assert.ok(got)
    assert.equal(got.path, 'main.js')
    assert.equal(got.content, 'function go() {\n  const x = 1;\n')
  })

  it('recovers when the JSON string never closes', () => {
    const raw = '{"path":"app.js","content":"const a = 1;'
    const got = recoverTruncatedWriteFile(raw)
    assert.ok(got)
    assert.equal(got.path, 'app.js')
    assert.equal(got.content, 'const a = 1;')
  })

  it('returns null without a path or content', () => {
    assert.equal(recoverTruncatedWriteFile('{"content":"x'), null)
    assert.equal(recoverTruncatedWriteFile('{"path":"main.js"}'), null)
    assert.equal(recoverTruncatedWriteFile(''), null)
  })

  it('drops a dangling escape at the cut', () => {
    const raw = '{"path":"x.js","content":"abc\\'
    const got = recoverTruncatedWriteFile(raw)
    assert.ok(got)
    assert.equal(got.content, 'abc')
  })
})

describe('recoverWriteFileToolCalls', () => {
  it('rewrites truncated write_file on any finish_reason and keeps other tools', () => {
    const out = recoverWriteFileToolCalls([
      {
        id: 'ok',
        function: { name: 'list_files', arguments: '{}' },
      },
      {
        id: 'cut',
        function: {
          name: 'write_file',
          arguments: '{"path":"main.js","contents":"/* === 音律方块 — 界面与玩法主控',
        },
      },
    ])
    assert.deepEqual(out.recoveredIds, ['cut'])
    assert.deepEqual(out.recoveredPaths, ['main.js'])
    assert.equal(out.toolCalls.length, 2)
    assert.equal(out.toolCalls[0].function?.name, 'list_files')
    const recovered = JSON.parse(out.toolCalls[1].function?.arguments || '') as {
      path: string
      contents: string
    }
    assert.equal(recovered.path, 'main.js')
    assert.match(recovered.contents, /音律方块/)
  })

  it('leaves a closed missing_contents write_file alone', () => {
    const raw = '{"path":"main.js"}'
    const out = recoverWriteFileToolCalls([
      {
        id: 'closed',
        function: { name: 'write_file', arguments: raw },
      },
    ])
    assert.deepEqual(out.recoveredIds, [])
    assert.equal(out.toolCalls[0].function?.arguments, raw)
  })

  it('assigns a recovered id when the model omitted one', () => {
    const omittedId: Array<{
      id?: string
      function: { name: string; arguments: string }
    }> = [
      {
        function: {
          name: 'write_file',
          arguments: '{"path":"main.js","contents":"function go() {',
        },
      },
    ]
    const out = recoverWriteFileToolCalls(omittedId)
    assert.deepEqual(out.recoveredIds, ['recovered-1'])
    assert.equal(out.toolCalls[0].id, 'recovered-1')
  })

  it('does not drop an unrecoverable write_file (contents only)', () => {
    const raw = '{"contents":"/* === 音律方块'
    const out = recoverWriteFileToolCalls([
      {
        id: 'orphan',
        function: { name: 'write_file', arguments: raw },
      },
    ])
    assert.deepEqual(out.recoveredIds, [])
    assert.equal(out.toolCalls[0].function?.arguments, raw)
  })
})

describe('resolveLengthTruncateToolCalls', () => {
  it('keeps intact calls and rewrites truncated write_file as partial', () => {
    const out = resolveLengthTruncateToolCalls([
      {
        id: 'ok',
        function: { name: 'set_meta', arguments: '{"name":"日历"}' },
      },
      {
        id: 'cut',
        function: {
          name: 'write_file',
          arguments: '{"path":"main.js","content":"function go() {',
        },
      },
    ])
    assert.equal(out.intactCount, 1)
    assert.equal(out.recoveredCount, 1)
    assert.deepEqual(out.recoveredPaths, ['main.js'])
    assert.equal(out.toolCalls.length, 2)
    assert.equal(out.toolCalls[0].function.name, 'set_meta')
    assert.deepEqual(out.recoveredIds, ['cut'])
    const recovered = JSON.parse(out.toolCalls[1].function.arguments) as {
      path: string
      contents?: string
      content?: string
      partial?: boolean
    }
    assert.equal(recovered.path, 'main.js')
    assert.equal(recovered.contents, 'function go() {')
    assert.equal(recovered.content, undefined)
    assert.equal(recovered.partial, undefined)
  })

  it('returns empty when nothing is recoverable', () => {
    const out = resolveLengthTruncateToolCalls([
      {
        id: '1',
        function: { name: 'edit_file', arguments: '{"path":"a.js","old_text":"' },
      },
    ])
    assert.equal(out.toolCalls.length, 0)
    assert.equal(out.recoveredCount, 0)
    assert.equal(out.intactCount, 0)
    assert.deepEqual(out.recoveredIds, [])
  })
})

describe('lengthTruncateUserHint', () => {
  it('mentions recovered paths', () => {
    setLocaleForTests('zh-CN')
    const hint = lengthTruncateUserHint(['main.js'])
    assert.match(hint, /main\.js/)
    assert.match(hint, /append=true/)
  })
})
