/*
SETTINGS PAGE WIDTH CONTRACT (moved from settings.css)
   The root page (.settings-groups) and every subpage (.settings-subpage-body,
   including display-cast) share this ONE rule for width, centering and side
   inset. Nothing inside a page (.settings-stack, intros, panels) adds its own
   side inset or width cap; cards, rows and titles sit flush in this column.
   - Need a different width or inset? Change THIS rule so all settings pages
     move together. Do not add a per-page or per-panel override.
   - A panel that needs a full-bleed element: give that element its own class;
     do not touch the containers.
   Locked by src/lib/settings/settingsPageWidthGuard.test.ts, which fails on any
   other rule that sets width/margin/padding on these containers.
*/
import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

/**
 * Settings pages share ONE width and inset, owned by the base rules in
 * styles/settings.css (search "SETTINGS PAGE WIDTH CONTRACT").
 *
 * Any rule that targets a settings page container itself and sets width,
 * margin or padding is a way to drift from the root page. Every such rule
 * must be listed below. Adding one means editing the base on purpose, not
 * stacking another override on a single page.
 */
const here = dirname(fileURLToPath(import.meta.url))
const srcRoot = join(here, '../..')

const CONTAINERS = [
  '.settings-subpage-body',
  '.settings-subpage',
  '.settings-groups',
  '.settings-stack',
]

const WIDTH_PROPS = new Set([
  'width',
  'max-width',
  'min-width',
  'margin',
  'margin-inline',
  'margin-inline-start',
  'margin-inline-end',
  'margin-left',
  'margin-right',
  'padding',
  'padding-inline',
  'padding-inline-start',
  'padding-inline-end',
  'padding-left',
  'padding-right',
])

function isSettingsBundleCss(rel: string) {
  return rel === 'styles/settings.css' || /^styles\/settings\/[^/]+\.css$/.test(rel)
}

/** selector (whitespace-normalized) -> the only width-affecting props it may set. */
const ALLOWED: Record<string, string[]> = {
  '.settings-stack': ['width', 'max-width'],
  '.page.settings-page .settings-stack': ['padding-inline'],
  '.settings-groups': ['width', 'max-width'],
  '.page.settings-page.host-page > .settings-groups': [
    'width',
    'max-width',
    'margin-inline',
    'padding-inline',
  ],
  '.settings-subpage-body': ['width', 'max-width', 'margin-inline', 'padding-inline'],
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return walk(path)
    return path.endsWith('.css') ? [path] : []
  })
}

function lastCompound(selector: string): string {
  const parts = selector.split(/\s*[ >+~]\s*/)
  return (parts[parts.length - 1] || '').replace(/:.*$/, '')
}

function targetsContainer(selector: string): boolean {
  const last = lastCompound(selector)
  return CONTAINERS.some((c) => last === c || last.endsWith(c))
}

function findRules() {
  const found: { file: string; selector: string; props: string[] }[] = []
  for (const file of walk(srcRoot)) {
    const css = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@import[^;]*;/g, '')
    for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const props = [...rule[2].matchAll(/([a-z-]+)\s*:/g)]
        .map((m) => m[1])
        .filter((p) => WIDTH_PROPS.has(p))
      if (!props.length) continue
      for (const raw of rule[1].split(',')) {
        const selector = raw.trim().replace(/\s+/g, ' ')
        if (targetsContainer(selector)) {
          found.push({ file: relative(srcRoot, file), selector, props })
        }
      }
    }
  }
  return found
}

describe('settings page width contract', () => {
  it('only the base rules set width, margin or padding on page containers', () => {
    const offenders = findRules().filter(({ selector, props }) => {
      const allowed = ALLOWED[selector]
      return !allowed || props.some((p) => !allowed.includes(p))
    })
    assert.deepEqual(
      offenders,
      [],
      'A settings page container got its own width/inset rule. Change the base in ' +
        'styles/settings.css (SETTINGS PAGE WIDTH CONTRACT) so every settings page ' +
        'stays identical to the root page; do not add a per-page override.',
    )
  })

  it('keeps every allowed base rule in the settings bundle and nowhere else', () => {
    const rules = findRules()
    for (const selector of Object.keys(ALLOWED)) {
      const hits = rules.filter((r) => r.selector === selector)
      assert.ok(hits.length >= 1, `base rule missing: ${selector}`)
      for (const hit of hits) {
        assert.ok(
          isSettingsBundleCss(hit.file),
          `${selector} redefined in ${hit.file} (must stay in settings.css imports)`,
        )
      }
    }
  })

  it('documents the contract on the base rules', () => {
    const css = readSettingsCss()
    assert.match(css, /SETTINGS PAGE WIDTH CONTRACT/)
    assert.match(css, /\.page\.settings-page\.host-page > \.settings-groups,\s*\n\.settings-subpage-body \{/)
  })
})
