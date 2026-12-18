/**
 * Fill process.env from POCKET_CLOUD_ROOT/.env when that directory is set.
 * BYOK / live e2e must not depend on this repo's .env model keys.
 */
const { existsSync, readFileSync } = require('node:fs')
const { join, resolve } = require('node:path')

function isPocketCloudRoot(dir) {
  return (
    existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'content'))
  )
}

function resolveCloudRoot() {
  const env = String(process.env.POCKET_CLOUD_ROOT || '').trim()
  if (!env) return null
  const resolved = resolve(env)
  return isPocketCloudRoot(resolved) ? resolved : null
}

function loadFile(filePath) {
  try {
    const text = readFileSync(filePath, 'utf8')
    for (const line of text.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq < 0) continue
      const key = trimmed.slice(0, eq).trim()
      let val = trimmed.slice(eq + 1).trim()
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1)
      }
      if (!process.env[key]) process.env[key] = val
    }
  } catch {
    /* optional */
  }
}

/** @param {string} [_fromFile] kept so existing callers can pass their own path */
function loadCloudLlmEnvSync(_fromFile) {
  const cloudRoot = resolveCloudRoot()
  if (cloudRoot) loadFile(join(cloudRoot, '.env'))
}

/**
 * Map CLOUD_LLM_* into POCKET_E2E_BYOK_* (fill-only) for create-*-byok flows.
 */
function applyCloudLlmToByokEnv() {
  loadCloudLlmEnvSync(__filename)
  if (!process.env.POCKET_E2E_BYOK_KEY && process.env.CLOUD_LLM_API_KEY) {
    process.env.POCKET_E2E_BYOK_KEY = process.env.CLOUD_LLM_API_KEY
  }
  if (!process.env.POCKET_E2E_BYOK_BASE && process.env.CLOUD_LLM_BASE_URL) {
    process.env.POCKET_E2E_BYOK_BASE = process.env.CLOUD_LLM_BASE_URL
  }
  if (!process.env.POCKET_E2E_BYOK_MODEL && process.env.CLOUD_LLM_MODEL) {
    process.env.POCKET_E2E_BYOK_MODEL = process.env.CLOUD_LLM_MODEL
  }
  // Legacy alias used by older docs / shells
  if (!process.env.VITE_OPENAI_API_KEY && process.env.CLOUD_LLM_API_KEY) {
    process.env.VITE_OPENAI_API_KEY = process.env.CLOUD_LLM_API_KEY
  }
  if (!process.env.VITE_OPENAI_API_BASE && process.env.CLOUD_LLM_BASE_URL) {
    process.env.VITE_OPENAI_API_BASE = process.env.CLOUD_LLM_BASE_URL
  }
  if (!process.env.VITE_OPENAI_MODEL && process.env.CLOUD_LLM_MODEL) {
    process.env.VITE_OPENAI_MODEL = process.env.CLOUD_LLM_MODEL
  }
}

function byokKeyPresent() {
  applyCloudLlmToByokEnv()
  return Boolean(
    String(
      process.env.POCKET_E2E_BYOK_KEY ||
        process.env.CLOUD_LLM_API_KEY ||
        process.env.VITE_OPENAI_API_KEY ||
        '',
    ).trim(),
  )
}

module.exports = {
  loadCloudLlmEnvSync,
  applyCloudLlmToByokEnv,
  byokKeyPresent,
}
