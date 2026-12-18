import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cleanPath,
  formatFileRead,
  invalidWorkspacePathReason,
  parseFileToolArgs,
  workspacePathFromArgs,
  workspaceQueryFromArgs,
} from './paths.ts'

describe('cleanPath empty path', () => {
  it('rejects empty, blank, and non-string paths with a recoverable hint', () => {
    const cases: unknown[] = ['', '   ', undefined, null]
    for (const path of cases) {
      assert.throws(
        () => cleanPath(path as string),
        (err: unknown) => {
          assert.ok(err instanceof Error)
          assert.match(err.message, /空路径/)
          assert.doesNotMatch(err.message, /非法路径：\s*$/)
          return true
        },
      )
    }
  })

  it('blocks read_file before cleanPath for empty path', () => {
    for (const path of ['', '   ', undefined, null]) {
      const reason = invalidWorkspacePathReason(path)
      assert.ok(reason)
      assert.match(reason!, /空路径|path 不能为空/)
      assert.doesNotMatch(reason!, /非法路径：\s*$/)
    }
    assert.equal(invalidWorkspacePathReason('index.html'), null)
  })

  it('still rejects traversal after a real path', () => {
    assert.throws(() => cleanPath('../secret'), /非法路径：\.\.\/secret/)
    assert.equal(cleanPath('./index.html'), 'index.html')
  })
})

describe('workspacePathFromArgs', () => {
  it('prefers path over aliases', () => {
    assert.equal(
      workspacePathFromArgs({ path: 'index.html', file: 'main.js' }),
      'index.html',
    )
    assert.equal(workspacePathFromArgs({ file: 'index.html' }), 'index.html')
    assert.equal(workspacePathFromArgs({ filename: 'index.html' }), 'index.html')
    assert.equal(workspacePathFromArgs({ filepath: 'styles.css' }), 'styles.css')
    assert.equal(workspacePathFromArgs({ file_path: 'main.js' }), 'main.js')
  })

  it('accepts a JSON string path and nested arguments', () => {
    assert.equal(workspacePathFromArgs('index.html'), 'index.html')
    assert.equal(
      workspacePathFromArgs({ arguments: { path: 'index.html' } }),
      'index.html',
    )
    assert.equal(
      workspacePathFromArgs('{"file":"index.html"}'),
      'index.html',
    )
  })

  it('does not invent a workspace file when the path is missing', () => {
    assert.equal(workspacePathFromArgs({}), '')
    assert.equal(workspacePathFromArgs({ content: '<html></html>' }), '')
    assert.equal(workspacePathFromArgs(undefined), '')
    assert.equal(workspacePathFromArgs({ name: 'index.html' }), '')
  })
})

describe('parseFileToolArgs', () => {
  it('keeps object args and lifts a bare or JSON string path', () => {
    assert.deepEqual(parseFileToolArgs('{"path":"index.html"}'), {
      path: 'index.html',
    })
    assert.deepEqual(parseFileToolArgs('"index.html"'), { path: 'index.html' })
    assert.deepEqual(parseFileToolArgs('index.html'), { path: 'index.html' })
  })

  it('still rejects non-path invalid JSON', () => {
    assert.throws(() => parseFileToolArgs('{not json'), /不是合法 JSON/)
  })
})

describe('workspaceQueryFromArgs', () => {
  it('accepts query then pattern', () => {
    assert.equal(workspaceQueryFromArgs({ query: 'todo', pattern: '.' }), 'todo')
    assert.equal(workspaceQueryFromArgs({ pattern: '.' }), '.')
  })
})

describe('formatFileRead heap-safe reads', () => {
  it('truncates a giant first line without returning the full line', () => {
    const content = `const x = "${'a'.repeat(20_000)}";`
    const out = formatFileRead('one.js', content, { maxChars: 80 })
    assert.ok(out.length < 400, `expected short read, got ${out.length}`)
    assert.doesNotMatch(out, /a{200}/)
    assert.match(out, /truncated: 单行过长/)
    assert.doesNotMatch(out, /offset=2/)
  })

  it('summarizes data URL files instead of dumping base64', () => {
    const content = `data:image/png;base64,${'A'.repeat(12_000)}`
    const out = formatFileRead('assets/icon.png', content)
    assert.ok(out.length < 400, `expected summary, got ${out.length}`)
    assert.match(out, /inline data URL/)
    assert.doesNotMatch(out, /AAAA/)
    assert.doesNotMatch(out, /offset=/)
  })

  it('summarizes an asset-kit stub instead of treating it as source', () => {
    const content =
      '/* sepzap-asset-kit:id=cc0-pbr;sha256=abc;bytes=22074081 */\n'
    const out = formatFileRead('lib/cc0Pbr.js', content)
    assert.match(out, /官方素材包桩/)
    assert.doesNotMatch(out, /22074081 \*\//)
  })

  it('summarizes an external-bin stub instead of treating it as source', () => {
    const content = '/* sepzap-external-bin: assets/photo.bin chars=999 */'
    const out = formatFileRead('assets/photo.bin', content)
    assert.match(out, /官方或外置资源/)
    assert.doesNotMatch(out, /chars=999/)
  })
})
