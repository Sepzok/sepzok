import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { cloudRegionFromDeclared } from './cloudRegion.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('cloud region', () => {
  it('accepts only a declared cn or global', () => {
    assert.equal(cloudRegionFromDeclared('cn'), 'cn')
    assert.equal(cloudRegionFromDeclared(' global '), 'global')
    for (const raw of [undefined, null, '', 'intl', 'CN', 'oss']) {
      assert.throws(() => cloudRegionFromDeclared(raw), /VITE_CLOUD_REGION/)
    }
  })

  it('does not default a missing region to cn', () => {
    for (const rel of ['cloudRegion.ts', 'stub.ts', 'commercial-core.ts', 'loginDebug.ts']) {
      const text = readFileSync(join(here, rel), 'utf8')
      assert.doesNotMatch(text, /return\s+['"]cn['"]/)
      assert.doesNotMatch(text, /\?\s*['"]global['"]\s*:\s*['"]cn['"]/)
      assert.doesNotMatch(text, /\?\s*['"]supabase['"]\s*:\s*['"]cloudbase['"]/)
      assert.doesNotMatch(text, /\|\|\s*['"]cn['"]/)
    }
  })
})
