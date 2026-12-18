import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  hasHomeWidgetViewportCss,
  homeWidgetGateMessage,
} from './homeWidgetGate.ts'

const CARD = `<!doctype html><html><body><div class="card">摘要</div>
<style>html,body{height:100%;overflow-x:hidden}</style></body></html>`

describe('home widget gate', () => {
  it('ignores apps without widget.html or homeWidget', () => {
    const files = { 'index.html': '<!doctype html><title>t</title>' }
    assert.equal(homeWidgetGateMessage({ files }), null)
  })

  it('ignores tests/widget.html without a product card', () => {
    const files = { 'tests/widget.html': CARD }
    assert.equal(homeWidgetGateMessage({ files }), null)
  })

  it('requires set_meta when widget.html exists', () => {
    const files = { 'widget.html': CARD }
    const msg = homeWidgetGateMessage({ files })
    assert.match(msg || '', /homeWidget/)
    assert.match(msg || '', /home-widget-skeleton/)
    assert.equal(
      homeWidgetGateMessage({
        files,
        homeWidget: { entry: 'widget.html', size: 's' },
      }),
      null,
    )
  })

  it('accepts m and l sizes', () => {
    const files = { 'widget.html': CARD }
    assert.equal(
      homeWidgetGateMessage({
        files,
        homeWidget: { entry: 'widget.html', size: 'm' },
      }),
      null,
    )
    assert.equal(
      homeWidgetGateMessage({
        files,
        homeWidget: { entry: 'widget.html', size: 'l' },
      }),
      null,
    )
  })

  it('rejects viewport height on the card, not comments', () => {
    const tall = {
      'widget.html': CARD.replace('height:100%', 'height:100vh'),
    }
    assert.equal(hasHomeWidgetViewportCss(tall['widget.html']), true)
    assert.match(
      homeWidgetGateMessage({
        files: tall,
        homeWidget: { entry: 'widget.html', size: 's' },
      }) || '',
      /home-widget/,
    )
    const comment = {
      'widget.html': CARD.replace(
        'height:100%',
        '/* never 100vh / 100dvh */height:100%',
      ),
    }
    assert.equal(hasHomeWidgetViewportCss(comment['widget.html']), false)
    assert.equal(
      homeWidgetGateMessage({
        files: comment,
        homeWidget: { entry: 'widget.html', size: 's' },
      }),
      null,
    )
  })

  it('rejects a declared entry that is missing', () => {
    const msg = homeWidgetGateMessage({
      files: { 'index.html': '<!doctype html>' },
      homeWidget: { entry: 'widget.html', size: 's' },
    })
    assert.match(msg || '', /不存在/)
  })
})
