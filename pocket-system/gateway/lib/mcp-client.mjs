/**
 * MCP invoke entry for Sepzok gateway.
 * Product path: Streamable HTTP (url / baseUrl). Local process/stdio is non-product.
 */

import {
  invokeMcpToolHttp,
  listMcpToolsHttp,
  toolToRoute,
} from './mcp-http-client.mjs'

function hasHttpEndpoint(connection) {
  return Boolean(String(connection?.baseUrl || connection?.url || '').trim())
}

export async function invokeMcpTool(connection, route, credentials, args) {
  if (!hasHttpEndpoint(connection)) {
    throw new Error(
      `手机端 MCP 连接 ${connection.id} 缺少 url/baseUrl（不支持本机进程/stdio）`,
    )
  }
  const conn = {
    ...connection,
    baseUrl: connection.baseUrl || connection.url,
  }
  return invokeMcpToolHttp(conn, route, credentials, args)
}

export async function listMcpTools(connection, credentials = {}) {
  if (!hasHttpEndpoint(connection)) {
    throw new Error(
      `手机端 MCP 连接 ${connection.id} 缺少 url/baseUrl（不支持本机进程/stdio）`,
    )
  }
  const conn = {
    ...connection,
    baseUrl: connection.baseUrl || connection.url,
  }
  return listMcpToolsHttp(conn, credentials)
}

export { toolToRoute }
