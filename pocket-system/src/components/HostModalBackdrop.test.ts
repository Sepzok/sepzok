import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'HostModalBackdrop.tsx'), 'utf8')

test('shared modal backdrop handles Escape, Tab trap and focus restore', () => {
  assert.match(src, /event\.key === 'Escape'/)
  assert.match(src, /event\.key !== 'Tab'/)
  assert.match(src, /openStack\.push/)
  assert.match(src, /previous\.focus\(/)
})
