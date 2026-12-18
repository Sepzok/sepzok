import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { formatAppIconList } from './catalog.ts'
import {
  APP_ICON_BACKGROUND_SWATCHES,
  APP_ICON_FOREGROUND_SWATCHES,
  APP_ICON_INK_DARK,
  APP_ICON_INK_LIGHT,
  APP_ICON_PAINT_PRESETS,
  contrastInkForBackground,
  defaultPaintPreset,
  formatAppIconListWithPaintPresets,
  iconPaintContrastRatio,
  isPoorIconPaintContrast,
  isSchemaEchoIconPaint,
  normalizeIconPaintHex,
  SCHEMA_ECHO_ICON_PAINT,
} from './paintPresets.ts'

const here = dirname(fileURLToPath(import.meta.url))
const repoLib = join(here, '..')

describe('isSchemaEchoIconPaint', () => {
  it('matches echo pair case-insensitively', () => {
    assert.equal(
      isSchemaEchoIconPaint(
        SCHEMA_ECHO_ICON_PAINT.color,
        SCHEMA_ECHO_ICON_PAINT.background,
      ),
      true,
    )
    assert.equal(isSchemaEchoIconPaint('#1D3A2D', '#E8F0EC'), true)
    assert.equal(isSchemaEchoIconPaint('#0f766e', '#f0f5f2'), false)
  })
})

describe('agent-facing docs omit schema-echo example', () => {
  const paths = [
    join(repoLib, 'agent/tools/schemas.ts'),
    join(repoLib, 'agent/tools/schemaLocale.ts'),
    join(repoLib, 'studio/createPlanHints.ts'),
    join(repoLib, 'agent/tools/schemas/workspaceFileTools.ts'),
    join(repoLib, 'agent/tools/schemas/appMetaTools.ts'),
    join(repoLib, 'agent/tools/schemas/assetDrawTools.ts'),
    join(repoLib, 'agent/tools/schemas/workflowTools.ts'),
    join(repoLib, 'agent/tools/schemas/directionTools.ts'),
    join(repoLib, 'agent/tools/schemas/historyTools.ts'),
    join(repoLib, 'agent/tools/schemas/storageTools.ts'),
    join(repoLib, 'agent/tools/schemas/webTools.ts'),
    join(repoLib, 'agent/tools/schemas/planTools.ts'),
    join(repoLib, 'agent/tools/schemas/previewTools.ts'),
    join(repoLib, 'agent/tools/schemas/ideaTools.ts'),
    join(repoLib, 'agent/tools/schemas/userTools.ts'),
  ]

  it('does not document #e8f0ec as an icon example', () => {
    for (const path of paths) {
      const text = readFileSync(path, 'utf8')
      assert.doesNotMatch(
        text,
        /#e8f0ec/i,
        `schema-echo background must not appear in ${path}`,
      )
    }
  })
})

describe('formatAppIconListWithPaintPresets', () => {
  it('appends paint preset ids and hex pairs', () => {
    const text = formatAppIconListWithPaintPresets(formatAppIconList())
    assert.match(text, /paintPresets/)
    assert.match(text, /teal/)
    assert.match(text, new RegExp(APP_ICON_PAINT_PRESETS[0]!.background))
  })
})

describe('APP_ICON_PAINT_PRESETS', () => {
  it('does not include the schema-echo pair', () => {
    for (const row of APP_ICON_PAINT_PRESETS) {
      assert.equal(
        isSchemaEchoIconPaint(row.color, row.background),
        false,
        row.id,
      )
    }
  })
})

describe('normalizeIconPaintHex', () => {
  it('accepts #rrggbb only', () => {
    assert.equal(normalizeIconPaintHex('#0F766E'), '#0f766e')
    assert.equal(normalizeIconPaintHex('  #0284c7 '), '#0284c7')
    assert.equal(normalizeIconPaintHex('#abc'), null)
    assert.equal(normalizeIconPaintHex(null), null)
  })
})

describe('picker swatches', () => {
  it('default preset matches first row', () => {
    assert.deepEqual(defaultPaintPreset(), APP_ICON_PAINT_PRESETS[0])
  })

  it('background swatches mirror preset plates', () => {
    assert.equal(
      APP_ICON_BACKGROUND_SWATCHES.length,
      APP_ICON_PAINT_PRESETS.length,
    )
  })

  it('foreground swatches include inks', () => {
    assert.ok(APP_ICON_FOREGROUND_SWATCHES.includes(APP_ICON_INK_LIGHT))
    assert.ok(APP_ICON_FOREGROUND_SWATCHES.includes(APP_ICON_INK_DARK))
  })
})

describe('contrastInkForBackground', () => {
  it('picks readable ink on dark and light plates', () => {
    assert.equal(contrastInkForBackground('#0f766e'), APP_ICON_INK_LIGHT)
    assert.equal(contrastInkForBackground('#f59e0b'), APP_ICON_INK_DARK)
    const pair = APP_ICON_PAINT_PRESETS[0]!
    assert.equal(isPoorIconPaintContrast(pair.color, pair.background), false)
    assert.equal(isPoorIconPaintContrast(pair.background, pair.background), true)
    assert.ok(iconPaintContrastRatio('#ffffff', '#000000') > 10)
  })
})