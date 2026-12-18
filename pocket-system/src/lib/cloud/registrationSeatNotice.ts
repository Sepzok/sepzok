/** Which public-registration notice to show. null keeps the login form quiet. */

export type RegistrationSeatNotice = 'full' | 'closed' | null

export function registrationSeatNotice(input: {
  registrationOpen?: boolean
  maxUsers?: number
  accountCloudAvailable?: boolean
}): RegistrationSeatNotice {
  if (input.accountCloudAvailable === false) return null
  if (input.registrationOpen !== false) return null
  if (input.maxUsers === 0) return 'closed'
  return 'full'
}
