// No provider identity is assigned to a community build.
// Export functions that require a provider code check it when invoked.
const PROVIDER_CODE_PATTERN = /^[0-9A-Za-z]{27}$/

export function resolveAigcProviderCodeForBake(env = process.env) {
  const raw = String(env.VITE_AIGC_PROVIDER_CODE || '').trim()
  if (!raw) return ''
  const code = raw
  if (!PROVIDER_CODE_PATTERN.test(code)) {
    throw new Error(
      `VITE_AIGC_PROVIDER_CODE 必须是 27 位字母数字（GB 45438 ContentProducer）`,
    )
  }
  return code
}
