import { randomBytes, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const IDENTITY_FILE = 'identity.json'
const FORBIDDEN_TOKEN = 'host-token'

/**
 * @param {string} dataRoot
 * @returns {{ anonymous_id: string, owner_token: string }}
 */
export function loadOrCreateIdentity(dataRoot) {
  const file = path.join(dataRoot, IDENTITY_FILE)
  if (fs.existsSync(file)) {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    const anonymous_id = String(raw.anonymous_id || '').trim()
    const owner_token = String(raw.owner_token || '').trim()
    if (!anonymous_id || !owner_token || owner_token === FORBIDDEN_TOKEN) {
      throw new Error('identity.json 无效或 token 为 host-token')
    }
    return { anonymous_id, owner_token }
  }
  const identity = {
    anonymous_id: `anon_${randomUUID().replace(/-/g, '')}`,
    owner_token: `saas_${randomBytes(16).toString('hex')}`,
  }
  fs.mkdirSync(dataRoot, { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(identity, null, 2)}\n`, 'utf8')
  return identity
}

export function identityPath(dataRoot) {
  return path.join(dataRoot, IDENTITY_FILE)
}

export { FORBIDDEN_TOKEN }
