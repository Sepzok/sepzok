/**
 * Attach each host unit's registration next to its catalog row.
 * Re-running replaces the registration export and rewrites the assembler.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from './assembly-root.mjs'
import { pluginDirs } from './plugin-roots.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const capability = join(root, 'src/lib/capability')
const assembledPath = join(capability, 'hostPlugins.assembled.ts')
const registrationType = join(capability, 'hostUnitRegistration.ts')

const SKIP = new Set([
  'llm-local',
  'llm-online',
  'llm-chat-facade',
  'slm-chat-facade',
  'llm-ondevice-llamacpp',
  'image-ondevice-facade',
  'image-ondevice-sdcpp',
  'ocr-ondevice-facade',
  'ocr-ondevice-rapid',
  'detect-ondevice-facade',
  'detect-ondevice-ort',
  'decision-ondevice-facade',
  'decision-ondevice-ort',
  'video-edit-facade',
  'video-edit-media3',
  'speech-asr-facade',
  'speech-asr',
  'speech-asr-ondevice-light',
  'speech-asr-ondevice-zh',
  'speech-asr-ondevice-multilang',
  'speech-tts-facade',
  'speech-tts',
  'speech-tts-ondevice-xiaoya',
  'speech-tts-ondevice-quality',
  'speech-tts-ondevice-express',
  'speech-tts-ondevice-instruct',
  'cloud-api-facade',
  'cloud-official',
  'cloud-selfhost',
])

function relImport(fromFile, toFile) {
  let spec = relative(dirname(fromFile), toFile).replaceAll('\\', '/')
  if (!spec.startsWith('.')) spec = `./${spec}`
  return spec
}

function walk(dir, out) {
  if (!existsSync(dir)) throw new Error(`host unit directory missing: ${dir}`)
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'build') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (name.endsWith('.ts') && readFileSync(path, 'utf8').includes('export const hostPlugin')) out.push(path)
  }
}

function registrationBody(id) {
  if (SKIP.has(id)) return 'export const hostRegistration: HostUnitRegistration = { skipGeneric: true }\n'
  if (id === 'web-search') {
    return `export const hostRegistration: HostUnitRegistration = {
  ready(input, gates) {
    return (
      input.webSearchEngine === 'deepseek' ||
      (input.hasCloudSession &&
        input.cloudEnabled &&
        input.preferOfficialCloud !== false &&
        gates.fiberActive(input, 'sepzok-web'))
    )
  },
}
`
  }
  if (id === 'conn-http') {
    return `export const hostRegistration: HostUnitRegistration = {
  ready(input, gates) {
    return input.connections.some((connection) => gates.httpConnection(connection))
  },
}
`
  }
  if (id === 'conn-mcp') {
    return `export const hostRegistration: HostUnitRegistration = {
  ready(input, gates) {
    return input.connections.some((connection) => gates.mcpConnection(connection))
  },
}
`
  }
  if (id === 'module-draw') {
    return `export const hostRegistration: HostUnitRegistration = {
  skipWhenHostModulesOff: true,
  ready(input, gates) {
    return gates.hostModuleEnabled('draw') && input.drawGranted
  },
  apply(ctx, plugin, gates) {
    if (!gates.hostModuleEnabled('draw')) return
    ctx.provide(plugin.space, { id: plugin.id })
  },
}
`
  }
  if (id === 'module-voxel') {
    return `export const hostRegistration: HostUnitRegistration = {
  skipWhenHostModulesOff: true,
  ready(_input, gates) {
    return gates.hostModuleEnabled('voxel')
  },
  apply(ctx, plugin, gates) {
    if (!gates.hostModuleEnabled('voxel')) return
    ctx.provide(plugin.space, { id: plugin.id })
  },
}
`
  }
  if (id === 'home-in-use') {
    return `export const hostRegistration: HostUnitRegistration = {
  ready(input) {
    return input.activeHomePluginId === 'home-in-use'
  },
  apply(ctx, plugin) {
    ctx.provide(plugin.space, { id: plugin.id, kind: 'react' })
  },
}
`
  }
  return 'export const hostRegistration: HostUnitRegistration = {}\n'
}

const files = []
walk(join(root, 'src/lib/capability/kernel-host-units'), files)
for (const dir of pluginDirs({ openRoot: root, assemblyRoot: null })) walk(dir, files)
const assemblyPlugins = resolveAssemblyRoot()
if (assemblyPlugins) walk(join(assemblyPlugins, 'plugins'), files)

for (const file of files) {
  const id = file.match(/\/([^/]+)\.ts$/)?.[1]
  if (!id) throw new Error(file)
  let source = readFileSync(file, 'utf8')
  source = source.replace(/\nimport type \{ HostUnitRegistration \} from '[^']+'\n/, '\n')
  source = source.replace(/\nexport const hostRegistration: HostUnitRegistration = \{[\s\S]*?\n\}\n/, '\n')
  source = source.replace(/\nexport const hostRegistration: HostUnitRegistration = \{\}\n/, '\n')
  const spec = relImport(file, registrationType)
  if (!source.includes('HostUnitRegistration')) {
    source = `import type { HostUnitRegistration } from '${spec}'\n${source}`
  }
  if (!source.endsWith('\n')) source += '\n'
  source += `\n${registrationBody(id)}`
  writeFileSync(file, source)
}

let assembled = readFileSync(assembledPath, 'utf8')
assembled = assembled.replace(
  /import \{ hostPlugin as (\w+) \}/g,
  'import { hostPlugin as $1, hostRegistration as $1Registration }',
)
if (!assembled.includes('HOST_PLUGIN_UNITS')) {
  assembled = assembled.replace(
    'import type { HostPlugin } from \'./hostPluginTypes.ts\'\n',
    'import type { HostPlugin } from \'./hostPluginTypes.ts\'\nimport type { HostUnitRegistration } from \'./hostUnitRegistration.ts\'\n',
  )
  const listMatch = assembled.match(/export const HOST_PLUGINS: HostPlugin\[\] = \[([\s\S]*?)\]\n/)
  if (!listMatch) throw new Error('assembler list missing')
  const units = [...listMatch[1].matchAll(/(\w+),/g)].map((match) => {
    const binding = match[1]
    return `  { plugin: ${binding}, registration: ${binding}Registration },`
  })
  assembled = assembled.replace(
    listMatch[0],
    `export const HOST_PLUGIN_UNITS: { plugin: HostPlugin, registration: HostUnitRegistration }[] = [
${units.join('\n')}
]
export const HOST_PLUGINS: HostPlugin[] = HOST_PLUGIN_UNITS.map((unit) => unit.plugin)
`,
  )
}
writeFileSync(assembledPath, assembled)
console.log(`attached registration to ${files.length} host units`)
