#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { checkOfficialExtensibility } from '../src/lib/extensibility/official.ts'
import { checkRawExt } from '../src/lib/extensibility/check.ts'
import { formatExtDiagnostic } from '../src/lib/extensibility/diagnostics.ts'

const file = process.argv[2]

function report(result, label) {
  for (const warn of result.warnings) {
    console.warn(`[ext] ${formatExtDiagnostic(warn)}`)
  }
  if (result.errors.length) {
    for (const err of result.errors) {
      console.error(`[ext] ${formatExtDiagnostic(err)}`)
    }
    process.exitCode = 1
    return
  }
  console.log(`[ext] ok ${label}`)
}

if (file) {
  let data
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  } catch (err) {
    console.error(`[ext] cannot read ${file}: ${err instanceof Error ? err.message : err}`)
    process.exit(1)
  }
  report(checkRawExt(data), file)
} else {
  const result = checkOfficialExtensibility()
  report(result, `rows=${result.rows.length}`)
}
