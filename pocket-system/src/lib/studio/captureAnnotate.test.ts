import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  CAPTURE_OVERLAY_TEXT_HEADING_EN,
  CAPTURE_OVERLAY_TEXT_HEADING_ZH,
  captureModifyNote,
  clientToNorm,
  clamp01,
  composeCaptureAgentNote,
  finalizeCaptureMarks,
  hasCaptureMarks,
  imageContainRect,
} from './captureAnnotate.ts'

describe('studio captureAnnotate', () => {
  it('clamps and maps pointer position into the contained image', () => {
    assert.equal(clamp01(-1), 0)
    assert.equal(clamp01(2), 1)
    const contain = imageContainRect(200, 200, 100, 50)
    assert.deepEqual(contain, { x: 0, y: 50, w: 200, h: 100 })
    assert.deepEqual(
      clientToNorm(100, 100, { left: 0, top: 0 }, contain),
      { x: 0.5, y: 0.5 },
    )
    assert.equal(clientToNorm(10, 10, { left: 0, top: 0 }, contain), null)
  })

  it('uses fallback note when the composer is empty', () => {
    assert.equal(captureModifyNote('  把按钮加大  ', 'fallback'), '把按钮加大')
    assert.equal(captureModifyNote('   ', '请按截图修改'), '请按截图修改')
  })

  it('detects drawable or typed marks', () => {
    assert.equal(hasCaptureMarks([], []), false)
    assert.equal(hasCaptureMarks([{ points: [{ x: 0, y: 0 }] }], []), false)
    assert.equal(
      hasCaptureMarks(
        [
          {
            points: [
              { x: 0, y: 0 },
              { x: 1, y: 1 },
            ],
          },
        ],
        [],
      ),
      true,
    )
    assert.equal(hasCaptureMarks([], [{ x: 0.2, y: 0.2, text: '这里' }]), true)
  })

  it('puts overlay words into the agent note verbatim', () => {
    const note = composeCaptureAgentNote({
      note: '  ',
      fallback: '请按这张标注过的截图修改应用。',
      texts: [
        { x: 0.1, y: 0.2, text: '把按钮加大' },
        { x: 0.8, y: 0.8, text: '  ' },
      ],
      locale: 'zh-CN',
    })
    assert.match(note, /请按这张标注过的截图修改应用/)
    assert.match(note, new RegExp(CAPTURE_OVERLAY_TEXT_HEADING_ZH))
    assert.match(note, /把按钮加大/)
    assert.doesNotMatch(note, /图上有画笔/)
    const empty = composeCaptureAgentNote({
      note: '圈这里',
      fallback: 'fallback',
      texts: [],
      locale: 'zh-CN',
    })
    assert.equal(empty, '圈这里')
    assert.doesNotMatch(empty, new RegExp(CAPTURE_OVERLAY_TEXT_HEADING_ZH))
    const en = composeCaptureAgentNote({
      note: 'fix this',
      fallback: 'fallback',
      texts: [{ x: 0.5, y: 0.5, text: 'bigger' }],
      locale: 'en',
    })
    assert.match(en, new RegExp(CAPTURE_OVERLAY_TEXT_HEADING_EN))
    assert.match(en, /bigger/)
  })

  it('keeps unplaced overlay text on submit', () => {
    const placed = [{ x: 0.1, y: 0.1, text: '已放' }]
    assert.deepEqual(
      finalizeCaptureMarks(placed, { x: 0.9, y: 0.9, text: '  未点放到图上  ' }),
      [
        { x: 0.1, y: 0.1, text: '已放' },
        { x: 0.9, y: 0.9, text: '未点放到图上' },
      ],
    )
    assert.deepEqual(finalizeCaptureMarks(placed, { x: 0.2, y: 0.2, text: '  ' }), placed)
    assert.deepEqual(finalizeCaptureMarks(placed, null), placed)
  })

  it('bakes overlay text into the JPEG and sends that image to the agent', () => {
    const overlay = readFileSync(
      fileURLToPath(new URL('../../components/StudioCaptureAnnotate.tsx', import.meta.url)),
      'utf8',
    )
    assert.match(overlay, /finalizeCaptureMarks/)
    assert.match(overlay, /composeCaptureAgentNote/)
    assert.match(overlay, /exportAnnotated\(img, strokes, liveTexts\)/)
    assert.doesNotMatch(overlay, /exportAnnotated\(img, strokes, texts\)/)
    const view = readStudioViewSource()
    const submit = view.slice(view.indexOf('<StudioCaptureAnnotate'))
    assert.match(submit, /pickedImageFromDataUrl\(dataUrl, 'annotate\.jpg'\)/)
    assert.match(submit, /images: \[img\]/)
    assert.match(submit, /asModify: true/)
    const loop = readFileSync(
      fileURLToPath(
        new URL(
          '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentLoopRun.kt',
          import.meta.url,
        ),
      ),
      'utf8',
    )
    assert.match(loop, /StudioLlmMessage\("user", input\.userPrompt, images = input\.userImages\)/)
    const core = readFileSync(
      fileURLToPath(
        new URL(
          '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt',
          import.meta.url,
        ),
      ),
      'utf8',
    )
    assert.match(core, /userImages = StudioVision\.parseUserAttachmentUrls\(body\)/)
  })
})
