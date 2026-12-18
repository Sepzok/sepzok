export const GATEWAY_AGENT_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'list_capabilities',
      description:
        '列出当前 Agent 已授权的外部能力（设备内网关 / 手机端 MCP）以及已装轻应用的快捷操作与接收口。轻应用项 type 为 light-app，connectionId 为 pkg: 或 light:。无任何能力时返回说明。',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'call_capability',
      description:
        '调用已授权的外部能力或已装轻应用提供面。arguments 为 JSON 字符串（对象），如 {"query":{"q":"1"}} 或 {"text":"买牛奶"}。type 为 light-app 时会打开应用并交接内容，不等待应用算完。写操作可能需要用户确认。',
      parameters: {
        type: 'object',
        properties: {
          connectionId: { type: 'string', description: '连接 id' },
          name: { type: 'string', description: '能力/route 名称' },
          arguments: {
            type: 'string',
            description: 'JSON 对象字符串，默认 "{}"',
          },
        },
        required: ['connectionId', 'name'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'read_provider_docs',
      description:
        '读取已授权 HTTP 连接已声明的提供方说明书（llms.txt 或 docs[]）。没有说明书时返回说明并提示用 list_capabilities 的 schema，不得当成连接失败。禁止自己 fetch。',
      parameters: {
        type: 'object',
        properties: {
          connectionId: { type: 'string', description: '连接 id' },
        },
        required: ['connectionId'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'register_http_routes',
      description:
        '把同源相对 path 登记进已授权 HTTP 连接的 routes[]。未知连接先 list_capabilities；无可用业务 route 时用 call_capability(sepzok-web, web_search) 查官方 API 再登记。禁止外站 URL、参数 url、未登记就 invoke。写操作须用户确认。',
      parameters: {
        type: 'object',
        properties: {
          connectionId: { type: 'string', description: '连接 id' },
          routes: {
            type: 'array',
            description: '要登记的 HTTP 路由，path 须为相对路径或与 baseUrl 同源',
            items: { type: 'object' },
          },
        },
        required: ['connectionId', 'routes'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'request_http_gateway',
      description:
        '需要用户添加 HTTP JSON 连接时调用：宿主弹出配置窗，用户确认后保存并授权 Agent。可预填 suggestedId / suggestedLabel / suggestedBaseUrl 与 hint。禁止传 token/headers/凭证；禁止只写散文让用户去设置。',
      parameters: {
        type: 'object',
        properties: {
          hint: {
            type: 'string',
            description: '给人看的一句为什么需要此连接',
          },
          suggestedId: { type: 'string', description: '建议的连接 id' },
          suggestedLabel: { type: 'string', description: '建议的显示名' },
          suggestedBaseUrl: {
            type: 'string',
            description: '建议的 http(s) baseUrl，可空',
          },
        },
        additionalProperties: false,
      },
    },
  },
]

export type GatewayAgentToolName =
  | 'list_capabilities'
  | 'call_capability'
  | 'read_provider_docs'
  | 'register_http_routes'
  | 'request_http_gateway'

const GATEWAY_TOOL_NAMES = new Set<string>([
  'list_capabilities',
  'call_capability',
  'read_provider_docs',
  'register_http_routes',
  'request_http_gateway',
])

export function isGatewayTool(name: string): name is GatewayAgentToolName {
  return GATEWAY_TOOL_NAMES.has(name)
}
