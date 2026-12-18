/**
 * Web build for one Apple channel. Pass the channel id; this script does not pick one.
 *
 *   node scripts/build-apple-web.mjs ios <ios-channel>
 *   npm run build:macos -- <macos-channel>
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from '../packages/plugin-tools/assembly-root.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

export function resolveAppleWebChannel(platform, channel, manifest) {
  const id = String(channel || '').trim()
  if (!id) return { error: `pass the channel (VITE_CHANNEL_ID): npm run build:${platform} -- <${platform}-channel>` }
  const row = (manifest.channels || []).find((item) => item.id === id)
  if (!row || row.platform !== platform) {
    return { error: `${id} is not a ${platform} channel in apple-assemble.json` }
  }
  return { channel: id }
}

function run(bin, args, env) {
  const result = spawnSync(bin, args, { stdio: 'inherit', cwd: root, env })
  if (result.status) process.exit(result.status === null ? 1 : result.status)
}

function loadAppleManifest() {
  const open = JSON.parse(readFileSync(join(root, 'apps/ios-shell/Generated/apple-assemble.json'), 'utf8'))
  const assembly = resolveAssemblyRoot(root)
  const extraPath = assembly ? join(assembly, 'generated/apple/apple-assemble.json') : ''
  const extra = extraPath && existsSync(extraPath) ? JSON.parse(readFileSync(extraPath, 'utf8')) : { channels: [] }
  return { channels: [...(open.channels || []), ...(extra.channels || [])] }
}

function main() {
  const platform = process.argv[2]
  if (platform !== 'ios' && platform !== 'macos') {
    console.error('usage: build-apple-web.mjs <ios|macos> <channel>')
    process.exit(2)
  }
  const manifest = loadAppleManifest()
  const resolved = resolveAppleWebChannel(platform, process.argv[3], manifest)
  if (resolved.error) {
    console.error(resolved.error)
    process.exit(2)
  }
  if (platform === 'macos') {
    writeFileSync(
      join(root, 'apps/macos-store/Generated/active-channel.txt'),
      `${resolved.channel}\n`,
    )
  }
  const env = { ...process.env, VITE_CHANNEL_ID: resolved.channel }
  run(join(root, 'node_modules/.bin/tsc'), ['-b', '--pretty', 'false'], env)
  run(join(root, 'node_modules/.bin/vite'), ['build', '--mode', platform], env)
  run(process.execPath, [join(root, 'scripts/check-dist-spa-chunks.mjs'), '--require'], env)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
