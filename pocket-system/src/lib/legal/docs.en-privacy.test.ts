import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  requireAssemblyRoot,
  resolveAssemblyRoot,
} from '../../../packages/plugin-tools/assembly-root.mjs'
import { loadAllPlugins } from '../../../packages/plugin-tools/plugin-roots.mjs'

const openRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')

const assemblySkip = resolveAssemblyRoot()
  ? false
  : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout (commercial plugin ids come from its capability map).'

const legalRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public/legal')
const publicRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public')
const intlChannelsRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../external-channel-fixture/channels',
)

function readIntlChannel(name: string) {
  return JSON.parse(
    readFileSync(join(intlChannelsRoot, name), 'utf8'),
  ) as { plugins?: string[] }
}

/** Overseas checkout billing plugin (Paddle), from the assembly plugin catalog provides list. */
function overseasBillingPluginId(assemblyRoot: string): string {
  for (const row of loadAllPlugins({ openRoot, assemblyRoot }).values()) {
    const caps = row.provides ?? []
    if (caps.some((cap) => cap.includes('.iap') || cap.includes('.store'))) return row.id
  }
  throw new Error('assembly checkout missing overseas billing plugin')
}

describe('English privacy pack completeness', () => {
  const privacy = readFileSync(join(legalRoot, 'en/privacy-policy.html'), 'utf8')
  const personalList = readFileSync(join(legalRoot, 'en/personal-info-list.html'), 'utf8')
  const sharing = readFileSync(join(legalRoot, 'en/third-party-sharing.html'), 'utf8')
  const children = readFileSync(join(legalRoot, 'en/children-privacy.html'), 'utf8')

  it('children statement states 16-plus and guardian rights', () => {
    assert.match(children, /Children.s Privacy Statement/)
    assert.match(children, /2026-10-23/)
    assert.match(children, /16 or older/)
    assert.match(children, /not specifically directed at children under 16/)
    assert.match(privacy, /not specifically directed at children under 16/)
    assert.match(children, /contact@sepzok\.com/)
    assert.match(privacy, /\/legal\/en\/children-privacy\.html/)
  })

  it('privacy policy includes required section headings', () => {
    for (const title of [
      'Summary',
      'Visiting our websites',
      'Children',
      'AI disclosure',
      'Retention',
      'Security',
      'Complaints',
    ]) {
      assert.match(privacy, new RegExp(`<h2[^>]*>[^<]*${title}`))
    }
  })

  it('states California response timing in 45-day terms', () => {
    assert.match(privacy, /45 days/)
  })

  it('omits maintainer-only draft copy', () => {
    const maintainer =
      /产品说明稿|上线前可由法务|实质变更须提升版本|replace before launch|legal review placeholder/i
    for (const page of [privacy, personalList, sharing]) {
      assert.doesNotMatch(page, maintainer)
    }
  })

  it('lists microphone permission only when the intl store channel ships speech-capture', () => {
    const store = readIntlChannel('android-intl-store.json')
    const hasSpeech = (store.plugins || []).includes('speech-capture')
    if (hasSpeech) {
      assert.match(personalList, /RECORD_AUDIO/)
    } else {
      assert.doesNotMatch(personalList, /RECORD_AUDIO/)
    }
  })

  it('lists Paddle in sharing only when an intl channel ships the overseas checkout billing plugin', { skip: assemblySkip }, () => {
    const iapPlugin = overseasBillingPluginId(requireAssemblyRoot())
    const sideload = readIntlChannel('android-intl-sideload.json')
    const store = readIntlChannel('android-intl-store.json')
    const plugins = new Set([
      ...(sideload.plugins || []),
      ...(store.plugins || []),
    ])
    const shipsPaddleCheckout = plugins.has(iapPlugin)
    if (shipsPaddleCheckout) {
      assert.match(sharing, /Paddle/)
    } else {
      assert.doesNotMatch(sharing, /Paddle/)
    }
  })

  it('root-path legal links resolve under public/', () => {
    const hrefRe = /href="(\/[^"#?]+)"/g
    for (const page of [privacy, personalList, sharing, children]) {
      let match: RegExpExecArray | null
      while ((match = hrefRe.exec(page)) !== null) {
        const href = match[1]
        if (href.startsWith('http')) continue
        const target = join(publicRoot, href.replace(/^\//, ''))
        readFileSync(target)
      }
    }
  })
})