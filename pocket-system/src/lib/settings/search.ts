/** Keep CJK compounds intact and accept API Key, api-key, and full-width input. */
export function normalizeSettingsQuery(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, ' ').trim()
}

export function settingsMatches(fields: readonly string[], normalizedQuery: string): boolean {
  const text = normalizeSettingsQuery(fields.join(' '))
  return normalizedQuery.split(' ').every((word) => text.includes(word))
}
