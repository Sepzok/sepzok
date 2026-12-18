#!/usr/bin/env node
/**
 * Stdio MCP for Cursor / coding agents against the Sepzok desktop library.
 *
 *   SEPZOK_DATA_DIR=~/Library/Application\ Support/sepzok-data \
 *     node scripts/sepzok-desktop-mcp.mjs
 */
import { createInterface } from 'node:readline'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  DESKTOP_MCP_TOOLS,
  callDesktopMcpTool,
} from './lib/sepzok-desktop-mcp-core.mjs'

function defaultDataRoot() {
  const fromEnv = String(process.env.SEPZOK_DATA_DIR || '').trim()
  if (fromEnv) return fromEnv
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'sepzok-data')
  }
  return join(homedir(), '.sepzok', 'sepzok-data')
}

const dataRoot = defaultDataRoot()

/** @type {NodeJS.WriteStream} */
const out = process.stdout

/**
 * @param {unknown} message
 */
function writeMessage(message) {
  out.write(`${JSON.stringify(message)}\n`)
}

/**
 * @param {unknown} id
 * @param {unknown} result
 */
function replyResult(id, result) {
  writeMessage({ jsonrpc: '2.0', id, result })
}

/**
 * @param {unknown} id
 * @param {number} code
 * @param {string} message
 */
function replyError(id, code, message) {
  writeMessage({
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message },
  })
}

/**
 * @param {Record<string, unknown>} msg
 */
async function handle(msg) {
  const method = String(msg.method || '')
  const id = msg.id
  const params =
    msg.params && typeof msg.params === 'object'
      ? /** @type {Record<string, unknown>} */ (msg.params)
      : {}

  if (method === 'initialize') {
    replyResult(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'sepzok-desktop', version: '1.0.0' },
    })
    return
  }
  if (method === 'notifications/initialized' || method === 'initialized') {
    return
  }
  if (method === 'tools/list') {
    replyResult(id, { tools: DESKTOP_MCP_TOOLS })
    return
  }
  if (method === 'tools/call') {
    const name = String(params.name || '')
    const args =
      params.arguments && typeof params.arguments === 'object'
        ? /** @type {Record<string, unknown>} */ (params.arguments)
        : {}
    try {
      const result = callDesktopMcpTool(dataRoot, name, args)
      replyResult(id, {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      replyResult(id, {
        content: [{ type: 'text', text: message }],
        isError: true,
      })
    }
    return
  }
  if (method === 'ping') {
    replyResult(id, {})
    return
  }
  if (id !== undefined) {
    replyError(id, -32601, `Method not found: ${method}`)
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const raw = line.trim()
  if (!raw) return
  let msg
  try {
    msg = JSON.parse(raw)
  } catch {
    replyError(null, -32700, 'Parse error')
    return
  }
  void handle(/** @type {Record<string, unknown>} */ (msg))
})
