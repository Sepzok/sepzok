/**
 * Denylist load and line scan used by both the private export check and the
 * open channel-document generator. The rule file stays private; this module
 * only reads it when a full tree is present.
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { matchesGlob } from './glob-dot.mjs'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const ALLOW_DISPOSITIONS = new Set(['move-private', 'delete', 'stay'])

export function isAllowGlobLegal(glob) {
  if (typeof glob !== 'string' || !glob.trim()) return false
  if (glob === '*' || glob === '**' || glob === '**/*') return false
  if (glob.includes('**')) return false
  if (glob.startsWith('src/lib/cloud') || glob.startsWith('src/lib/billing')) return false
  return true
}

/** Reject a missing reason, an unknown disposition, or a glob that would hide new files. */
export function validateAllow(allow) {
  const errors = []
  for (const entry of allow ?? []) {
    const label = entry?.glob || '(missing glob)'
    if (!isAllowGlobLegal(entry?.glob)) errors.push(`${label}: glob is empty, contains **, or covers commercial bridge code`)
    if (typeof entry?.reason !== 'string' || !entry.reason.trim()) errors.push(`${label}: reason is required`)
    if (!ALLOW_DISPOSITIONS.has(entry?.disposition)) errors.push(`${label}: disposition must be move-private, delete, or stay`)
    if (entry?.disposition === 'stay') {
      if (!Array.isArray(entry.exempt) || entry.exempt.length === 0) {
        errors.push(`${label}: stay needs exempt rules`)
      } else {
        for (const item of entry.exempt) {
          if (typeof item?.rule !== 'string' || !item.rule.trim()) errors.push(`${label}: exempt rule is required`)
          if (typeof item?.pattern !== 'string' || !item.pattern.trim()) errors.push(`${label}: exempt pattern is required`)
        }
      }
    } else if (entry?.exempt != null) {
      errors.push(`${label}: exempt is only valid on stay`)
    }
  }
  return errors
}

/** Reject a license allowlist entry that does not name the package and the reason. */
export function validateLicenseAllow(entries) {
  const errors = []
  const names = new Set()
  for (const entry of entries ?? []) {
    const name = typeof entry?.name === 'string' ? entry.name.trim() : ''
    if (!name) errors.push('licenseAllow name is required')
    else if (names.has(name)) errors.push(`${name}: duplicate licenseAllow name`)
    else names.add(name)
    if (typeof entry?.reason !== 'string' || !entry.reason.trim()) {
      errors.push(`${name || '(missing name)'}: reason is required`)
    }
  }
  return errors
}

export function denylistPath(root = ROOT) {
  return join(root, 'oss/denylist.json')
}

export function loadDenylist(root = ROOT) {
  const raw = JSON.parse(readFileSync(denylistPath(root), 'utf8'))
  const allow = (raw.allow ?? []).map((entry) => {
    if (entry?.disposition !== 'stay') return entry
    return {
      ...entry,
      exempt: (entry.exempt ?? []).map((item) => ({ ...item, re: new RegExp(item.pattern) })),
    }
  })
  const allowErrors = validateAllow(raw.allow ?? [])
  if (allowErrors.length) throw new Error(`denylist allow: ${allowErrors.join('; ')}`)
  const licenseErrors = validateLicenseAllow(raw.licenseAllow ?? [])
  if (licenseErrors.length) throw new Error(`denylist licenseAllow: ${licenseErrors.join('; ')}`)
  return {
    paths: raw.paths ?? [],
    text: (raw.text ?? []).map((r) => ({
      id: r.id,
      pattern: r.pattern,
      re: new RegExp(r.pattern, r.flags ?? 'i'),
      allowFiles: r.allowFiles ?? [],
      scanSkipped: r.scanSkipped === true,
    })),
    textSkip: raw.textSkip ?? [],
    allow,
    licenseAllow: raw.licenseAllow ?? [],
  }
}

function lineExempt(line, ruleId, exemptions) {
  return exemptions.some((item) => item.rule === ruleId && item.re.test(line))
}

export function scanText(rel, text, deny, exemptions = []) {
  const findings = []
  const lines = text.split('\n')
  for (const rule of deny.text) {
    if (rule.allowFiles.some((g) => matchesGlob(rel, g))) continue
    for (let i = 0; i < lines.length; i += 1) {
      if (!rule.re.test(lines[i])) continue
      if (lineExempt(lines[i], rule.id, exemptions)) continue
      findings.push({ file: rel, line: i + 1, rule: rule.id })
      break
    }
  }
  return findings
}
