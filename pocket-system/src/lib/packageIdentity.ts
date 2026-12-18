export const DEFAULT_PACKAGE_VERSION = '1.0.0'

export function derivedUserPackageKey(appId: string): string {
  return `sepzok.user.${appId.trim()}`
}
