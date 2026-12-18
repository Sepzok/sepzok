import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, it } from 'node:test'

const root = new URL('../../', import.meta.url).pathname

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true })
    .map((entry) => join(dir, String(entry)))
    .filter((file) => /\.tsx$/.test(file) && !/\.test\.tsx$/.test(file))
}

/**
 * The send-code action sits at the right end of the code input row, as on
 * most sign-in pages: one shared component, always in a row's `trailing` slot.
 * Its width stays fixed and small so the code input keeps room for its
 * placeholder (an 8rem button once squeezed the input to ~97px).
 */
describe('SMS send button placement', () => {
  it('only the shared component renders the sms action class', () => {
    const owners: string[] = []
    for (const file of tsxFiles(join(root, 'src'))) {
      if (/form-field-row-action--sms/.test(readFileSync(file, 'utf8'))) {
        owners.push(relative(root, file))
      }
    }
    assert.deepEqual(owners, ['src/components/SmsSendAction.tsx'])
  })

  it('every send-code action is passed as the code row trailing slot', () => {
    let checked = 0
    const offenders: string[] = []
    for (const file of tsxFiles(join(root, 'src'))) {
      const source = readFileSync(file, 'utf8')
      const uses = source.match(/<SmsSendAction\b/g)?.length ?? 0
      if (uses === 0 || file.endsWith('SmsSendAction.tsx')) continue
      checked += uses
      const inTrailing =
        source.match(/trailing=\{[\s\S]{0,120}?<SmsSendAction\b/g)?.length ?? 0
      if (inTrailing !== uses) offenders.push(relative(root, file))
    }
    assert.ok(checked >= 4, `expected the known send-code actions, found ${checked}`)
    assert.deepEqual(offenders, [], 'pass SmsSendAction through FormFieldRow trailing=')
  })

  it('keeps the action narrow and on its own row-trailing style', () => {
    const css = readFileSync(join(root, 'src/styles/settings-auth.css'), 'utf8')
    const rule = css.match(/\.form-field-row-action--sms \{([^}]*)\}/)
    assert.ok(rule, 'sms action rule missing')
    const width = Number(rule[1].match(/width:\s*([\d.]+)rem/)?.[1])
    assert.ok(width > 0 && width <= 6.5, `sms action width ${width}rem leaves too little for the code input`)
    assert.doesNotMatch(css, /settings-auth-sms-action/)
  })
})
