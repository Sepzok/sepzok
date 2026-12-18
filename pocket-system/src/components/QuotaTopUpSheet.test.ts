import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  isCurrentTopUpPlan,
  topUpSectionOrder,
} from '../../plugins/points-quota/web/lib/points/topUpPanel.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const sheet = readFileSync(
  new URL('../../plugins/points-quota/web/components/QuotaTopUpSheet.tsx', import.meta.url),
  'utf8',
)
const css = readStyleBundle(new URL('../styles/shell-nav.css', import.meta.url))

function pointsSheetCss(): string {
  const start = css.indexOf('/* Points sheet.')
  const end = css.indexOf('/* safe-area-exempt: .help-docs-layer')
  assert.ok(start >= 0 && end > start)
  return css.slice(start, end)
}

describe('QuotaTopUpSheet', () => {
  it('orders sections from panel.primary and still opens subscribe from the sheet', () => {
    assert.match(sheet, /topUpSectionOrder\(panel\.primary\)/)
    assert.match(sheet, /openSubscribe\(\)/)
    assert.equal(sheet.includes('youthModeEnabled'), false)
    assert.doesNotMatch(sheet, /flex-direction:\s*column-reverse/)
    assert.doesNotMatch(sheet, /\border:\s*-?\d/)
    assert.equal(sheet.includes('Paddle'), false)
    assert.equal(sheet.includes('WeChat'), false)
    assert.equal(sheet.includes('微信'), false)
    assert.doesNotMatch(sheet, /[¥$]\d/)
    assert.deepEqual(topUpSectionOrder('subscribe'), ['subscribe', 'ads'])
    assert.deepEqual(topUpSectionOrder('ads'), ['ads', 'subscribe'])
    assert.notDeepEqual(topUpSectionOrder(null), ['subscribe', 'ads'])
  })

  it('renders the read-failed sentence in one place', () => {
    assert.equal(sheet.match(/className="quota-topup-error"/g)?.length, 1)
    assert.equal(
      sheet.match(/reward\.refreshed != null && reward\.refreshed\.account === null/g)?.length,
      1,
    )
    assert.equal(sheet.match(/<p>\{t\('studio\.points\.readFailed'\)\}<\/p>/g)?.length ?? 0, 0)
  })

  it('treats a dead session as login, not readFailed', () => {
    assert.match(sheet, /resolveQuotaSheetAuth/)
    assert.match(sheet, /isQuotaSheetUnauthorized/)
    assert.match(sheet, /studio\.points\.sessionExpired/)
    assert.match(sheet, /sheetAuth === 'guest' \|\| sheetAuth === 'expired'/)
    assert.match(sheet, /if \(auth !== 'live' \|\| !me\)/)
    assert.match(sheet, /useState<QuotaSheetAuth \| null>\(null\)/)
  })

  it('records the readFailed cause instead of swallowing it', () => {
    assert.match(sheet, /recordAndKeepMessage\(err, t\('studio\.points\.readFailed'\)/)
    assert.match(sheet, /tags:\s*\['points',\s*'quota-sheet'\]/)
    assert.match(sheet, /uiMessage:\s*t\('studio\.points\.readFailed'\)/)
  })

  it('highlights only the account plan row', () => {
    assert.match(sheet, /isCurrentTopUpPlan\(plan, p\.id\)/)
    assert.match(sheet, /studio\.points\.currentPlan/)
    assert.match(sheet, /quota-topup-plan is-current/)
    assert.match(sheet, /data-topup-section="subscribe"/)
    assert.match(sheet, /quota-topup-renew/)
    assert.equal(isCurrentTopUpPlan('pro', 'pro'), true)
    assert.equal(isCurrentTopUpPlan('free', 'starter'), false)
    assert.equal(isCurrentTopUpPlan('Pro', 'pro'), false)
    assert.equal(isCurrentTopUpPlan(null, 'advanced'), false)
  })

  it('gives action buttons a shared slot instead of shrinking to the label', () => {
    const block = pointsSheetCss()
    const actions = block.match(/\.quota-topup-actions \{[^}]+\}/)
    const btn = block.match(/\.quota-topup-actions > \.btn \{[^}]+\}/)
    assert.ok(actions)
    assert.ok(btn)
    assert.match(sheet, /className="quota-topup-actions"/)
    assert.match(actions[0], /display:\s*flex/)
    assert.match(actions[0], /align-items:\s*stretch/)
    assert.match(actions[0], /inline-size:\s*100%/)
    assert.match(btn[0], /flex:\s*1 1 0/)
    assert.match(btn[0], /min-inline-size:\s*0/)
    assert.match(btn[0], /min-block-size:\s*var\(--touch\)/)
    assert.doesNotMatch(btn[0], /fit-content|max-content/)
    assert.doesNotMatch(block, /#fff(?:fff)?\b|:has\(|color-mix|backdrop-filter|@container|container-type/i)
    assert.match(block, /var\(--glass-control-bg\)/)
    assert.match(block, /var\(--glass-control-border\)/)
    assert.match(block, /var\(--glass-radius-seg\)/)
    assert.doesNotMatch(block, /--depth-well-fill|--edge-line-soft/)
    assert.match(block, /var\(--color-accent\)/)
    assert.match(css, /\.modal-backdrop \{[^}]*--safe-top/)
    assert.match(css, /\.modal-backdrop \{[^}]*--safe-bottom/)
  })
})

describe('async dialog layout', () => {
  it('reserves the subscription frame and rows until the initial request settles', () => {
    assert.match(sheet, /initialPending, setInitialPending\] = useState\(true\)/)
    assert.match(sheet, /finally \{[^}]*request === revision.current\) setInitialPending\(false\)/)
    assert.match(sheet, /initialPending \? \([\s\S]*?quota-topup-placeholder[\s\S]*?Object.keys\(PLAN_KEYS\)/)
    for (const name of ['quota-topup-modal', 'store-picker']) {
      assert.match(css, new RegExp('\\.modal\\.' + name + ' \\{[^}]*height: min\\('))
    }
    assert.match(css, /\.store-picker \.store-products \{[^}]*grid-template-rows: minmax\(0, 1fr\) auto/)
    assert.match(css, /\.store-catalog \{[^}]*overflow: auto/)
  })
})
