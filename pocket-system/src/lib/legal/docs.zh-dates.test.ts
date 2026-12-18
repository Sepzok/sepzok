import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LEGAL_DOCS_VERSION } from './docs.ts'

// App store privacy checkers look for labelled 更新日期 / 生效日期 at the start or end of the text;
// a bare 「版本 YYYY-MM-DD」 is not recognised.
const legalRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public/legal/zh-CN')

function zhDate(version: string): string {
  const m = version.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  assert.ok(m, `LEGAL_DOCS_VERSION must be YYYY-MM-DD, got ${version}`)
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`
}

function paragraphs(html: string): string[] {
  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/)
  assert.ok(body, 'missing <body>')
  return [...body[1].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((p) => p[1])
}

describe('zh-CN legal docs carry labelled update and effective dates', () => {
  // The Dec 15 privacy revision did not republish these three documents.
  const versions = new Map([
    ['children-privacy.html', '2026-12-11'],
    ['refund-policy.html', '2026-12-11'],
    ['user-agreement.html', '2026-12-11'],
  ])
  const files = readdirSync(legalRoot).filter((f) => f.endsWith('.html'))

  it('covers every zh-CN legal page', () => {
    assert.ok(files.includes('privacy-policy.html'))
    assert.ok(files.length >= 6)
  })

  for (const file of files) {
    it(`${file}: dates at the start and at the end`, () => {
      const date = zhDate(versions.get(file) ?? LEGAL_DOCS_VERSION)
      const labels = [`更新日期：${date}`, `生效日期：${date}`]
      const html = readFileSync(join(legalRoot, file), 'utf8')
      const ps = paragraphs(html)
      assert.ok(ps.length >= 2, `${file} has too few paragraphs`)
      for (const label of labels) {
        assert.ok(ps[0].includes(label), `${file} first paragraph lacks 「${label}」`)
        assert.ok(ps[ps.length - 1].includes(label), `${file} last paragraph lacks 「${label}」`)
      }
      assert.doesNotMatch(html, /版本 \d{4}-\d{2}-\d{2}/, `${file} still uses the bare version line`)
    })
  }
})
