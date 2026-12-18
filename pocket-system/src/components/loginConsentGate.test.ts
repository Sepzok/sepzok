import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { cueLegalConsentRow, LoginConsentGate } from './loginConsentGate.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

describe('login consent gate', () => {
  it('does not run login when the agreement is unchecked', () => {
    const gate = new LoginConsentGate(false)
    let calls = 0
    const result = gate.request(() => {
      calls += 1
    }, true)
    assert.equal(result, 'prompted')
    assert.equal(gate.phase, 'prompt')
    assert.equal(calls, 0)
  })

  it('cancel leaves the login uncalled', () => {
    const gate = new LoginConsentGate(false)
    let calls = 0
    gate.request(() => {
      calls += 1
    }, true)
    gate.cancel()
    assert.equal(gate.phase, 'idle')
    assert.equal(calls, 0)
    gate.agree(() => {
      throw new Error('cancel must not persist')
    })
    assert.equal(calls, 0)
  })

  it('agree checks the agreement once and runs login once', () => {
    const gate = new LoginConsentGate(false)
    let calls = 0
    let persisted = 0
    let sawAccepted = false
    gate.request(() => {
      sawAccepted = gate.accepted && persisted === 1
      calls += 1
    }, true)
    gate.agree(() => {
      persisted += 1
    })
    gate.agree(() => {
      persisted += 1
    })
    assert.equal(persisted, 1)
    assert.equal(calls, 1)
    assert.equal(sawAccepted, true)
    assert.equal(gate.accepted, true)
    assert.equal(gate.phase, 'idle')
  })

  it('keeps only the latest pending login', () => {
    const gate = new LoginConsentGate(false)
    const ran: string[] = []
    gate.request(() => ran.push('a'), true)
    gate.request(() => ran.push('b'), true)
    gate.agree(() => undefined)
    assert.deepEqual(ran, ['b'])
  })

  it('runs immediately when already accepted or consent is not required', () => {
    const accepted = new LoginConsentGate(true)
    let acceptedCalls = 0
    assert.equal(
      accepted.request(() => {
        acceptedCalls += 1
      }, true),
      'ran',
    )
    assert.equal(accepted.phase, 'idle')
    assert.equal(acceptedCalls, 1)

    const optional = new LoginConsentGate(false)
    let optionalCalls = 0
    assert.equal(
      optional.request(() => {
        optionalCalls += 1
      }, false),
      'ran',
    )
    assert.equal(optionalCalls, 1)
    assert.equal(optional.phase, 'idle')
  })

  it('scrolls and focuses the row, and replays motion only when asked', () => {
    const events: string[] = []
    const row = {
      classList: { add: (name: string) => events.push(`class:${name}`) },
      scrollIntoView: (options?: ScrollIntoViewOptions) => {
        events.push(`scroll:${options?.behavior}`)
      },
      querySelector: () => ({
        focus: (options?: FocusOptions) => {
          events.push(`focus:${String(options?.preventScroll)}`)
        },
      }),
      style: { animation: 'keep' },
      getBoundingClientRect: () => {
        events.push('rect')
        return {} as DOMRect
      },
    }
    cueLegalConsentRow(row as unknown as HTMLElement, true, true)
    assert.deepEqual(events, ['class:is-attention', 'scroll:auto', 'focus:true'])
    assert.equal(row.style.animation, 'keep')

    events.length = 0
    cueLegalConsentRow(row as unknown as HTMLElement, false, true)
    assert.deepEqual(events, [
      'class:is-attention',
      'scroll:smooth',
      'focus:true',
      'rect',
    ])
    assert.equal(row.style.animation, '')
  })
})

describe('login consent wiring', () => {
  const account = [
  read('src/components/online-settings/OnlineAccountPage.tsx'),
  read('src/components/online-settings/AccountSignedInPanel.tsx'),
  read('src/components/online-settings/AccountAuthFooter.tsx'),
].join('\n')
  const router = read('src/app/AppRouter.tsx')
  const invite = read('src/views/InviteGateView.tsx')
  const dialog = read('src/components/LoginConsentDialog.tsx')
  const legal = read('src/components/LegalConsentRow.tsx')
  const css = read('src/styles/settings-auth.css')

  it('keeps the account form and pending sign-in mounted under the agreement reader', () => {
    assert.doesNotMatch(account, /onNavigate\('legal-doc'/)
    assert.match(account, /<AccountContent\b[^>]*openLegalDoc=\{setDocId\}[^>]*\/>\s*<LegalDocViewer/)
    assert.match(account, /<LegalDocViewer docId=\{docId\} onClose=\{\(\) => setDocId\(null\)\}/)
    for (const component of ['AccountSignedInPanel', 'LegalConsentRow', 'LoginConsentDialog']) {
      const start = account.indexOf(`<${component}`)
      assert.ok(start >= 0, component)
      const tag = account.slice(start, account.indexOf('/>', start))
      assert.match(tag, /onOpen(?:Legal)?Doc=\{openLegalDoc\}/, component)
    }
  })

  it('sends every official sign-in through the same gate before the request', () => {
    for (const marker of [
      'void runFusionLogin()',
      "void runAuth('login')",
      "void runAuth('register')",
      "void runOAuth('google')",
      "void runOAuth('apple')",
      'phoneSubmitRef.current()',
    ]) {
      const at = account.indexOf(marker)
      assert.ok(at >= 0, marker)
      assert.match(account.slice(Math.max(0, at - 1200), at), /consentGate\.request\(/, marker)
    }
    assert.equal(account.split('void runFusionLogin()').length - 1, 1)
    assert.doesNotMatch(account, /settings\.online\.legal\.needAccept/)
    assert.doesNotMatch(account, /if \(!legalOk\)/)
    assert.match(account, /<LoginConsentDialog/)
    assert.match(
      account,
      /shouldClearLoginBusyAfterAttempt\(sessionNavigationStarted\)[\s\S]*setBusy\(false\)/,
    )
    assert.match(account, /commitSessionNavigationAfterLogin\(\)/)
    assert.match(
      account,
      /loadingLabel=\{[\s\S]*chrome\.inviteGate\.redeeming/,
    )
  })

  it('gates invite-gate sign-in the same way', () => {
    assert.match(invite, /consentGate\.request\(runFusionLogin, legalRequired\)/)
    assert.match(invite, /data-state=\{busy \? 'loading' : undefined\}/)
    assert.match(invite, /aria-busy=\{busy \? true : undefined\}/)
    assert.match(invite, /consentGate\.request\(submitSms, legalRequired\)/)
    const nativeAt = invite.indexOf('onNativeLogin({')
    assert.ok(nativeAt >= 0)
    assert.match(invite.slice(Math.max(0, nativeAt - 220), nativeAt), /const runFusionLogin/)
    const defAt = invite.indexOf('const submitSms')
    const uses = [...invite.matchAll(/submitSms/g)].map((match) => match.index ?? 0)
    assert.equal(uses.length, 3)
    for (const at of uses) {
      if (at > defAt && at < defAt + 'const submitSms'.length) continue
      assert.match(invite.slice(Math.max(0, at - 80), at), /consentGate\.request\(/)
    }
  })

  it('starts unchecked on sign-in, even with a persisted acceptance', () => {
    assert.doesNotMatch(account, /useState\(\(\) => hasLegalAccepted\(\)\)/)
    assert.match(account, /loadCachedCloudAccount\(\)\) \|\| Boolean\(getCloudSessionToken\(\)\)/)
    assert.match(router, /if \(view === 'invite'\) setInviteLegalOk\(false\)/)
    assert.match(invite, /legalChecked = false/)
  })

  it('keeps every legal document reachable from the row and the sheet', () => {
    assert.match(legal, /LEGAL_CONSENT_DOCS\.map/)
    assert.match(dialog, /<LegalDocLinks/)
    assert.match(legal, /<LegalDocLinks/)
    assert.doesNotMatch(dialog, /experience\.consentHint/)
    assert.match(dialog, /role="dialog"/)
    assert.match(dialog, /aria-modal="true"/)
    assert.match(dialog, /<HostModalBackdrop/)
    assert.doesNotMatch(dialog, /addEventListener\('keydown'/)
    assert.match(css, /\.login-consent-actions \.btn\s*\{[^}]*min-height:\s*44px/)
    assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/)
    assert.match(css, /\.login-consent-sheet\s*\{[^}]*background-color:\s*var\(--glass-decision-bg\)/)
    assert.doesNotMatch(css, /\.login-consent-sheet\s*\{[^}]*backdrop-filter/)
    assert.doesNotMatch(css, /\.login-consent-sheet\s*\{[^}]*#fff|background:\s*(?:#fff|white)\b/)
  })
})
