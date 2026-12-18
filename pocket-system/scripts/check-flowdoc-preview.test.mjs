import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  checkFlowdocPreview,
  extractPreviewVideoRefs,
  resolvePreviewVideoPath,
} from './check-flowdoc-preview.mjs'

describe('extractPreviewVideoRefs', () => {
  it('reads videoRel and videoSrc', () => {
    const html =
      '{"videoRel":"videos/00-overview.webm","videoSrc":"../videos/00-overview.webm"}'
    const refs = extractPreviewVideoRefs(html)
    assert.deepEqual(refs.sort(), [
      '../videos/00-overview.webm',
      'videos/00-overview.webm',
    ].sort())
  })
})

describe('checkFlowdocPreview', () => {
  it('passes when referenced video exists', () => {
    const root = mkdtempSync(join(tmpdir(), 'flowdoc-ok-'))
    try {
      const preview = join(root, 'demo', 'preview')
      const videos = join(root, 'demo', 'videos')
      mkdirSync(preview, { recursive: true })
      mkdirSync(videos, { recursive: true })
      writeFileSync(
        join(preview, 'index.html'),
        `<script>window.__gdReaderPages=[{"steps":[{"videoRel":"videos/00-overview.webm","videoSrc":"../videos/00-overview.webm"}]}]</script>`,
      )
      writeFileSync(join(videos, '00-overview.webm'), 'fake')
      const out = checkFlowdocPreview(root)
      assert.equal(out.ok, true)
      assert.ok(out.checked >= 1)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('fails when videoSrc is missing on disk', () => {
    const root = mkdtempSync(join(tmpdir(), 'flowdoc-miss-'))
    try {
      const preview = join(root, 'demo', 'preview')
      mkdirSync(preview, { recursive: true })
      writeFileSync(
        join(preview, 'index.html'),
        `{"videoSrc":"../videos/missing.webm"}`,
      )
      const out = checkFlowdocPreview(root)
      assert.equal(out.ok, false)
      assert.equal(out.findings[0].entry, 'demo')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('resolves videoSrc relative to preview when file missing', () => {
    const abs = resolvePreviewVideoPath(
      '/tmp/entry/preview',
      '/tmp/entry',
      '../videos/00-overview.webm',
    )
    assert.equal(abs, '/tmp/entry/videos/00-overview.webm')
  })
})
