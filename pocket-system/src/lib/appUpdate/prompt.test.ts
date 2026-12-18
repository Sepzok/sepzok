import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  dismissAppUpdatePrompt,
  getAppUpdatePrompt,
  showAppUpdatePrompt,
  subscribeAppUpdatePrompt,
} from './prompt.ts'
import type { AppUpdateCheckResult } from './types.ts'

function sampleResult(
  updateAvailable: boolean,
): AppUpdateCheckResult {
  return {
    updateAvailable,
    localVersionCode: 1,
    versionCode: updateAvailable ? 2 : 1,
    versionName: updateAvailable ? '1.0.1' : '1.0.0',
    apkUrl: 'https://example.com/app.apk',
    sha256: 'a'.repeat(64),
    force: false,
    notes: 'notes',
    publishedAt: '',
    phase: updateAvailable ? 'update_available' : 'up_to_date',
  }
}

describe('appUpdate prompt', () => {
  it('show / dismiss notifies subscribers', () => {
    dismissAppUpdatePrompt()
    const seen: Array<string | null> = []
    const unsub = subscribeAppUpdatePrompt((p) => {
      seen.push(p ? p.kind : null)
    })
    showAppUpdatePrompt({
      kind: 'available',
      result: sampleResult(true),
    })
    assert.equal(getAppUpdatePrompt()?.kind, 'available')
    showAppUpdatePrompt({
      kind: 'upToDate',
      result: sampleResult(false),
    })
    assert.equal(getAppUpdatePrompt()?.kind, 'upToDate')
    dismissAppUpdatePrompt()
    assert.equal(getAppUpdatePrompt(), null)
    unsub()
    assert.deepEqual(seen, [null, 'available', 'upToDate', null])
  })
})
