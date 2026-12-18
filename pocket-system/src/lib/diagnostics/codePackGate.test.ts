import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  classifyCodePackFile,
  selectRelatedCodePaths,
  summarizeCodePackFiles,
} from './codePackGate.ts'

describe('codePackGate', () => {
  it('includes text files and omits oversized blobs', () => {
    const big = 'x'.repeat(90 * 1024)
    const summary = summarizeCodePackFiles({
      'index.html': '<p>ok</p>',
      'huge.js': big,
    })
    assert.equal(summary.included.some((r) => r.path === 'index.html'), true)
    assert.equal(summary.omitted.some((r) => r.path === 'huge.js'), true)
    assert.equal(classifyCodePackFile('index.html', '<p>ok</p>'), 'include')
  })

  it('selectRelatedCodePaths prefers entry, errors, and dirty paths', () => {
    const files = {
      'index.html': '<p/>',
      'main.js': '1',
      'other.js': '2',
    }
    const set = selectRelatedCodePaths({
      entry: 'index.html',
      files,
      errorTexts: ['failed in main.js'],
      dirtyPaths: ['other.js'],
      maxPaths: 10,
    })
    assert.ok(set.has('index.html'))
    assert.ok(set.has('main.js'))
    assert.ok(set.has('other.js'))
  })

  it('allowPaths limits summarize to related slice', () => {
    const summary = summarizeCodePackFiles(
      {
        'index.html': '<p/>',
        'skip.js': '1',
      },
      new Set(['index.html']),
    )
    assert.deepEqual(
      summary.included.map((r) => r.path),
      ['index.html'],
    )
    assert.equal(
      summary.omitted.some((r) => r.path === 'skip.js' && r.reason === 'not_selected'),
      true,
    )
  })
})
