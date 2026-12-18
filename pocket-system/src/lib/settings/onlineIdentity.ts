export function onlineIdentityCanSignIn(input: {
  cloudBuild: boolean
  profile: string
}): boolean {
  return input.cloudBuild && input.profile !== 'offline'
}

export function onlineIdentityTitle(
  accountEmail: string | undefined,
  hasToken: boolean,
  labels: { signedIn: string; signedOut: string; local: string },
  canSignIn: boolean,
): string {
  const email = accountEmail?.trim()
  if (email) return email
  if (hasToken) return labels.signedIn
  return canSignIn ? labels.signedOut : labels.local
}

export function onlineIdentityShowLogin(input: {
  cloudBuild: boolean
  profile: string
  signedIn: boolean
}): boolean {
  return onlineIdentityCanSignIn(input) && !input.signedIn
}
