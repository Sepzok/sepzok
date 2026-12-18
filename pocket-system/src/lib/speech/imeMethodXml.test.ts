import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const methodXml = readFileSync(
  join(
    here,
    '../../../plugins/composition-input/android/src/main/res/xml/method.xml',
  ),
  'utf8',
)

describe('system IME method.xml', () => {
  it('declares a single input method without subtypes', () => {
    assert.match(methodXml, /<input-method\b/)
    assert.doesNotMatch(methodXml, /<subtype\b/)
    assert.match(methodXml, /settingsActivity="app\.suyzoy\.runtime\.MainActivity"/)
  })
})
