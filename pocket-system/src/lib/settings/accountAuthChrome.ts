/** Visible login chrome from public-config. One factor, one form. */

import type { OauthProviderId } from '../cloud/oauthTransport.ts'

export type AccountLoginFactor = 'invite' | 'invite_sms' | 'sms' | 'email'

export type AccountAuthChrome = {
  defaultMethod: 'phone' | 'password'
  allowPhone: boolean
  allowPassword: boolean
  /** Always false: login and register share one factor, so there is no second method. */
  allowMethodSwitch: boolean
  canRegister: boolean
  showAgeGate: boolean
  requiresInvite: boolean
  requiresSms: boolean
  allowGoogle: boolean
  allowApple: boolean
}

export function resolveAccountAuthChrome(cfg: {
  loginFactor?: AccountLoginFactor | null
  publicRegister?: boolean
  /** When false, hide self-register / treat seats as full. Default true if omitted. */
  registrationOpen?: boolean
  requiresInvite?: boolean
  requiresSms?: boolean
  inviteRedeem?: boolean
  oauthProviders?: readonly OauthProviderId[]
  googleClientId?: string
  /** iOS / macOS shells that can complete the system Apple sheet. */
  nativeApple?: boolean
}): AccountAuthChrome {
  const factor = cfg.loginFactor ?? null
  const seatsOpen = cfg.registrationOpen !== false
  const canRegister = cfg.publicRegister === true && seatsOpen
  if (
    factor !== 'email' &&
    factor !== 'invite' &&
    factor !== 'invite_sms' &&
    factor !== 'sms'
  ) {
    return {
      defaultMethod: 'phone',
      allowPhone: false,
      allowPassword: false,
      allowMethodSwitch: false,
      canRegister: false,
      showAgeGate: false,
      requiresInvite: false,
      requiresSms: false,
      allowGoogle: false,
      allowApple: false,
    }
  }
  const providers = factor === 'email' ? cfg.oauthProviders ?? [] : []
  const allowGoogle =
    providers.includes('google') && Boolean(cfg.googleClientId?.trim())
  const allowApple = providers.includes('apple') && cfg.nativeApple === true
  if (factor === 'email') {
    return {
      defaultMethod: 'password',
      allowPhone: false,
      allowPassword: true,
      allowMethodSwitch: false,
      canRegister,
      showAgeGate: canRegister,
      requiresInvite: false,
      requiresSms: false,
      allowGoogle,
      allowApple,
    }
  }
  return {
    defaultMethod: 'phone',
    allowPhone: true,
    allowPassword: false,
    allowMethodSwitch: false,
    canRegister: false,
    showAgeGate: false,
    requiresInvite:
      cfg.requiresInvite === true || cfg.inviteRedeem === true,
    requiresSms: cfg.requiresSms === true,
    allowGoogle: false,
    allowApple: false,
  }
}
