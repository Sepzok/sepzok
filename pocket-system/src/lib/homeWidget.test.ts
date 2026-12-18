import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  hasDeclaredHomeWidget,
  normalizeHomeWidget,
  normalizeHomeWidgetArg,
  parseHomeWidgetMeta,
  resolveHomeWidget,
} from './homeWidget.ts'

describe('homeWidget normalize', () => {
  it('accepts a file in the package with s/m/l', () => {
    const files = { 'widget.html': '<html></html>', 'index.html': '<html></html>' }
    assert.deepEqual(
      normalizeHomeWidgetArg({ entry: 'widget.html', size: 's' }, files),
      { entry: 'widget.html', size: 's' },
    )
    assert.deepEqual(
      normalizeHomeWidget({ entry: './card.html', size: 'l' }, {
        'card.html': '<p></p>',
      }),
      { entry: 'card.html', size: 'l' },
    )
  })

  it('rejects missing file, illegal size, and path escape', () => {
    const files = { 'index.html': '<html></html>' }
    assert.throws(
      () => normalizeHomeWidgetArg({ entry: 'widget.html', size: 's' }, files),
      /不存在/,
    )
    assert.throws(
      () => normalizeHomeWidgetArg({ entry: 'index.html', size: 'xl' }, files),
      /size/,
    )
    assert.throws(
      () =>
        normalizeHomeWidgetArg(
          { entry: '../secret.html', size: 's' },
          { '../secret.html': 'x' },
        ),
      /entry/,
    )
    assert.equal(
      normalizeHomeWidget({ entry: 'widget.html', size: 's' }, files),
      undefined,
    )
    assert.equal(parseHomeWidgetMeta({ entry: 'widget.html', size: 'huge' }), undefined)
  })

  it('list stubs still count as declared without file bytes', () => {
    assert.equal(
      hasDeclaredHomeWidget({
        homeWidget: { entry: 'widget.html', size: 'm' },
      }),
      true,
    )
    assert.deepEqual(
      resolveHomeWidget({
        homeWidget: { entry: 'widget.html', size: 'm' },
        files: {},
      }),
      { entry: 'widget.html', size: 'm' },
    )
    assert.equal(
      resolveHomeWidget({
        homeWidget: { entry: 'widget.html', size: 'm' },
        files: { 'index.html': '<html></html>' },
      }),
      null,
    )
  })
})
