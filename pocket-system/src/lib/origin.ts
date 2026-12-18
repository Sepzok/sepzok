/** URL origin helpers. Leaf module — no UI / i18n imports. */

export function originOf(url: string): string {
  try {
    return new URL(url).origin
  } catch {
    return ''
  }
}

export function isSameOrigin(a: string, b: string): boolean {
  const oa = originOf(a)
  const ob = originOf(b)
  return Boolean(oa && ob && oa === ob)
}
