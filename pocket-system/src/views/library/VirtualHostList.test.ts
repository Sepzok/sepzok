import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const dir = dirname(fileURLToPath(import.meta.url))

describe('VirtualHostList', () => {
  it('windows chats and archive lists instead of mapping every row', () => {
    const shelf = readFileSync(join(dir, 'LibraryAppsShelf.tsx'), 'utf8')
    assert.match(shelf, /VirtualHostList/)
    assert.match(shelf, /chatsSurface/)
    assert.doesNotMatch(
      shelf,
      /chatsSurface[\s\S]{0,800}filteredApps\.map\(\(app\) =>\s*\(\s*<AppListRow/,
    )
  })
})
