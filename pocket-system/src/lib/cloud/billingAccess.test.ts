import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { billingAccessFromHealth } from './providers/api-client.ts'

const SRC = fileURLToPath(new URL('../../', import.meta.url))

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      sourceFiles(path, out)
      continue
    }
    if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.test.ts') && !name.endsWith('.test.tsx')) {
      out.push(path)
    }
  }
  return out
}

describe('signed-in checkout has no client billing key', () => {
  it('treats only open as checkout available', () => {
    assert.equal(billingAccessFromHealth('open'), 'open')
    assert.equal(billingAccessFromHealth('key'), 'closed')
    assert.equal(billingAccessFromHealth('closed'), 'closed')
    assert.equal(billingAccessFromHealth(''), 'closed')
    assert.equal(billingAccessFromHealth(undefined), 'closed')
  })

  it('does not keep a client billing key in the app source', () => {
    const needles = [
      'X-Sepzok-Billing-Key',
      'sepzok.billingAccessKey',
      'BillingAccessField',
      'getBillingAccessKey',
      'setBillingAccessKey',
      'billingAccessHeaders',
      'billingKeyMissing',
      'settings.cloud.account.billingKey',
      'CLOUD_BILLING_ACCESS_KEY',
      '访问密钥',
    ]
    const hits: string[] = []
    for (const path of sourceFiles(SRC)) {
      const text = readFileSync(path, 'utf8')
      for (const needle of needles) {
        if (text.includes(needle)) hits.push(`${path}: ${needle}`)
      }
    }
    assert.deepEqual(hits, [])
  })
})
