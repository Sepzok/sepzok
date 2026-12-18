import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildRuntimeDocument } from './runtime.ts'
import {
  assertRuntimeCharsWithinLimit,
  assertRuntimeSrcdocWithinLimit,
  runtimeInlineSourceChars,
  RUNTIME_SRCDOC_MAX_CHARS,
} from './runtimeSrcdocLimit.ts'

test('srcdoc at the limit passes', () => {
  assertRuntimeSrcdocWithinLimit('x'.repeat(100), 100)
  assertRuntimeCharsWithinLimit(100, 100)
})

test('srcdoc over the limit is rejected with a visible size message', () => {
  assert.throws(
    () => assertRuntimeSrcdocWithinLimit('x'.repeat(RUNTIME_SRCDOC_MAX_CHARS + 1)),
    /8\.0/,
  )
})

test('inline measure counts html css and js, not images or tests', () => {
  const chars = runtimeInlineSourceChars({
    'index.html': '<html></html>',
    'app.css': 'body{}',
    'app.js': 'var a=1',
    'shot.png': 'x'.repeat(5000),
    'tests/ui.js': 'x'.repeat(5000),
  })
  assert.equal(chars, '<html></html>'.length + 'body{}'.length + 'var a=1'.length)
})

test('buildRuntimeDocument refuses an oversized package before returning srcdoc', () => {
  assert.throws(
    () =>
      buildRuntimeDocument({
        'index.html': '<!DOCTYPE html><html><head></head><body></body></html>',
        'app.js': 'x'.repeat(RUNTIME_SRCDOC_MAX_CHARS + 1),
      }),
    /8\.0/,
  )
})
