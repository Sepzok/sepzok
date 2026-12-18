import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const supabase = readFileSync(new URL('./supabase.ts', import.meta.url), 'utf8')
const auth = readFileSync(new URL('../auth.ts', import.meta.url), 'utf8')
const account = [
  readFileSync(new URL('../../../components/online-settings/OnlineAccountPage.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('../../../components/online-settings/AccountSignedInPanel.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('../../../components/online-settings/AccountAuthFooter.tsx', import.meta.url), 'utf8'),
].join('\n')

describe('supabase email OTP', () => {
  it('sends with signInWithOtp and verifies with type email', () => {
    assert.match(supabase, /cloudSendEmailCode/)
    assert.match(supabase, /signInWithOtp\(\{/)
    assert.match(supabase, /shouldCreateUser:\s*options\?\.allowCreate === true/)
    assert.match(supabase, /cloudLoginWithEmailOtp/)
    assert.match(supabase, /cloudRegisterWithEmailOtp/)
    assert.match(
      supabase,
      /verifyOtp\(\{[\s\S]*type:\s*'email'/,
    )
    assert.match(supabase, /updateUser\(\{[\s\S]*password:\s*input\.password/)
  })

  it('exposes send and verify through auth.ts for supabase only', () => {
    assert.match(auth, /export async function cloudSendEmailCode/)
    assert.match(auth, /export async function cloudLoginWithEmailOtp/)
    assert.match(auth, /export async function cloudRegisterWithEmailOtp/)
    assert.match(auth, /export async function cloudSendEmailResetCode/)
    assert.match(auth, /export async function cloudResetPasswordWithEmailOtp/)
    assert.match(
      auth,
      /cloudSendEmailCode[\s\S]*getCloudProvider\(\) !== 'supabase'/,
    )
    assert.match(
      auth,
      /cloudSendEmailResetCode[\s\S]*getCloudProvider\(\) !== 'supabase'/,
    )
  })

  it('wires the email code row on the account password form', () => {
    assert.match(account, /requiresEmailCode/)
    assert.match(account, /settings\.cloud\.account\.emailCode/)
    assert.match(account, /cloudSendEmailCode/)
    assert.match(account, /cloudLoginWithEmailOtp/)
    assert.match(account, /cloudRegisterWithEmailOtp/)
    assert.match(account, /needEmailCode/)
    assert.match(
      account,
      /requiresEmailCode\s*\?\s*await cloudLoginWithEmailOtp/,
    )
    assert.match(
      account,
      /requiresEmailCode\s*\?\s*await cloudRegisterWithEmailOtp/,
    )
  })

  it('uses recovery OTP for email password reset, not login OTP', () => {
    assert.match(supabase, /cloudSendEmailResetCode/)
    assert.match(supabase, /resetPasswordForEmail\(/)
    assert.match(supabase, /cloudResetPasswordWithEmailOtp/)
    assert.match(
      supabase,
      /verifyOtp\(\{[\s\S]*type:\s*'recovery'/,
    )
    assert.doesNotMatch(
      supabase,
      /cloudSendEmailResetCode[\s\S]*signInWithOtp/,
    )
    assert.match(account, /AccountEmailForgotPanel/)
    assert.match(account, /AccountEmailSecurity/)
    assert.match(account, /settings\.cloud\.account\.forgotPassword/)
    assert.match(account, /passwordPane === 'forgot'/)
  })
})
