#!/usr/bin/env node
/**
 * Copy host/player sources into the template module and rewrite attribution.
 * Output is a Gradle build directory. Do not edit it by hand.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from '../packages/plugin-tools/assembly-root.mjs'
import { loadAllChannels, loadAllPlugins } from '../packages/plugin-tools/plugin-roots.mjs'
import {
  loadPlayerRuntimePackage,
  rewritePlayerAttribution,
} from './lib/player-attribution-rewrite.mjs'
import { neutralizePublisherFile } from './lib/player-publisher-copy.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const assemblyRoot = resolveAssemblyRoot()

// The channel is chosen by the caller and nothing else: a template built for
// one player channel must never silently get another channel's plugin set.
const channelId = String(process.env.VITE_CHANNEL_ID ?? '').trim()
if (!channelId) {
  throw new Error(
    'generate-player-sources: VITE_CHANNEL_ID is unset. Set it to a player channel id, e.g. android-player-oss-x-sideload.',
  )
}
const channelMatches = loadAllChannels({ openRoot: root, assemblyRoot }).filter(
  (channel) => channel.id === channelId,
)
if (channelMatches.length !== 1) {
  throw new Error(
    `generate-player-sources: channel ${channelId} must exist exactly once (found ${channelMatches.length}) in channels/ or the assembly channels/`,
  )
}
const playerChannel = channelMatches[0]
if (playerChannel.tier !== 'player') {
  throw new Error(`generate-player-sources: channel ${channelId} is tier ${playerChannel.tier}, not player`)
}

// Plugin manifests from every plugin root (open, assembly, external).
const pluginById = loadAllPlugins({ openRoot: root, assemblyRoot })

const android = join(root, 'apps/mobile-shell/android')
const app = join(android, 'app')
const out = join(android, 'player-template/build/generated/player-src')
const spec = loadPlayerRuntimePackage()
const TEXT =
  /\.(kt|kts|java|xml|html|js|mjs|css|svg|json|txt|map|cpp|h|hpp|c|cc|cmake|properties|pro|md|gradle)$/i

const packsPath = join(android, 'player-template/build/player-engine-packs.json')

function isText(rel) {
  return TEXT.test(rel) || rel.endsWith('CMakeLists.txt')
}

function writeOut(rel, body, { neutralize = false, sourceFile } = {}) {
  const nextRel = rewritePlayerAttribution(rel, spec)
  let next = body
  if (neutralize && isText(rel)) next = neutralizePublisherFile(rel, next)
  if (isText(rel)) next = rewritePlayerAttribution(next, spec, sourceFile)
  const dest = join(out, nextRel)
  mkdirSync(dirname(dest), { recursive: true })
  writeFileSync(dest, next)
}

function mergePlayerStrings(src, relBase) {
  if (!existsSync(src)) return
  const files = []
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const next = rel ? `${rel}/${name}` : name
      if (statSync(full).isDirectory()) walk(full, next)
      else files.push([full, next])
    }
  }
  walk(src, '')
  for (const [full, rel] of files) {
    const body = rewritePlayerAttribution(readFileSync(full, 'utf8'), spec)
    const dest = join(out, relBase, rel)
    if (!rel.endsWith('/strings.xml') && !rel.endsWith('strings.xml')) {
      writeOut(`${relBase}/${rel}`, body)
      continue
    }
    mkdirSync(dirname(dest), { recursive: true })
    if (!existsSync(dest)) {
      writeFileSync(dest, body)
      continue
    }
    let base = readFileSync(dest, 'utf8')
    for (const match of body.matchAll(/<string name="([^"]+)">[\s\S]*?<\/string>/g)) {
      const name = match[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(`<string name="${name}">[\\s\\S]*?<\\/string>`)
      if (re.test(base)) base = base.replace(re, match[0])
      else base = base.replace('</resources>', `    ${match[0]}\n</resources>`)
    }
    writeFileSync(dest, base)
  }
}

function copyTree(src, relBase, opts = {}) {
  if (!existsSync(src)) return
  for (const name of readdirSync(src)) {
    const full = join(src, name)
    const rel = relBase ? `${relBase}/${name}` : name
    const st = statSync(full)
    if (st.isDirectory()) {
      copyTree(full, rel, opts)
      continue
    }
    if (st.isSymbolicLink()) continue
    const body = isText(rel) ? readFileSync(full, 'utf8') : readFileSync(full)
    writeOut(rel, body, { ...opts, sourceFile: full })
  }
}

// Resolve every plugin source before touching the output, so a bad channel fails without a half-written tree.
const playerPlugins = []
for (const id of playerChannel.plugins) {
  const plugin = pluginById.get(id)
  if (!plugin) throw new Error(`${channelId} lists plugin ${id}, which has no plugins/${id}/plugin.json`)
  if (!plugin.androidEntry) continue
  // plugin.dir is the owning root's plugins/<id> directory: open, assembly, or external.
  const src = join(plugin.dir, 'android/src/main/kotlin')
  if (!existsSync(src)) {
    throw new Error(
      `${id} is on ${channelId} with androidEntry but has no android/src/main/kotlin under ${plugin.dir}`,
    )
  }
  playerPlugins.push({ id, src, androidEntry: plugin.androidEntry })
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

copyTree(join(app, 'src/main/java'), 'java')
copyTree(join(app, 'src/player/java'), 'java')
// Plugin SDK types travel with the copied bridge. Android plugin sources for
// this player profile are copied below; the template is still one module.
copyTree(join(android, 'plugin-api/src/main/kotlin'), 'java')
copyTree(join(android, 'handover/src/main/kotlin'), 'java')
copyTree(join(android, 'pack-inline/src/main/kotlin'), 'java')
const playerRegisters = []
for (const plugin of playerPlugins) {
  copyTree(plugin.src, 'java')
  playerRegisters.push(`        ${plugin.androidEntry}.register(host)`)
}
writeOut(
  'java/app/sepzok/runtime/plugins/InstalledPlugins.kt',
  `package app.sepzok.runtime.plugins

import app.sepzok.plugin.HostContext

/** Copied from plugins the player profile includes. */
object InstalledPlugins {
    fun register(host: HostContext) {
${playerRegisters.join('\n')}
    }
}
`,
)
copyTree(join(app, 'src/main/res'), 'res')
const backupRules = join(android, 'generated/backup-rules')
if (!existsSync(join(backupRules, 'xml/backup_rules.xml'))) {
  throw new Error('missing generated backup rules — run node packages/plugin-tools/write-android-modules.mjs')
}
copyTree(backupRules, 'res')
mergePlayerStrings(join(app, 'src/player/res'), 'res')
copyTree(join(app, 'src/player/assets'), 'assets', { neutralize: true })
copyTree(join(app, 'src/main/cpp'), 'cpp')
writeOut(
  'AndroidManifest.xml',
  readFileSync(join(app, 'src/main/AndroidManifest.xml'), 'utf8'),
)
writeOut(
  'player/AndroidManifest.xml',
  readFileSync(join(app, 'src/player/AndroidManifest.xml'), 'utf8'),
)

if (existsSync(packsPath)) {
  const packs = JSON.parse(readFileSync(packsPath, 'utf8'))
  for (const [key, fileName] of [
    ['llm', 'java/app/packrun/runtime/llm/LlmEngineManifest.kt'],
    ['needle', 'java/app/packrun/runtime/llm/NeedleEngineManifest.kt'],
    ['image', 'java/app/packrun/runtime/image/ImageEngineManifest.kt'],
  ]) {
    const pack = packs[key]
    if (!pack) continue
    const archive = String(pack.archive || '')
    const sha = String(pack.sha256 || '')
    const bytes = Number(pack.bytes)
    if (!/^[a-z0-9.-]+$/.test(archive) || /sepzok|sepzap|zaoget|suizao/i.test(archive)) {
      throw new Error(`neutral engine archive name is not usable: ${archive}`)
    }
    if (!/^[0-9a-f]{64}$/.test(sha) || !Number.isFinite(bytes) || bytes <= 0) {
      throw new Error(`neutral engine pack ${key} is missing sha or size`)
    }
    const file = join(out, fileName)
    let text = readFileSync(file, 'utf8')
    text = text.replace(
      /const val ARCHIVE_NAME = "[^"]*"/,
      `const val ARCHIVE_NAME = "${archive}"`,
    )
    text = text.replace(/const val BYTES = [\d_]+L/, `const val BYTES = ${bytes}L`)
    text = text.replace(/const val SHA256 = "[^"]*"/, `const val SHA256 = "${sha}"`)
    writeFileSync(file, text)
  }
}

console.log(`generated player sources → ${out}`)
