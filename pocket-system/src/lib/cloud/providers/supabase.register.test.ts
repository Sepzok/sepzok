import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CloudApiError } from '../commercial-core.ts'
import {
  clearCloudLocalState,
  getCloudRefreshToken,
  getCloudSessionToken,
} from '../prefs.ts'
import { registerWithSignUp, isReviewAddress, cloudSendEmailCode, cloudRegisterWithEmailOtp, cloudSendEmailResetCode, cloudResetPasswordWithEmailOtp } from './supabase.ts'

const here = dirname(fileURLToPath(import.meta.url))

function installMemoryStorage(): void {
  const memory = new Map<string, string>()
  const store = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

describe('supabase email register', () => {
  it('stores the signUp session and loads the account', async () => {
    installMemoryStorage()
    clearCloudLocalState()
    const account = await registerWithSignUp(
      async () => ({
        error: null,
        session: { access_token: 'access-1', refresh_token: 'refresh-1' },
      }),
      'ada@example.com',
      'secret-secret',
      async () => ({ id: 'u1', email: 'ada@example.com' }) as never,
    )
    assert.equal(account.email, 'ada@example.com')
    assert.equal(getCloudSessionToken(), 'access-1')
    assert.equal(getCloudRefreshToken(), 'refresh-1')
    clearCloudLocalState()
  })

  it('fails when signUp returns no session', async () => {
    await assert.rejects(
      () =>
        registerWithSignUp(
          async () => ({ error: null, session: null }),
          'ada@example.com',
          'secret-secret',
          async () => {
            throw new Error('fetchMe should not run')
          },
        ),
      (err: unknown) => {
        assert.ok(err instanceof CloudApiError)
        assert.equal(err.code, 'register_failed')
        return true
      },
    )
  })

  it('cloudLogin stores refresh_token like register', () => {
    const provider = readFileSync(join(here, 'supabase.ts'), 'utf8')
    assert.match(
      provider,
      /setCloudSessionToken\(data\.session\.access_token\)[\s\S]*?setCloudRefreshToken\(data\.session\.refresh_token\)/,
    )
    assert.match(provider, /export async function cloudLogin/)
  })

  it('registers through the supabase provider, not the selfhosted route', () => {
    const auth = readFileSync(join(here, '../auth.ts'), 'utf8')
    const core = readFileSync(join(here, '../commercial-core.ts'), 'utf8')
    const page = [
      readFileSync(join(here, '../../../components/online-settings/OnlineAccountPage.tsx'), 'utf8'),
      readFileSync(join(here, '../../../components/online-settings/AccountSignedInPanel.tsx'), 'utf8'),
      readFileSync(join(here, '../../../components/online-settings/AccountAuthFooter.tsx'), 'utf8'),
    ].join('\n')
    assert.match(auth, /authProvider\(\)\.cloudRegister\(email, password\)/)
    assert.doesNotMatch(auth, /honoProvider\.cloudRegister/)
    assert.match(core, /provider === 'selfhosted' \|\| provider === 'supabase'/)
    assert.match(
      page,
      /requiresEmailCode =\s*profile !== 'selfhost' && getCloudProvider\(\) === 'supabase'/,
    )
    assert.match(page, /settings\.cloud\.account\.age16/)
    assert.match(page, /showAgeGate: showAgeConsent,\s*age16,/)
    assert.match(
      page,
      /mode === 'register'\s*\? requiresEmailCode\s*\? await cloudRegisterWithEmailOtp\(\{[^}]*attestAge16: authChrome\.showAgeGate && age16,[^}]*\}\)\s*: await cloudRegister\(/,
    )
    const provider = readFileSync(join(here, 'supabase.ts'), 'utf8')
    assert.match(provider, /age16:\s*true/)
  })
})

describe('store review email', () => {
  it('keeps personal and internal addresses on the dynamic OTP path', async () => {
    for (const email of ['test@sepzok.com', 'a@example.com', 'a@review.sepzok.com.example']) {
      assert.equal(isReviewAddress(email), false)
    }
    const email = ' Play@review.sepzok.com '
    assert.equal(isReviewAddress(email), true)
    await cloudSendEmailCode(email)
    const input = { email, password: 'unused', code: '019234', attestAge16: true }
    for (const attempt of [cloudRegisterWithEmailOtp(input), cloudSendEmailResetCode(email), cloudResetPasswordWithEmailOtp(input)]) {
      await assert.rejects(attempt, (err: unknown) => err instanceof CloudApiError && err.status === 403)
    }
  })
})
