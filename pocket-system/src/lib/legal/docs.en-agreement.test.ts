import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const legalRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public/legal')
const publicRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public')
const agreement = readFileSync(join(legalRoot, 'en/user-agreement.html'), 'utf8')
const refund = readFileSync(join(legalRoot, 'en/refund-policy.html'), 'utf8')

const sectionTitles = [
  '1. Who we are and what this agreement covers',
  '2. Eligibility and your account',
  '3. The service',
  '4. AI-generated output',
  '5. Your light apps and content',
  '6. Reporting, takedown and enforcement',
  '7. Paid plans and credits where offered in your edition',
  '8. Intellectual property',
  '9. Privacy',
  '10. Suspension and termination',
  '11. Disclaimers and limitation of liability',
  '12. Changes to this agreement',
  '13. General',
  '14. Contact',
] as const

function localHrefTargets(html: string): string[] {
  const hrefs = [...html.matchAll(/href="(\/[^"#?]+)"/g)].map((m) => m[1])
  return [...new Set(hrefs)]
}

describe('English user agreement and refund policy', () => {
  for (const title of sectionTitles) {
    it(`user agreement contains section title: ${title}`, () => {
      assert.match(agreement, new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    })
  }

  it('user agreement: no court choice; no governing-law designation clause', () => {
    assert.match(agreement, /does not pick a court/)
    assert.doesNotMatch(agreement, /<h2[^>]*>\s*Governing law/i)
    assert.doesNotMatch(agreement, /governed by the laws of/i)
    assert.doesNotMatch(agreement, /exclusive jurisdiction of/i)
  })

  it('user agreement: open-source edition limitation', () => {
    assert.match(agreement, /open-source builds/i)
    assert.match(
      agreement,
      /send data to our online service for account, official AI, or billing/i,
    )
  })

  it('user agreement links to refund policy', () => {
    assert.match(agreement, /href="\/legal\/en\/refund-policy\.html"/)
  })

  it('refund policy keeps Paddle trial and billing-email strings', () => {
    assert.match(refund, /7-day trial/)
    assert.match(refund, /billing email/)
    assert.match(refund, /Paddle/)
  })

  it('legal pages avoid maintainer meta wording and exclamation marks', () => {
    for (const page of [agreement, refund]) {
      assert.doesNotMatch(page, /class="meta"[^>]*>Version [^<]* · Applies to/i)
      assert.doesNotMatch(page, /产品说明稿|法务替换/)
      assert.doesNotMatch(page, /(?<!<)![^=]/)
    }
  })

  it('every root-path href in these pages resolves under public/', () => {
    const pages = [agreement, refund]
  for (const html of pages) {
      for (const href of localHrefTargets(html)) {
        const rel = href.startsWith('/') ? href.slice(1) : href
        const candidate = join(publicRoot, rel)
        assert.ok(
          existsSync(candidate),
          `missing public file for href=${href} (${candidate})`,
        )
      }
    }
  })
})

it('distinguishes Apple renewal, restore and consumable purchases from web refunds', () => {
  assert.match(agreement, /Apple Account.*one month or one year/)
  assert.match(agreement, /Restore Purchases/)
  assert.match(agreement, /Credit packs are one-time purchases/)
  for (const page of [agreement, refund]) {
    assert.match(page, /at least 24 hours before/)
    assert.match(page, /https:\/\/reportaproblem\.apple\.com\//)
  }
  assert.match(refund, /For Paddle purchases, within <strong>14 days/)
})

it('keeps Apple cancellation deadlines separate from Paddle support and statutory rights', () => {
  for (const html of [agreement, refund]) {
    assert.match(html, /https:\/\/www\.paddle\.com\/legal\/refund-policy/)
    assert.match(html, /https:\/\/paddle\.net\//)
    assert.match(html, /Merchant of Record/)
    assert.match(html, /7-day trial/)
    assert.match(html, /unused portion/)
    for (const p of html.match(/<p>.*?<\/p>/g) ?? []) {
      if (/24 hours/.test(p)) assert.doesNotMatch(p, /Paddle/)
    }
  }
  assert.match(refund, /does not limit your legal rights/)
})
