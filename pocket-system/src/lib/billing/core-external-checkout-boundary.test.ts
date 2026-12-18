import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const srcRoot = join(fileURLToPath(import.meta.url), '..', '..', '..', '..')
const needles = [
  '/v1/billing/checkout',
  '/v1/billing/portal',
  '/v1/billing/trial',
  "'paddle'",
  '"paddle"',
]

function walkTs(dir: string, rel: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const relPath = rel ? `${rel}/${name}` : name
    const st = statSync(full)
    if (st.isDirectory()) {
      if (name === 'node_modules') continue
      walkTs(full, relPath, out)
      continue
    }
    if (!/\.(ts|tsx)$/.test(name)) continue
    if (/\.test\.(ts|tsx)$/.test(name)) continue
    out.push(full)
  }
}

describe('core billing boundary', () => {
  it('does not embed external checkout endpoints or provider id literals in src', () => {
    const files: string[] = []
    walkTs(join(srcRoot, 'src'), 'src', files)
    const hits: string[] = []
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      for (const needle of needles) {
        if (text.includes(needle)) hits.push(`${file}: ${needle}`)
      }
    }
    assert.deepEqual(hits, [])
  })
})