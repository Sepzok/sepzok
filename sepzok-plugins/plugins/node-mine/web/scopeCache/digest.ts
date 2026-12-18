/** FNV-1a 64-bit hex of a storage bag (sorted keys). */
export function storageBagDigest(bag: Record<string, string>): string {
  const keys = Object.keys(bag).sort()
  let h = 0xcbf29ce484222325n
  const prime = 0x100000001b3n
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      h ^= BigInt(s.charCodeAt(i))
      h = (h * prime) & 0xffffffffffffffffn
    }
    h ^= 0n
    h = (h * prime) & 0xffffffffffffffffn
  }
  for (const k of keys) {
    mix('K')
    mix(k)
    mix('V')
    mix(bag[k] ?? '')
  }
  return h.toString(16).padStart(16, '0')
}
