import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { it } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..', '..')

function source(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8')
}

it('the silent update check waits for legal consent', () => {
  const hook = source('src/lib/appUpdate/useAppUpdateAutoCheck.ts')
  // Nothing leaves the device for updates before consent.
  assert.match(hook, /if \(!hasLegalAccepted\(\)\) return/)
  // Consent can also arrive later (settings / login confirm): re-arm on it.
  assert.match(hook, /subscribeLegalConsentChanged/)
  assert.match(hook, /if \(hasLegalAccepted\(\)\) setConsentTick/)
})

it('accepting the pack notifies listeners', () => {
  const profile = source('src/lib/cloud/serviceProfile.ts')
  assert.match(profile, /notifyLegalConsentChanged\(\)/)
})

it('the ask sheet folds when the app leaves home', () => {
  const app = source('src/App.tsx')
  assert.match(
    app,
    /if \(view === 'home' \|\| view === 'scene'\) return[\s\S]*?publishHostChatSheet\(false\)/,
  )
})

it('the ask sheet folds when home enters manage mode', () => {
  const app = source('src/App.tsx')
  // 管理应用 stays on view 'home', so it needs its own trigger.
  assert.match(app, /subscribeHomeManage/)
  assert.match(
    app,
    /if \(!homeManageOn\) return[\s\S]*?publishHostChatSheet\(false\)/,
  )
})
