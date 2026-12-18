import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, it } from 'node:test'

const root = new URL('../../', import.meta.url).pathname

/** Multi-field forms that save several fields together. A save row under the whole form is correct there. */
const MULTI_FIELD_SAVE_ALLOW: ReadonlyArray<{ file: string; key: string; reason: string }> = [
  {
    file: 'plugins/harness-official/web/HarnessSettingsPanel.tsx',
    key: 'settings.common.save',
    reason: 'rules form: title and body fields are saved together',
  },
]

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true })
    .map((entry) => join(dir, String(entry)))
    .filter((file) => /\.tsx$/.test(file) && !/\.test\.tsx$/.test(file))
}

/** A save written as a list row right after its field (optionally inside a `{cond ? (…)}` wrapper), instead of Field action. */
const FIELD_THEN_SAVE_ROW =
  /<\/Field>\s*(?:\)\}\s*)?(?:\{[^{}\n]*\?\s*\(\s*)?<SettingsActionRow\s+title=\{t\('([^']+)'\)/g

describe('single-field save sits on the field row (Field action)', () => {
  it('does not put a save action as a separate row directly under a Field', () => {
    const offenders: string[] = []
    for (const file of [
      ...sourceFiles(join(root, 'src/components')),
      ...sourceFiles(join(root, 'src/views')),
    ]) {
      const source = readFileSync(file, 'utf8')
      const rel = relative(root, file)
      for (const match of source.matchAll(FIELD_THEN_SAVE_ROW)) {
        const key = match[1]
        if (!/save/i.test(key)) continue
        const allowed = MULTI_FIELD_SAVE_ALLOW.some((a) => a.file === rel && a.key === key)
        if (!allowed) offenders.push(`${rel}: ${key}`)
      }
    }
    assert.deepEqual(offenders, [], 'use <Field action={<Button …>} /> for a single-field save')
  })

  it('keeps the converted single-field saves on Field action', () => {
    const webhook = readFileSync(
      new URL('./online-settings/OnlineWebhookPage.tsx', import.meta.url),
      'utf8',
    )
    const update = readFileSync(new URL('./AppUpdatePanel.tsx', import.meta.url), 'utf8')
    const gateway = readFileSync(new URL('./GatewaySettingsPanel.tsx', import.meta.url), 'utf8')
    const account = readFileSync(
      new URL('./online-settings/OnlineAccountPage.tsx', import.meta.url),
      'utf8',
    )
    assert.match(webhook, /action=\{\s*<Button/)
    assert.match(update, /action=\{\s*<Button/)
    assert.match(gateway, /label=\{t\('settings\.gateway\.serviceUrl'\)\}\s*action=/)
    assert.match(account, /action=\{\s*<Button/)
  })

  it('keeps the field action on a single row, not a column', () => {
    const field = readFileSync(new URL('./Field.tsx', import.meta.url), 'utf8')
    const css = readFileSync(new URL('../styles/settings-auth.css', import.meta.url), 'utf8')
    assert.match(field, /action \? \(\s*<div className="field-action-row">/)
    assert.match(css, /\.field-action-row \{\s*display: flex;\s*align-items: center;/)
  })
})
