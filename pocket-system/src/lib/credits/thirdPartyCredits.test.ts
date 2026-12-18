import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  allCreditWorkUrls,
  THIRD_PARTY_CREDITS,
} from './thirdPartyCredits.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')

describe('third-party credits', () => {
  it('records every commercial media source with a NOTICE', () => {
    const ids = THIRD_PARTY_CREDITS.map((c) => c.id)
    assert.ok(ids.includes('polyhaven'))
    for (const credit of THIRD_PARTY_CREDITS) {
      assert.equal(credit.license, 'CC0-1.0')
      assert.ok(existsSync(join(ROOT, credit.notice)), credit.notice)
      const notice = readFileSync(join(ROOT, credit.notice), 'utf8')
      assert.match(notice, /CC0/)
      assert.ok(credit.works.length > 0, credit.id)
      assert.ok(
        notice.includes(credit.siteLabel) || notice.includes(credit.site),
        credit.notice,
      )
      for (const work of credit.works) {
        assert.ok(work.url.startsWith('https://'), work.url)
      }
    }
  })

  it('keeps CREDITS.md in sync with the catalog', () => {
    const md = readFileSync(join(ROOT, 'CREDITS.md'), 'utf8')
    assert.match(md, /致谢|Acknowledgments/)
    for (const url of allCreditWorkUrls()) {
      assert.ok(md.includes(url), url)
    }
  })
})
