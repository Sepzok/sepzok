/**
 * Sepzok platform example: sepzok.capability (device gateway + 手机端 MCP)
 * Source of truth for Agent tool read_platform_example id=capability-invoke
 * Runtime bridge: src/lib/runtime.ts
 * Injected when capabilityBridge + appId + gateway paired (RunView and Studio preview).
 * Official host connections (sepzok-reply / sepzok-llm / sepzok-speech / sepzok-web):
 * the host heals in place — grant prompt, permission, download-and-enable.
 * Do not send the user to Settings for those. Do not hardcode keys.
 * 手机端 MCP：用户在设置中安装 url+headers 后，tool name 即 route name。
 *
 * Studio Agent（设计时，不是应用 JS）：
 *   1. list_capabilities。有完整 inputSchema 时直接按 name invoke，不要先 web_search。
 *   2. 连接声明了说明书 → read_provider_docs；没有说明书不是连接失败。
 *   3. 已授权 HTTP 连接但没有可用业务 route → call_capability('sepzok-web','web_search')
 *      查官方 API，再 register_http_routes 登记同源相对 path，然后才能 invoke。
 *   禁止把搜索到的外站 URL / 参数 url 写成 route；禁止未登记就 invoke。
 */
function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

async function listGrantedCapabilities() {
  if (!hasSepzokCapability()) {
    throw new Error(
      'sepzok.capability 未注入。官方能力由宿主当场补齐；勿硬编码密钥。第三方 MCP 须用户先装好连接。',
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
    throw new Error('当前无 sepzok.capability（未配对网关、未授权或未注入）')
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
    throw new Error(`能力调用失败：${msg}`)
  }
}

/** 手机端 MCP：按 inputSchema 传 arguments（非 HTTP body） */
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
      '还没有可用的外部能力。官方连接由宿主当场申请；第三方 MCP 须用户先装好连接。',
    )
  }
  const first = items[0]
  const connectionId = first.connectionId || first.id
  const routeName = first.name || (first.routes && first.routes[0] && first.routes[0].name)
  if (!connectionId || !routeName) {
    throw new Error('能力列表格式异常，请先 listCapabilities 对照字段再 invoke')
  }
  if (first.type === 'mcp') {
    return invokeMobileMcpTool(connectionId, routeName, {})
  }
  return invokeRoute(connectionId, routeName, { query: {} })
}
