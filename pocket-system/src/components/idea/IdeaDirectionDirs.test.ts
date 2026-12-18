import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { listIdeaL0Sections } from '../../lib/createGuide/ideaDirectionBoard.ts'
import { emptyIdeaDirectionScope } from '../../lib/createGuide/ideaDirectionScope.ts'
import { IdeaDirectionDirs } from './IdeaDirectionDirs.tsx'

describe('idea catalog', () => {
  for (const locale of ['zh-CN', 'en'] as const) {
    it(`keeps category buttons accessible in ${locale}`, () => {
      const markup = renderToStaticMarkup(createElement(IdeaDirectionDirs, {
        locale,
        sections: listIdeaL0Sections(),
        scope: emptyIdeaDirectionScope(),
        busy: false,
        labels: { levelBack: 'Back', descendantPicked: 'Selected' },
        onActiveL3() {},
        onToggleScope() {},
      }))
      assert.match(markup, /role="group" aria-label="(应用|App)"/)
      assert.doesNotMatch(markup, /role="listitem"/)
      const tiles = markup.split('data-testid="create-idea-tile"').slice(1)
      assert.ok(tiles.length > 0)
      assert.ok(markup.includes(locale === 'en' ? '>Tools<' : '>工具<'))
      for (const tile of tiles) {
        const button = tile.split('</button>')[0]!
        assert.match(button, /data-has-children="1"/)
        assert.doesNotMatch(button, /aria-pressed/)
        assert.equal(button.match(/aria-hidden="true"/g)?.length, 2)
      }
    })
  }
})
