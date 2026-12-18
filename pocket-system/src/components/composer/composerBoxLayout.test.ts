import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  COMPOSER_MULTILINE_SLOP_PX,
  composerBoxNeedsMultiline,
  composerSingleLineHeight,
  composerSingleLineInnerWidth,
  composerStackedInnerWidth,
  composerValueIsExplicitMultiline,
  parseCssPx,
  readLineHeightPx,
} from './composerBoxLayout.ts'

describe('composerBoxLayout', () => {
  it('treats a newline as multiline even when height is still one row', () => {
    assert.equal(composerValueIsExplicitMultiline('hello\n'), true)
    assert.equal(composerValueIsExplicitMultiline('hello'), false)
    assert.equal(
      composerBoxNeedsMultiline({
        value: 'a\nb',
        scrollHeight: 20,
        singleLineHeight: 40,
      }),
      true,
    )
  })

  it('expands when wrapped scroll height exceeds one line, with slop', () => {
    assert.equal(
      composerBoxNeedsMultiline({
        value: 'long',
        scrollHeight: 44,
        singleLineHeight: 40,
      }),
      true,
    )
    assert.equal(
      composerBoxNeedsMultiline({
        value: 'short',
        scrollHeight: 40 + COMPOSER_MULTILINE_SLOP_PX,
        singleLineHeight: 40,
      }),
      false,
    )
  })

  it('stacks only at full field width, not the icon-flanking squeeze', () => {
    assert.equal(
      composerStackedInnerWidth({
        boxClientWidth: 366,
        boxPadX: 12,
      }),
      354,
    )
    assert.equal(composerStackedInnerWidth({ boxClientWidth: 0, boxPadX: 12 }), 0)
    const flanking = composerSingleLineInnerWidth({
      boxClientWidth: 366,
      boxPadX: 12,
      columnGap: 4,
      leadWidth: 40,
      trailWidth: 140,
    })
    assert.ok(composerStackedInnerWidth({ boxClientWidth: 366, boxPadX: 12 }) > flanking)
    assert.equal(
      composerBoxNeedsMultiline({
        value: '记花销，能加一笔和看合计',
        scrollHeight: 38,
        singleLineHeight: 38,
      }),
      false,
    )
  })

  it('measures single-line inner width as box minus chrome and both column gaps', () => {
    assert.equal(
      composerSingleLineInnerWidth({
        boxClientWidth: 320,
        boxPadX: 12,
        columnGap: 4,
        leadWidth: 44,
        trailWidth: 96,
      }),
      320 - 12 - 44 - 96 - 8,
    )
    assert.equal(
      composerSingleLineInnerWidth({
        boxClientWidth: 10,
        boxPadX: 12,
        columnGap: 4,
        leadWidth: 44,
        trailWidth: 44,
      }),
      0,
    )
  })

  it('reads line-height px and falls back from normal', () => {
    assert.equal(parseCssPx('8px'), 8)
    assert.equal(parseCssPx('normal'), 0)
    assert.equal(readLineHeightPx({ lineHeight: '22px', fontSize: '16px' }), 22)
    assert.equal(readLineHeightPx({ lineHeight: 'normal', fontSize: '16px' }), 22.4)
    assert.equal(
      composerSingleLineHeight({
        lineHeightPx: 20,
        paddingY: 16,
        borderY: 0,
      }),
      36,
    )
  })
})
