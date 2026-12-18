#!/usr/bin/env node
/**
 * Fail when a tracked source file sits outside the shared source roots.
 * Moving code into a new directory does not hide it from the checks.
 */
import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { uncoveredSource } from './lib/source-roots.mjs'

export function trackedSource(root) {
  return execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).split('\0').filter(Boolean)
}

export function coverageErrors(root) {
  return uncoveredSource(trackedSource(root)).map(
    (file) => `${file} is outside the shared source roots`,
  )
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const errors = coverageErrors(root)
  if (errors.length) {
    for (const error of errors) console.error(`check-source-coverage: ${error}`)
    process.exit(1)
  }
  console.log('check-source-coverage: ok')
}
