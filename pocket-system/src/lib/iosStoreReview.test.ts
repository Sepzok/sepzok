import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')
const readAccountPage = () =>
  [
    read('src/components/online-settings/OnlineAccountPage.tsx'),
    read('src/components/online-settings/AccountSignedInPanel.tsx'),
    read('src/components/online-settings/AccountAuthFooter.tsx'),
  ].join('\n')

/** Read the full expression after `const <name> =` (handles continuation lines). */
function readExpression(source: string, name: string): string | null {
  const marker = `const ${name} =`
  const start = source.indexOf(marker)
  if (start < 0) return null
  let quote: string | null = null
  let depth = 0
  let text = ''
  for (let i = start + marker.length; i < source.length; i += 1) {
    const ch = source[i]
    if (quote) {
      text += ch
      if (ch === quote && source[i - 1] !== '\\') quote = null
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch
      text += ch
      continue
    }
    if (ch === '(' || ch === '[' || ch === '{') depth += 1
    if (ch === ')' || ch === ']' || ch === '}') depth -= 1
    if (ch === '\n' && depth === 0) {
      const trimmed = text.trim()
      if (trimmed === '' || /[&|?:+\-*/=,]$/.test(trimmed)) {
        text += ch
        continue
      }
      break
    }
    text += ch
  }
  const expression = text.trim()
  return expression || null
}

/** Read the guard of the Button block that contains the given label. */
function readButtonGuard(source: string, label: string): string | null {
  const at = source.indexOf(label)
  if (at < 0) return null
  const before = source.slice(0, at)
  const guard = /\{\s*([^{}\n]+?)\s*\?\s*\(/g
  let match: RegExpExecArray | null
  let last: RegExpExecArray | null = null
  while ((match = guard.exec(before)) !== null) last = match
  if (!last) return null
  const block = before.slice(last.index)
  if (!block.includes('<Button') || block.includes('</Button>')) return null
  return last[1].trim()
}

/**
 * On the native Apple shell (includes the 境外 iOS 商店包): Google and Apple render
 * together, and Apple renders only when the account service offers it.
 */
function oauthButtonsMatchOnIosStore(source: string): boolean {
  const expressions = {
    appleAvailable: readExpression(source, 'appleAvailable'),
    googleShown: readExpression(source, 'googleShown'),
    googleReserved: readExpression(source, 'googleReserved'),
    appleShown: readExpression(source, 'appleShown'),
    appleReserved: readExpression(source, 'appleReserved'),
  }
  const googleGuard = readButtonGuard(
    source,
    "t('settings.cloud.account.google')",
  )
  const appleGuard = readButtonGuard(
    source,
    "t('settings.cloud.account.apple')",
  )
  if (
    !googleGuard ||
    !appleGuard ||
    Object.values(expressions).some((value) => value === null)
  ) {
    return false
  }
  const evaluate = (
    expression: string,
    env: Record<string, unknown>,
  ): unknown => {
    const names = Object.keys(env)
    try {
      const run = new Function(
        ...names,
        `return (${expression})`,
      ) as (...args: unknown[]) => unknown
      return run(...names.map((name) => env[name]))
    } catch {
      return undefined
    }
  }
  for (const profile of ['cloud', 'selfhost']) {
    for (const effectiveAuthMethod of ['password', 'phone']) {
      for (const allowGoogle of [false, true]) {
        for (const allowApple of [false, true]) {
          for (const oauthGoogleKnown of [null, false, true]) {
            for (const oauthAppleKnown of [null, false, true]) {
              for (const nativeAppleShell of [true, false]) {
                const env: Record<string, unknown> = {
                  profile,
                  effectiveAuthMethod,
                  authChrome: { allowGoogle, allowApple },
                  oauthGoogleKnown,
                  oauthAppleKnown,
                  nativeAppleShell,
                }
                for (const [name, expression] of Object.entries(expressions)) {
                  if (!expression) return false
                  const value = evaluate(expression, env)
                  if (value === undefined) return false
                  env[name] = value
                }
                const google = evaluate(googleGuard, env)
                const apple = evaluate(appleGuard, env)
                if (typeof google !== 'boolean' || typeof apple !== 'boolean') {
                  return false
                }
                if (nativeAppleShell && google && !apple) return false
                if (!nativeAppleShell && apple) return false
                // Once the service says Apple is off, neither button nor placeholder renders.
                const appleOff = oauthAppleKnown === false && !allowApple
                if (nativeAppleShell && appleOff && apple) return false
                if (nativeAppleShell && appleOff && google) return false
              }
            }
          }
        }
      }
    }
  }
  return true
}

/** 审核清单：iOS 商店档的静态合同，改到下列任一项都应先看内部 iOS 商店清单。 */
describe('iOS store review checklist', () => {
  it('kernel Info.plist keeps only core album-add privacy; channel builds merge the rest', () => {
    const plist = read('apps/ios-shell/Sepzok/Info.plist')
    const keys = [...plist.matchAll(/<key>(NS\w+UsageDescription)<\/key>/g)].map(
      (m) => m[1],
    )
    assert.deepEqual(keys, ['NSPhotoLibraryAddUsageDescription'])
    assert.equal(plist.includes('NSBonjourServices'), false)
    const channelPlist = read(
      'apps/ios-shell/Generated/channels/ios-oss-x-sideload-Info.plist',
    )
    assert.ok(channelPlist.includes('NSLocalNetworkUsageDescription'))
    assert.ok(channelPlist.includes('NSBonjourServices'))
    for (const m of channelPlist.matchAll(/<key>NS\w+UsageDescription<\/key>\s*<string>([^<]+)<\/string>/g)) {
      assert.ok(m[1].trim().length > 20, 'usage string must explain the purpose')
    }
  })

  it('privacy manifest is shipped next to the plist', () => {
    assert.ok(existsSync(join(root, 'apps/ios-shell/Sepzok/PrivacyInfo.xcprivacy')))
  })

  it('web checkout is not offered on the iOS store tier', () => {
    const account = readAccountPage()
    assert.match(account, /externalCheckoutAccountRowsVisible/)
    const gate = read('src/lib/billing/externalCheckout.ts')
    assert.match(gate, /function externalCheckoutAccountRowsVisible/)
    assert.match(gate, /return false/)
  })

  it('the account purchase row is gated, and the kernel store module stays closed', () => {
    const account = readAccountPage()
    assert.equal(account.includes('storeCheckout'), false)
    assert.match(account, /inAppStoreSubscribeVisible/)
    const gate = read('src/lib/billing/storeCheckout.ts')
    assert.match(gate, /function storeCheckoutAvailable/)
    assert.match(gate, /function storeSubscribeVisible/)
    assert.match(gate, /return false/)
  })

  it('account deletion stays reachable from the account page', () => {
    assert.match(readAccountPage(), /cloudDeleteAccount/)
  })

  it('iOS store package shows Sign in with Apple whenever Google sign-in shows', () => {
    const account = readAccountPage()
    assert.equal(oauthButtonsMatchOnIosStore(account), true)

    const withoutAppleButton = account.replace(
      /\{appleShown \|\| appleReserved \? \([\s\S]*?\) : null\}/,
      '',
    )
    assert.notEqual(withoutAppleButton, account)
    assert.equal(oauthButtonsMatchOnIosStore(withoutAppleButton), false)

    const googleWithoutApple = account.replace(
      '(!nativeAppleShell || appleAvailable)',
      'true',
    )
    assert.notEqual(googleWithoutApple, account)
    assert.equal(oauthButtonsMatchOnIosStore(googleWithoutApple), false)

    const deadAppleButton = account.replace(
      "effectiveAuthMethod === 'password' &&\n    appleAvailable",
      "effectiveAuthMethod === 'password' &&\n    (appleAvailable || authChrome.allowGoogle)",
    )
    assert.notEqual(deadAppleButton, account)
    assert.equal(oauthButtonsMatchOnIosStore(deadAppleButton), false)
  })

  it('locales never promise an unreleased store listing', () => {
    const dir = join(root, 'src/lib/i18n/locales')
    for (const lang of readdirSync(dir)) {
      for (const f of readdirSync(join(dir, lang))) {
        if (!f.endsWith('.ts')) continue
        assert.ok(
          !/即将上架|已支持 App Store|Coming soon to the App Store/.test(
            readFileSync(join(dir, lang, f), 'utf8'),
          ),
          `${lang}/${f}`,
        )
      }
    }
  })
})
