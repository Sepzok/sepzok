#!/usr/bin/env node
/**
 * Install sepzok-dsh stdio MCP into the DSH web profile (dsh-mcp-client).
 *
 * Idempotent: rewrites the marked block in cordis.patch.yml and a generated overlay.
 *
 *   node apps/dsh-desktop/scripts/install-dsh-mcp.mjs
 *   node apps/dsh-desktop/scripts/install-dsh-mcp.mjs --data /tmp/sepzok-data
 */
import { homedir } from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveDshDesktopDataRoot } from '../src/shared/dataRoot.mjs'
import { DSH_MCP_SERVER_NAME } from '../mcp/core.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pluginRoot = path.resolve(__dirname, '..')
const SERVER_PATH = path.join(pluginRoot, 'mcp', 'server.mjs')
const GENERATED_PATCH = path.join(pluginRoot, 'mcp', '.generated-dsh-mcp.patch.yml')
const MARK_BEGIN = '# --- sepzok-dsh-mcp begin ---'
const MARK_END = '# --- sepzok-dsh-mcp end ---'
const ENTRY_ID = 'mcp-sepzok-dsh'

/**
 * @param {string} value
 */
function yamlSingleQuoted(value) {
  return `'${String(value).replace(/'/g, "''")}'`
}

/**
 * @param {{
 *   dataRoot: string
 *   hostBase?: string
 *   serverPath?: string
 *   nodePath?: string
 *   entryId?: string
 *   serverName?: string
 * }} opts
 */
export function buildDshMcpPatchYaml(opts) {
  const dataRoot = path.resolve(String(opts.dataRoot || '').trim())
  if (!dataRoot) throw new Error('dataRoot is required')
  const hostBase = String(
    opts.hostBase || process.env.SEPZOK_DSH_HOST_BASE || 'http://127.0.0.1:5173',
  )
    .trim()
    .replace(/\/+$/, '')
  const serverPath = path.resolve(opts.serverPath || SERVER_PATH)
  const nodePath = opts.nodePath || process.execPath
  const entryId = opts.entryId || ENTRY_ID
  const serverName = opts.serverName || DSH_MCP_SERVER_NAME

  return `${MARK_BEGIN}
- insert:
    - id: ${entryId}
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: ${serverName}
        transport: stdio
        command: ${yamlSingleQuoted(nodePath)}
        args:
          - ${yamlSingleQuoted(serverPath)}
        env:
          SEPZOK_DATA_DIR: ${yamlSingleQuoted(dataRoot)}
          SEPZOK_DSH_HOST_BASE: ${yamlSingleQuoted(hostBase)}
        failOnStartupError: false
${MARK_END}
`
}

/**
 * @param {string} existing
 * @param {string} block
 */
export function mergeDshMcpPatchText(existing, block) {
  const src = String(existing || '')
  const begin = src.indexOf(MARK_BEGIN)
  const end = src.indexOf(MARK_END)
  let without = src
  if (begin !== -1 && end !== -1 && end > begin) {
    without = `${src.slice(0, begin).trimEnd()}\n${src.slice(end + MARK_END.length).trimStart()}`
  } else {
    // Strip a prior insert row for our entry id (no markers).
    without = src.replace(
      new RegExp(
        `(?:^|\\n)-\\s+insert:\\s*\\n(?:[ \\t]+-\\s+id:\\s*${ENTRY_ID}\\b[\\s\\S]*?)(?=\\n-\\s|\\n#|$)`,
        'm',
      ),
      '\n',
    )
  }
  const trimmed = without.trim()
  if (!trimmed || trimmed === '[]') {
    return `${block.trim()}\n`
  }
  return `${trimmed}\n\n${block.trim()}\n`
}

/**
 * @param {{
 *   dataRoot: string
 *   hostBase?: string
 *   profilePatchPath?: string
 *   generatedPatchPath?: string
 *   serverPath?: string
 *   nodePath?: string
 *   writeProfile?: boolean
 * }} opts
 */
export function installDshMcp(opts) {
  const dataRoot = path.resolve(String(opts.dataRoot || '').trim())
  if (!dataRoot) throw new Error('dataRoot is required')
  if (!fs.existsSync(SERVER_PATH) && !opts.serverPath) {
    throw new Error(`MCP server missing: ${SERVER_PATH}`)
  }
  const hostBase =
    opts.hostBase ||
    process.env.SEPZOK_DSH_HOST_BASE ||
    'http://127.0.0.1:5173'
  const block = buildDshMcpPatchYaml({
    dataRoot,
    hostBase,
    serverPath: opts.serverPath,
    nodePath: opts.nodePath,
  })
  const generatedPath = opts.generatedPatchPath || GENERATED_PATCH
  fs.mkdirSync(path.dirname(generatedPath), { recursive: true })
  fs.writeFileSync(generatedPath, block, 'utf8')

  const profilePatchPath =
    opts.profilePatchPath ||
    path.join(homedir(), '.dsh', 'profiles', 'web', 'cordis.patch.yml')
  const writeProfile = opts.writeProfile !== false

  /** @type {{ ok: boolean, generatedPath: string, profilePatchPath: string | null, mode: string }} */
  const result = {
    ok: true,
    generatedPath,
    profilePatchPath: null,
    mode: 'generated',
  }

  if (!writeProfile) {
    return result
  }

  try {
    const dir = path.dirname(profilePatchPath)
    if (!fs.existsSync(dir)) {
      throw new Error(`DSH web profile missing: ${dir}`)
    }
    const prev = fs.existsSync(profilePatchPath)
      ? fs.readFileSync(profilePatchPath, 'utf8')
      : ''
    const next = mergeDshMcpPatchText(prev, block)
    fs.writeFileSync(profilePatchPath, next, 'utf8')
    result.profilePatchPath = profilePatchPath
    result.mode = 'profile'
    return result
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const wrapped = new Error(
      `无法写入 DSH web profile MCP 配置：${message}\n请将下方 YAML 粘贴进 ~/.dsh/profiles/web/cordis.patch.yml 后重载：\n\n${block}`,
    )
    /** @type {Error & { generatedPath?: string, yaml?: string }} */
    const typed = wrapped
    typed.generatedPath = generatedPath
    typed.yaml = block
    throw typed
  }
}

function parseArgs(argv) {
  /** @type {{ data: string | null, hostBase: string | null, printOnly: boolean }} */
  const out = { data: null, hostBase: null, printOnly: false }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--data') {
      out.data = argv[i + 1] || null
      i += 1
    } else if (a.startsWith('--data=')) {
      out.data = a.slice('--data='.length) || null
    } else if (a === '--host-base') {
      out.hostBase = argv[i + 1] || null
      i += 1
    } else if (a.startsWith('--host-base=')) {
      out.hostBase = a.slice('--host-base='.length) || null
    } else if (a === '--print-only') {
      out.printOnly = true
    }
  }
  return out
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const dataRoot = resolveDshDesktopDataRoot(args.data)
  fs.mkdirSync(dataRoot, { recursive: true })
  try {
    const result = installDshMcp({
      dataRoot,
      hostBase: args.hostBase || undefined,
      writeProfile: !args.printOnly,
    })
    process.stderr.write(
      `[install-dsh-mcp] serverName=${DSH_MCP_SERVER_NAME} tools mcp__${DSH_MCP_SERVER_NAME}__*\n`,
    )
    process.stderr.write(`[install-dsh-mcp] dataRoot=${dataRoot}\n`)
    process.stderr.write(`[install-dsh-mcp] generated=${result.generatedPath}\n`)
    if (result.profilePatchPath) {
      process.stderr.write(`[install-dsh-mcp] profile=${result.profilePatchPath}\n`)
    }
    if (args.printOnly) {
      process.stdout.write(fs.readFileSync(result.generatedPath, 'utf8'))
    }
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  }
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  main()
}
