/**
 * Android web sync reads one channel document.
 * The channel id is VITE_CHANNEL_ID. A missing or unknown id fails.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHANNEL_ID_ENV } from '../../packages/plugin-tools/channel-ids.mjs'
import { channelSurface } from '../../packages/plugin-tools/channel-fields.mjs'
import { resolveAssemblyRoot } from '../../packages/plugin-tools/assembly-root.mjs'
import { pluginRoots } from '../../packages/plugin-tools/plugin-roots.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const CHANNEL_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function channelCloudKind(region) {
  if (region === 'oss' || region === 'oss-x') return 'oss'
  if (region === 'intl') return 'intl'
  if (region === 'cn') return 'cn'
  throw new Error(`channel region ${region} has no android sync recipe`)
}

export function loadChannelDocument(openRoot, channelId, assemblyRoot = resolveAssemblyRoot(openRoot)) {
  const id = String(channelId || '').trim()
  if (!id) throw new Error(`channel sync requires ${CHANNEL_ID_ENV}`)
  if (!CHANNEL_ID_RE.test(id)) throw new Error(`channel sync channel id is not a channel id: ${id}`)
  /** @type {{ path: string, real: string }[]} */
  const hits = []
  const consider = (path) => {
    if (!existsSync(path)) return
    let real = path
    try {
      real = realpathSync(path)
    } catch {
      real = path
    }
    if (hits.some((row) => row.real === real)) return
    hits.push({ path, real })
  }
  consider(join(openRoot, 'channels', `${id}.json`))
  if (assemblyRoot) consider(join(assemblyRoot, 'channels', `${id}.json`))
  const roots = pluginRoots({ openRoot, assemblyRoot: assemblyRoot ?? null })
  for (const row of roots) {
    if (row.role !== 'external') continue
    consider(join(row.path, 'channels', `${id}.json`))
  }
  if (hits.length !== 1) {
    throw new Error(
      hits.length === 0
        ? `channel sync has no channel ${id}`
        : `channel sync channel ${id} is declared ${hits.length} times`,
    )
  }
  const doc = JSON.parse(readFileSync(hits[0].path, 'utf8'))
  if (!doc || doc.id !== id) throw new Error(`${hits[0].path} is not channel ${id}`)
  return doc
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`
}

export function channelSyncEnv(channel) {
  const region = String(channel.region || '').trim()
  if (!region) throw new Error(`${channel.id} has no region`)
  const surface = channelSurface(channel)
  const applicationId = channel.applicationId == null ? '' : String(channel.applicationId)
  const updateHost = channel.build && typeof channel.build.updateHost === 'string' ? channel.build.updateHost : ''
  return {
    CHANNEL_ID: String(channel.id || ''),
    CHANNEL_REGION: region,
    CHANNEL_PLATFORM: String(channel.platform || ''),
    CHANNEL_CLOUD: channelCloudKind(region),
    VITE_CLOUD_REGION: surface.cloudRegion,
    VITE_CLOUD_PROVIDER: surface.cloudProvider,
    CHANNEL_PREFER_OFFICIAL: surface.preferOfficial,
    CHANNEL_APPLICATION_ID: applicationId,
    CHANNEL_UPDATE_PREFIX: typeof channel.updatePrefix === 'string' ? channel.updatePrefix : '',
    CHANNEL_UPDATE_HOST: updateHost,
  }
}

export function channelSyncShell(openRoot, channelId, assemblyRoot) {
  const channel = loadChannelDocument(openRoot, channelId, assemblyRoot)
  const env = channelSyncEnv(channel)
  return [
    ...Object.entries(env).map(([name, value]) => `export ${name}=${shellQuote(value)}`),
    '',
  ].join('\n')
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) {
  if (process.argv[2] !== '--shell' || !process.argv[3]) {
    console.error(`usage: android-channel-sync.mjs --shell <${CHANNEL_ID_ENV}>`)
    process.exit(2)
  }
  try {
    process.stdout.write(channelSyncShell(ROOT, process.argv[3]))
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(2)
  }
}
