import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'

const stylesRoot = join(dirname(fileURLToPath(import.meta.url)), '../../styles')

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return cssFiles(path)
    return name.endsWith('.css') ? [path] : []
  })
}

describe('host stylesheets', () => {
  it('every stylesheet under src/styles parses', () => {
    const files = cssFiles(stylesRoot)
    assert.ok(files.length > 0)
    for (const file of files) {
      assert.doesNotThrow(
        () => postcss.parse(readFileSync(file, 'utf8'), { from: file }),
        `${file} has a CSS syntax error`,
      )
    }
  })
})
