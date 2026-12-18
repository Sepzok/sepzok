import { createHash, randomBytes } from 'node:crypto'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  defaultGatewayConfig,
  ensureBuiltinConnections,
  renameOfficialConnectionIds,
  renameOfficialCredentials,
} from './defaults.mjs'
import { resolveOneWayHomeDir } from '../../scripts/lib/sepzok-data-dir.mjs'

export function resolveGatewayDir(home = homedir()) {
  return resolveOneWayHomeDir(home, ['.sepzap', 'gateway'], ['.pocket', 'gateway'])
}

export const GATEWAY_DIR = resolveGatewayDir()
export const CONFIG_PATH = join(GATEWAY_DIR, 'config.json')
export const CREDENTIALS_PATH = join(GATEWAY_DIR, 'credentials.json')
export const SESSION_PATH = join(GATEWAY_DIR, 'session.json')
export const AUDIT_PATH = join(GATEWAY_DIR, 'audit.jsonl')

export async function ensureGatewayDir() {
  await mkdir(GATEWAY_DIR, { recursive: true, mode: 0o700 })
  await chmod(GATEWAY_DIR, 0o700)
}

async function writeCredentialsText(text) {
  await ensureGatewayDir()
  await writeFile(CREDENTIALS_PATH, text, { encoding: 'utf8', mode: 0o600 })
  await chmod(CREDENTIALS_PATH, 0o600)
}

export async function loadConfig() {
  await ensureGatewayDir()
  try {
    const raw = await readFile(CONFIG_PATH, 'utf8')
    const parsed = JSON.parse(raw)
    const config = {
      port: Number(parsed.port) || 18402,
      connections: Array.isArray(parsed.connections) ? parsed.connections : [],
      grants: Array.isArray(parsed.grants) ? parsed.grants : [],
    }
    const renamed = renameOfficialConnectionIds(config)
    ensureBuiltinConnections(config)
    if (renamed) {
      await writeFile(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, 'utf8')
    }
    return config
  } catch {
    const config = defaultGatewayConfig()
    await writeFile(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, 'utf8')
    return structuredClone(config)
  }
}

export async function saveConfig(config) {
  await ensureGatewayDir()
  await writeFile(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, 'utf8')
}

export async function loadCredentials() {
  await ensureGatewayDir()
  try {
    const raw = await readFile(CREDENTIALS_PATH, 'utf8')
    const parsed = JSON.parse(raw)
    const rawCreds = parsed && typeof parsed === 'object' ? parsed : {}
    const { creds, changed } = renameOfficialCredentials(rawCreds)
    if (changed) {
      await writeCredentialsText(`${JSON.stringify(creds, null, 2)}\n`)
    }
    return creds
  } catch {
    await writeCredentialsText('{}\n')
    return {}
  }
}

export async function saveCredentials(creds) {
  await writeCredentialsText(`${JSON.stringify(creds, null, 2)}\n`)
}

export async function loadOrCreateSessionSecret() {
  await ensureGatewayDir()
  try {
    const raw = await readFile(SESSION_PATH, 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed?.hostSessionSecret && typeof parsed.hostSessionSecret === 'string') {
      await chmod(SESSION_PATH, 0o600)
      return parsed.hostSessionSecret
    }
  } catch {
    // fall through
  }
  const hostSessionSecret = randomBytes(32).toString('hex')
  await writeFile(
    SESSION_PATH,
    `${JSON.stringify({ hostSessionSecret, createdAt: new Date().toISOString() }, null, 2)}\n`,
    { encoding: 'utf8', mode: 0o600 },
  )
  await chmod(SESSION_PATH, 0o600)
  return hostSessionSecret
}

export function hashArgs(args) {
  const payload = typeof args === 'string' ? args : JSON.stringify(args ?? {})
  return createHash('sha256').update(payload).digest('hex')
}
