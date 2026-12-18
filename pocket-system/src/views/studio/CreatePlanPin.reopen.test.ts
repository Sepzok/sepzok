import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pin = readFileSync(join(here, 'CreatePlanPin.tsx'), 'utf8')

describe('plan page reopened on an earlier plan', () => {
  it('holds auto start only when manual open is pending at mount', () => {
    assert.match(pin, /isManualCreatePageOpenPending\(\)/)
    assert.match(
      pin,
      /useState<number \| null>\(\(\) => \{[\s\S]*isManualCreatePageOpenPending\(\)[\s\S]*hasUsableCreatePlan\(plan\)/,
    )
  })

  it('does not hold auto start on system showcase reveal at mount', () => {
    assert.match(
      pin,
      /if \(!isManualCreatePageOpenPending\(\)\) return null/,
    )
    assert.doesNotMatch(
      pin,
      /useState<number \| null>\(\(\) =>\s*hasUsableCreatePlan\(plan\) &&\s*!isCreatePlanConfirmed\(plan\)/,
    )
  })

  it('still skips auto start while a reopen hold latch is active', () => {
    assert.match(pin, /if \(autoHeldRevision === revision && autoStart\) return/)
  })

  it('fires auto-start from setTimeout when wait expires, not from waitTick alone', () => {
    assert.match(pin, /CREATE_PLAN_AUTO_START_WAIT_MS/)
    assert.match(pin, /window\.setTimeout/)
    assert.match(pin, /Sole path that fires host confirm/)
    assert.match(pin, /onHoldAutoStartWait/)
    assert.match(pin, /setAutoStartWaitStartedAtMs\(Date\.now\(\)\)/)
    assert.doesNotMatch(
      pin,
      /if \(!isCreatePlanAutoStartWaitComplete\(autoStartWaitStartedAtMs\)\) return/,
    )
  })

  it('keeps 稍等 as a countdown reset, distinct from 取消 hold-to-manual', () => {
    const holdFn = pin.slice(
      pin.indexOf('const holdAutoStartWait'),
      pin.indexOf('useEffect', pin.indexOf('const holdAutoStartWait')),
    )
    const cancelFn = pin.slice(
      pin.indexOf('const cancelAutoStartWait'),
      pin.indexOf('const holdAutoStartWait'),
    )
    assert.match(holdFn, /setAutoStartWaitStartedAtMs\(Date\.now\(\)\)/)
    assert.doesNotMatch(holdFn, /setAutoHeldRevision/)
    assert.match(cancelFn, /setAutoStartWaitStartedAtMs\(null\)/)
    assert.match(cancelFn, /setAutoHeldRevision\(revision\)/)
  })
})