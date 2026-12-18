/**
 * Sepzok platform example: sepzok.capability (device gateway + on-phone MCP)
 * Source of truth for Agent tool read_platform_example id=capability-invoke
 * Runtime bridge: src/lib/runtime.ts
 * Injected when capabilityBridge + appId + gateway paired (RunView and Studio preview).
 * Official host connections (sepzok-reply / sepzok-llm / sepzok-speech / sepzok-web):
 * the host heals in place — grant prompt, permission, download-and-enable.
 * Do not send the user to Settings for those. Do not hardcode keys.
 * On-phone MCP: after the user installs url+headers in Settings, the tool name is the route name.
 *
 * Studio Agent (design time, not app JS):
 *   1. list_capabilities. If inputSchema is complete, invoke by name — do not web_search first.
 *   2. Declared docs → read_provider_docs; missing docs is not a connection failure.
 *   3. Granted HTTP connection with no usable business route → call_capability('sepzok-web','web_search')
 *      then register_http_routes with same-origin relative paths, then invoke.
 *   Do not register off-origin URLs or a url parameter; do not invoke before register.
 */
function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

async function listGrantedCapabilities() {
  if (!hasSepzokCapability()) {
    throw new Error(
      'sepzok.capability is not injected. The host heals official connections in place. Do not hardcode secrets. Third-party MCP must be installed first.',
    )
  }
  // Returns connections/routes the user granted this app.
  return sepzok.capability.listCapabilities()
}

/**
 * @param {string} connectionId from listCapabilities
 * @param {string} routeName registered route or MCP tool name
 * @param {{ query?: object, body?: object, arguments?: object }} [args]
 */
async function invokeRoute(connectionId, routeName, args) {
  if (!hasSepzokCapability()) {
    throw new Error('sepzok.capability is not available here (gateway unpaired, not granted, or not injected)')
  }
  try {
    var payload = {}
    if (args && args.arguments) payload.arguments = args.arguments
    if (args && args.query) payload.query = args.query
    if (args && args.body) payload.body = args.body
    return await sepzok.capability.invoke(connectionId, routeName, payload)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // Common: not granted, needs user confirm, offline, unknown route
    throw new Error(`Capability invoke failed: ${msg}`)
  }
}

/** On-phone MCP: pass arguments per inputSchema (not an HTTP body) */
async function invokeMobileMcpTool(connectionId, toolName, toolArguments) {
  return invokeRoute(connectionId, toolName, {
    arguments: toolArguments || {},
  })
}

async function demoFirstGetRoute() {
  const caps = await listGrantedCapabilities()
  // Adapt to actual listCapabilities shape from the host; pick first usable route.
  const items = Array.isArray(caps) ? caps : caps && caps.capabilities
  if (!items || !items.length) {
    throw new Error(
      'No external capability is ready. Official connections are requested in place; third-party MCP must be installed first.',
    )
  }
  const first = items[0]
  const connectionId = first.connectionId || first.id
  const routeName = first.name || (first.routes && first.routes[0] && first.routes[0].name)
  if (!connectionId || !routeName) {
    throw new Error('Capability list shape is unexpected. listCapabilities and match fields before invoke.')
  }
  if (first.type === 'mcp') {
    return invokeMobileMcpTool(connectionId, routeName, {})
  }
  return invokeRoute(connectionId, routeName, { query: {} })
}
