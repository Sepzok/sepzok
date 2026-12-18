#!/usr/bin/env node
/**
 * Studio tool parity.
 *
 * Names toolsForPack / toolsForStudioMode can hand the model must also be
 * executable on the installed app (Kotlin CHROMIUM_TOOLS, KOTLIN_META_TOOLS,
 * KOTLIN_DATA_TOOLS, plus gateway tools). A name in that TS union and absent
 * from the installed set is an error.
 *
 * Tool names that appear in the system prompts or the platform example index
 * must be in the model-visible set (that TS union, plus gateway tools).
 *
 * Wired as npm run check:studio-tool-parity, and that script is part of lint.
 */
import { readFileSync } from 'node:fs'
import { AGENT_TOOLS, toolsForPack, toolsForStudioMode } from '../src/lib/agent/tools/schemas.ts'
import { listOfficialHarnessPacks } from '../src/lib/agent/harnessPacks/official.ts'
import { GATEWAY_AGENT_TOOLS } from '../src/lib/gateway/tools.ts'
import { AGENT_SYSTEM_PROMPT } from '../src/lib/agent/prompts/appAgent.ts'
import { AGENT_SYSTEM_PROMPT_EN } from '../src/lib/agent/prompts/appAgent.en.ts'
import { VOXEL_AGENT_SYSTEM_PROMPT } from '../src/lib/agent/prompts/voxelAgent.ts'
import { VOXEL_AGENT_SYSTEM_PROMPT_EN } from '../src/lib/agent/prompts/voxelAgent.en.ts'
import { HEAVY_PROJECTS_ADDENDUM } from '../src/lib/agent/prompts/heavyProjectsAddendum.ts'
import { HEAVY_PROJECTS_ADDENDUM_EN } from '../src/lib/agent/prompts/heavyProjectsAddendum.en.ts'
import { MINICPM_AGENT_SYSTEM_PROMPT } from '../src/lib/agent/prompts/minicpmAgent.ts'
import { MINICPM_AGENT_SYSTEM_PROMPT_EN } from '../src/lib/agent/prompts/minicpmAgent.en.ts'
import { MINICPM2B_AGENT_SYSTEM_PROMPT } from '../src/lib/agent/prompts/minicpm2bAgent.ts'
import { MINICPM2B_AGENT_SYSTEM_PROMPT_EN } from '../src/lib/agent/prompts/minicpm2bAgent.en.ts'
import { PLATFORM_EXAMPLE_INDEX } from '../src/lib/agent/prompts/platformExampleIndex.ts'
import { PLATFORM_EXAMPLE_INDEX_EN } from '../src/lib/agent/prompts/platformExampleIndex.en.ts'

const KOTLIN_TOOLS = new URL(
  '../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentTools.kt',
  import.meta.url,
)

function namesFromTools(list) {
  const out = new Set()
  for (const tool of list) {
    const name = tool?.function?.name
    if (typeof name === 'string' && name) out.add(name)
  }
  return out
}

function kotlinStringSet(source, constName) {
  const marker = `val ${constName}`
  const start = source.indexOf(marker)
  if (start < 0) throw new Error(`Kotlin is missing ${constName}`)
  const open = source.indexOf('setOf(', start)
  if (open < 0) throw new Error(`Kotlin ${constName} has no setOf`)
  let depth = 0
  let end = -1
  for (let i = open + 'setOf'.length; i < source.length; i++) {
    const ch = source[i]
    if (ch === '(') depth++
    else if (ch === ')') {
      depth--
      if (depth === 0) {
        end = i
        break
      }
    }
  }
  if (end < 0) throw new Error(`Kotlin ${constName} setOf is unclosed`)
  const body = source.slice(open + 'setOf('.length, end)
  const names = [...body.matchAll(/"([A-Za-z0-9_]+)"/g)].map((m) => m[1])
  if (names.length === 0) throw new Error(`Kotlin ${constName} is empty`)
  return names
}

function mentions(text, name) {
  return new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`).test(text)
}

const tsVisible = new Set()
const studioModes = ['app', 'skin', 'scene']
for (const mode of studioModes) {
  for (const name of namesFromTools(toolsForStudioMode(mode))) tsVisible.add(name)
  for (const name of namesFromTools(
    toolsForStudioMode(mode, 'zh-CN', { includeExplore: true }),
  )) {
    tsVisible.add(name)
  }
}

const catalogNames = [...namesFromTools(AGENT_TOOLS)]
for (const name of namesFromTools(
  toolsForPack({ tools: catalogNames }, 'zh-CN', { includeExplore: true }),
)) {
  tsVisible.add(name)
}
for (const pack of listOfficialHarnessPacks()) {
  for (const name of namesFromTools(
    toolsForPack(pack, 'zh-CN', { includeExplore: true }),
  )) {
    tsVisible.add(name)
  }
}

const gatewayNames = namesFromTools(GATEWAY_AGENT_TOOLS)
const kotlinSource = readFileSync(KOTLIN_TOOLS, 'utf8')
const kotlinNames = new Set([
  ...kotlinStringSet(kotlinSource, 'CHROMIUM_TOOLS'),
  ...kotlinStringSet(kotlinSource, 'KOTLIN_META_TOOLS'),
  ...kotlinStringSet(kotlinSource, 'KOTLIN_DATA_TOOLS'),
  ...gatewayNames,
])

const modelVisible = new Set([...tsVisible, ...gatewayNames])
const knownNames = new Set([
  ...catalogNames,
  ...gatewayNames,
  ...kotlinNames,
])

const missingOnInstalled = [...tsVisible].filter((name) => !kotlinNames.has(name)).sort()

const promptDocs = [
  ['system:zh', AGENT_SYSTEM_PROMPT],
  ['system:en', AGENT_SYSTEM_PROMPT_EN],
  ['voxel:zh', VOXEL_AGENT_SYSTEM_PROMPT],
  ['voxel:en', VOXEL_AGENT_SYSTEM_PROMPT_EN],
  ['heavy:zh', HEAVY_PROJECTS_ADDENDUM],
  ['heavy:en', HEAVY_PROJECTS_ADDENDUM_EN],
  ['minicpm', MINICPM_AGENT_SYSTEM_PROMPT],
  ['minicpm:en', MINICPM_AGENT_SYSTEM_PROMPT_EN],
  ['minicpm2b', MINICPM2B_AGENT_SYSTEM_PROMPT],
  ['minicpm2b:en', MINICPM2B_AGENT_SYSTEM_PROMPT_EN],
  ['index:zh', PLATFORM_EXAMPLE_INDEX],
  ['index:en', PLATFORM_EXAMPLE_INDEX_EN],
]
for (const pack of listOfficialHarnessPacks()) {
  if (typeof pack.systemPrompt === 'string' && pack.systemPrompt) {
    promptDocs.push([`pack:${pack.id}`, pack.systemPrompt])
  }
}

/** @type {Map<string, string[]>} */
const hiddenMentions = new Map()
for (const [label, text] of promptDocs) {
  for (const name of knownNames) {
    if (modelVisible.has(name)) continue
    if (!mentions(text, name)) continue
    const where = hiddenMentions.get(name) ?? []
    where.push(label)
    hiddenMentions.set(name, where)
  }
}

const errors = []
if (missingOnInstalled.length) {
  errors.push(
    `visible on the web tool list, absent on the installed app: ${missingOnInstalled.join(', ')}`,
  )
}
for (const name of [...hiddenMentions.keys()].sort()) {
  errors.push(
    `${name} is named in ${hiddenMentions.get(name).join(', ')} but is not in the model-visible set`,
  )
}

if (errors.length) {
  console.error('studio tool parity: FAIL')
  for (const line of errors) console.error(`- ${line}`)
  process.exit(1)
}

console.log(
  `studio tool parity: ok ts=${tsVisible.size} installed=${kotlinNames.size} prompts=${promptDocs.length}`,
)
