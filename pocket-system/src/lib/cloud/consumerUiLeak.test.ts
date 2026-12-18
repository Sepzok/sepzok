import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { CATALOGS } from '../i18n/catalog.ts'
import { interpolate } from '../i18n/interpolate.ts'
import type { Locale } from '../i18n/types.ts'

const CONSUMER_UI = [
  new URL('../../components/online-settings/OnlineAccountPage.tsx', import.meta.url),
  new URL('../../components/online-settings/AccountSignedInPanel.tsx', import.meta.url),
  new URL('../../components/online-settings/AccountAuthFooter.tsx', import.meta.url),
  new URL('../../components/online-settings/OnlineConnectionPage.tsx', import.meta.url),
  new URL('../../components/online-settings/hubs.tsx', import.meta.url),
  new URL('../../views/InviteGateView.tsx', import.meta.url),
]

/** Keys that land on login / account / ordinary errors — not developer-hub. */
function isConsumerCopyKey(key: string): boolean {
  if (key.startsWith('settings.hostPlugin.')) return false
  if (key.startsWith('settings.developer')) return false
  if (key.startsWith('settings.shellDebug')) return false
  if (key.startsWith('settings.harness')) return false
  if (key.startsWith('help.')) return false
  if (key.startsWith('settings.cloud.')) return true
  if (key.startsWith('errors.cloud.')) return true
  return (
    key === 'settings.ai.official.hint' ||
    key === 'settings.ai.err.localBuildNoOfficial' ||
    key === 'settings.official.localBuild' ||
    key === 'errors.gateway.connectFailed' ||
    key === 'errors.gateway.syncMissingCloudApiBase'
  )
}

const FORBIDDEN_COPY =
  /VITE_|L0\/L1|\bL0\b|\bL1\b|docs\/CLOUD|docs\/LOCAL|tcloudbase|线上目的地|Online destination|CloudBase|Supabase Dashboard|accessToken|npm run gateway|\{base\}|\{baseUrl\}/i

const FORBIDDEN_UI_SOURCE =
  /privacy\.destination|service\.destination|VITE_CLOUD_API_BASE|tcloudbase\.com|线上目的地/

describe('consumer UI does not leak cloud internals', () => {
  it('login / account / connection pages do not render baked API roots', () => {
    for (const url of CONSUMER_UI) {
      const src = readFileSync(url, 'utf8')
      assert.doesNotMatch(src, FORBIDDEN_UI_SOURCE, url.pathname)
    }
  })

  it('connection page does not render a baked API root', () => {
    const src = readFileSync(CONSUMER_UI[1], 'utf8')
    assert.doesNotMatch(src, /apiBase/)
  })

  it('developer-hub plugin copy may still name internals', () => {
    assert.match(
      CATALOGS.en['settings.hostPlugin.cloudOfficial.summary'] || '',
      /CloudBase/,
    )
  })

  it('consumer settings and cloud errors omit env names, docs paths, and destination URLs', () => {
    for (const locale of ['zh-CN', 'en'] as Locale[]) {
      for (const [key, value] of Object.entries(CATALOGS[locale])) {
        if (!isConsumerCopyKey(key)) continue
        assert.doesNotMatch(value, FORBIDDEN_COPY, `${locale} ${key}`)
      }
    }
  })

  it('connect-failed copy drops the API root even if a base is passed', () => {
    const sample = 'https://api.example.test'
    for (const locale of ['zh-CN', 'en'] as Locale[]) {
      const raw = CATALOGS[locale]['errors.cloud.connectFailed']
      const withLocal = CATALOGS[locale]['errors.cloud.connectFailedWithLocalOk']
      assert.ok(raw)
      assert.ok(withLocal)
      assert.equal(interpolate(raw, { base: sample }).includes(sample), false)
      const localText = interpolate(withLocal, { base: sample })
      assert.equal(localText.includes(sample), false)
      assert.doesNotMatch(localText, /L0/)
    }
  })
})
