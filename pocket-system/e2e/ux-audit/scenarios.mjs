// @ts-check
import { readFileSync } from 'node:fs'
import { assemblyPrivatePath } from '../../scripts/lib/assembly-private.mjs'

/**
 * @param {string} [filePath]
 */
export function loadScenarios(
  filePath = assemblyPrivatePath('e2e/ux-audit/scenarios.json'),
) {
  const raw = JSON.parse(readFileSync(filePath, 'utf8'))
  validateScenarios(raw)
  return raw
}

/**
 * @param {any} raw
 */
export function validateScenarios(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('scenarios: root must be object')
  if (!Array.isArray(raw.scenarios) || raw.scenarios.length === 0) {
    throw new Error('scenarios: scenarios[] required')
  }
  const ids = new Set()
  for (const s of raw.scenarios) {
    if (!s || typeof s.id !== 'string' || !s.id.trim()) {
      throw new Error('scenarios: each scenario needs id')
    }
    if (ids.has(s.id)) throw new Error(`scenarios: duplicate id ${s.id}`)
    ids.add(s.id)
    if (s.surface !== 'host' && s.surface !== 'marketing') {
      throw new Error(`scenarios: ${s.id} surface must be host|marketing`)
    }
    if (typeof s.goal !== 'string' || !s.goal.trim()) {
      throw new Error(`scenarios: ${s.id} needs goal`)
    }
    if (!s.viewport || typeof s.viewport.width !== 'number') {
      throw new Error(`scenarios: ${s.id} needs viewport`)
    }
    if (!s.successProbe || typeof s.successProbe.type !== 'string') {
      throw new Error(`scenarios: ${s.id} needs successProbe.type`)
    }
    if (s.navContract != null) {
      const nc = s.navContract
      if (!nc || typeof nc !== 'object') {
        throw new Error(`scenarios: ${s.id} navContract must be object`)
      }
      if (typeof nc.opContractId !== 'string' || !nc.opContractId.trim()) {
        throw new Error(`scenarios: ${s.id} navContract.opContractId required (steps live in op-surface.json)`)
      }
      if (nc.guides != null) {
        throw new Error(`scenarios: ${s.id} navContract.guides is not allowed; edit op-surface.json`)
      }
    }
    if (s.softHints != null) {
      if (!Array.isArray(s.softHints) || s.softHints.some((h) => typeof h !== 'string')) {
        throw new Error(`scenarios: ${s.id} softHints must be string[]`)
      }
    }
  }
  const hosts = raw.scenarios.filter((s) => s.surface === 'host' && s.expectStatus !== 'blocked')
  const mkt = raw.scenarios.filter((s) => s.surface === 'marketing')
  if (hosts.length < 3) throw new Error('scenarios: need at least 3 host scenarios')
  if (mkt.length < 1) throw new Error('scenarios: need at least 1 marketing scenario')
  const neg = raw.scenarios.find((s) => s.expectStatus === 'blocked')
  if (!neg) throw new Error('scenarios: need one expectStatus=blocked negative (iframe)')
  return true
}
