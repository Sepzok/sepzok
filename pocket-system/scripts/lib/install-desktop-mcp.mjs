/**
 * Install Sepzok desktop MCP into Cursor's mcp.json (merge, do not wipe others).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'

export const DESKTOP_MCP_SERVER_ID = 'sepzok'
export const CURSOR_MCP_JSON = join(homedir(), '.cursor', 'mcp.json')

/**
 * @param {{
 *   dataRoot: string,
 *   command?: string,
 *   scriptPath?: string,
 *   mcpJsonPath?: string,
 * }} opts
 */
export function buildSepzokDesktopMcpEntry(opts) {
  const scriptPath =
    opts.scriptPath ||
    join(dirname(fileURLToPath(import.meta.url)), '../sepzok-desktop-mcp.mjs')
  return {
    command: opts.command || process.execPath,
    args: [scriptPath],
    env: {
      SEPZOK_DATA_DIR: opts.dataRoot,
    },
  }
}

/**
 * @param {string} mcpJsonPath
 * @param {unknown} entry
 * @param {string} [serverId]
 */
export function mergeCursorMcpServer(
  mcpJsonPath,
  entry,
  serverId = DESKTOP_MCP_SERVER_ID,
) {
  let root = { mcpServers: {} }
  if (existsSync(mcpJsonPath)) {
    try {
      const parsed = JSON.parse(readFileSync(mcpJsonPath, 'utf8'))
      if (parsed && typeof parsed === 'object') {
        root = parsed
      }
    } catch {
      root = { mcpServers: {} }
    }
  }
  if (!root.mcpServers || typeof root.mcpServers !== 'object') {
    root.mcpServers = {}
  }
  root.mcpServers[serverId] = entry
  mkdirSync(dirname(mcpJsonPath), { recursive: true })
  writeFileSync(mcpJsonPath, `${JSON.stringify(root, null, 2)}\n`)
  return { mcpJsonPath, serverId }
}

/**
 * @param {{
 *   dataRoot: string,
 *   scriptPath?: string,
 *   mcpJsonPath?: string,
 * }} opts
 */
export function installSepzokDesktopMcp(opts) {
  const entry = buildSepzokDesktopMcpEntry(opts)
  return mergeCursorMcpServer(
    opts.mcpJsonPath || CURSOR_MCP_JSON,
    entry,
    DESKTOP_MCP_SERVER_ID,
  )
}

/**
 * @param {string} [mcpJsonPath]
 */
export function readSepzokDesktopMcpInstalled(mcpJsonPath = CURSOR_MCP_JSON) {
  if (!existsSync(mcpJsonPath)) return null
  try {
    const parsed = JSON.parse(readFileSync(mcpJsonPath, 'utf8'))
    const entry = parsed?.mcpServers?.[DESKTOP_MCP_SERVER_ID]
    return entry && typeof entry === 'object' ? entry : null
  } catch {
    return null
  }
}
