/**
 * Scan a pack-template APK for publisher tokens.
 * Allowed only: window.sepzok / sepzok.<api>, the experimental host package, hosted hostnames.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadPlayerRuntimePackage } from './player-attribution-rewrite.mjs'

const TOKENS = [
  { name: 'sepzok', re: /sepzok/gi },
  { name: 'sepzap', re: /sepzap/gi },
  { name: 'zaoget', re: /zaoget/gi },
  { name: 'suizao', re: /suizao/gi },
  { name: '随造', re: /随造/g },
  { name: '造格', re: /造格/g },
]

function covers(text, start, end, needle) {
  let from = 0
  while (from <= text.length) {
    const i = text.indexOf(needle, from)
    if (i < 0) return false
    if (i <= start && i + needle.length >= end) return true
    from = i + 1
  }
  return false
}

export function attributionHitAllowed(text, start, end, tokenName, spec = loadPlayerRuntimePackage()) {
  if (tokenName !== 'sepzok' && tokenName !== 'zaoget') return false
  if (covers(text, start, end, String(spec.hostSharePackage))) return true
  for (const host of spec.hostedHosts || []) {
    if (covers(text, start, end, host)) return true
  }
  if (tokenName !== 'sepzok') return false
  const pre = text.slice(Math.max(0, start - 7), start)
  if (pre.endsWith('window.')) return true
  const prev = start > 0 ? text[start - 1] : ''
  const rest = text.slice(end)
  if (!/[.\w]/.test(prev) && /^\.(?!com\b)[A-Za-z_]/.test(rest)) return true
  if (!/[.\w]/.test(prev) && /^-(?!update\b|store\b)[A-Za-z0-9-]+/.test(rest)) {
    return true
  }
  if (prev === '.' && /^\.json\b/.test(rest)) return true
  return false
}

export function findAttributionHits(label, buf, { utf16 = false, spec } = {}) {
  const views = [buf.toString('utf8')]
  if (utf16) views.push(buf.toString('utf16le'))
  const hits = []
  for (const text of views) {
    for (const token of TOKENS) {
      token.re.lastIndex = 0
      let match
      while ((match = token.re.exec(text))) {
        const start = match.index
        const end = start + match[0].length
        if (attributionHitAllowed(text, start, end, token.name, spec)) continue
        const sample = text.slice(Math.max(0, start - 24), Math.min(text.length, end + 24))
        hits.push(`${label}: ${token.name} in ${JSON.stringify(sample)}`)
        if (hits.length > 20) return hits
      }
    }
  }
  return hits
}

function wantsUtf16(name) {
  const lower = name.toLowerCase()
  return (
    lower.endsWith('androidmanifest.xml') ||
    lower.endsWith('.xml') ||
    lower === 'resources.arsc' ||
    lower.endsWith('.arsc')
  )
}

export function scanApkAttribution(apkPath) {
  const dir = mkdtempSync(join(tmpdir(), 'pack-template-clean-'))
  try {
    execFileSync('unzip', ['-o', '-q', apkPath, '-d', dir], { stdio: 'pipe' })
    const names = execFileSync('unzip', ['-Z1', apkPath], { encoding: 'utf8' })
      .split('\n')
      .map((row) => row.trim())
      .filter(Boolean)
    const hits = []
    for (const name of names) {
      hits.push(...findAttributionHits(`entry ${name}`, Buffer.from(name)))
      if (name.endsWith('/')) continue
      let buf
      try {
        buf = readFileSync(join(dir, name))
      } catch {
        continue
      }
      const lower = name.toLowerCase()
      const textish =
        /\.(xml|html|js|mjs|css|svg|json|txt|map)$/i.test(lower) ||
        lower.includes('androidmanifest') ||
        lower.endsWith('.dex') ||
        lower.endsWith('.arsc')
      if (!textish) continue
      hits.push(
        ...findAttributionHits(name, buf, { utf16: wantsUtf16(name) }),
      )
      if (hits.length > 30) break
    }
    return hits
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
