import type { CapabilityPackage } from '../types.ts'
import { findProtocolWire } from '../../llm/protocolWireRegistry.ts'
import { webSearchCapabilityOn } from '../../webSearch/shipped.ts'

const CHAT_WIRE = findProtocolWire('chat_completions')

const MCP_EXAMPLE = `{
  "mcpServers": {
    "vendor-name": {
      "url": "https://mcp.vendor.example/mcp",
      "headers": {
        "Authorization": "Bearer <USER_TOKEN>"
      }
    }
  }
}`

export const CAPABILITY_PACKAGES: CapabilityPackage[] = [
  {
    id: 'sepzok-llm',
    kind: 'official',
    title: '宿主 LLM',
    summary: '轻应用走网关 sepzok-llm；Studio Agent 仍直连宿主模型。同步失败会记入连接状态。',
    connectionType: 'http',
    provider: CHAT_WIRE?.gatewayProvider ?? '',
    suggestedConnectionId: 'sepzok-llm',
    needsCredential: true,
    credentialHint: '由设置 → AI 同步，勿在包里填 Key',
    hostSyncId: 'sepzok-llm',
    draft: {
      type: 'http',
      provider: CHAT_WIRE?.gatewayProvider ?? '',
      label: '宿主 LLM（对话补全接口）',
      routes: [
        {
          name: 'chat_completions',
          method: 'POST',
          path: CHAT_WIRE?.gatewayPath ?? '',
          readOnly: true,
          confirmRequired: false,
          invokeStyle: 'openai_chat',
        },
      ],
    },
  },
  {
    id: 'sepzok-reply',
    kind: 'official',
    title: '本机短答',
    summary: '轻应用走网关 sepzok-reply。须已下载本机模型。',
    connectionType: 'http',
    provider: 'ondevice_llm',
    suggestedConnectionId: 'sepzok-reply',
    needsCredential: false,
    credentialHint: '由设置 → 本机模型同步',
    hostSyncId: 'sepzok-reply',
    draft: {
      type: 'http',
      provider: 'ondevice_llm',
      label: '本机短答',
      routes: [
        {
          name: 'chat_completions',
          method: 'POST',
          path: CHAT_WIRE?.gatewayPath ?? '',
          readOnly: true,
          confirmRequired: false,
          invokeStyle: 'openai_chat',
        },
      ],
    },
  },
  {
    id: 'sepzok-web',
    kind: 'official',
    title: '联网搜索',
    summary: 'Sepzok 云 / 腾讯 WSA。Key 留云端，本机只同步 session。',
    connectionType: 'http',
    provider: 'zaoget_web_search',
    suggestedConnectionId: 'sepzok-web',
    needsCredential: true,
    credentialHint: '登录线上服务后同步',
    hostSyncId: 'sepzok-web',
    draft: {
      type: 'http',
      provider: 'zaoget_web_search',
      label: '联网搜索（Sepzok 云）',
      routes: [
        {
          name: 'web_search',
          method: 'POST',
          path: '/web-search',
          readOnly: true,
          invokeStyle: 'json_body',
        },
        {
          name: 'news_headlines',
          method: 'POST',
          path: '/web-search/news',
          readOnly: true,
          invokeStyle: 'json_body',
        },
      ],
    },
  },
  {
    id: 'sepzok-speech',
    kind: 'official',
    title: '豆包语音',
    summary: '合成 / 识别经 Sepzok 云。Key 留云端。',
    connectionType: 'http',
    provider: 'zaoget_speech',
    suggestedConnectionId: 'sepzok-speech',
    needsCredential: true,
    credentialHint: '登录线上服务后同步',
    hostSyncId: 'sepzok-speech',
    draft: {
      type: 'http',
      provider: 'zaoget_speech',
      label: '豆包语音（Sepzok 云）',
      routes: [
        {
          name: 'speech_synthesis',
          method: 'POST',
          path: '/speech/tts',
          readOnly: true,
          invokeStyle: 'json_body',
        },
        {
          name: 'speech_recognize',
          method: 'POST',
          path: '/speech/asr',
          readOnly: true,
          invokeStyle: 'json_body',
        },
      ],
    },
  },
  {
    id: 'template-http-json',
    kind: 'template',
    title: 'HTTP JSON 接口',
    summary: '无密钥模板。安装时填写本机 baseUrl；可用 json_map 改字段名。',
    connectionType: 'http',
    provider: 'http',
    suggestedConnectionId: 'http-json',
    needsCredential: false,
    draft: {
      type: 'http',
      provider: 'http',
      label: 'HTTP JSON',
      baseUrl: 'https://httpbin.org',
      routes: [
        {
          name: 'get_ip',
          method: 'GET',
          path: '/ip',
          readOnly: true,
        },
        {
          name: 'echo_json',
          method: 'POST',
          path: '/post',
          readOnly: true,
          invokeStyle: 'json_map',
          jsonMap: { fields: { q: 'query' } },
          description: '示例：把 body.q 改名为 query 再 POST',
        },
      ],
    },
  },
  {
    id: 'template-mcp',
    kind: 'template',
    title: '手机端 MCP',
    summary: '远程 Streamable HTTP。粘贴 url + headers；不支持本机进程。',
    connectionType: 'mcp',
    provider: 'mcp',
    suggestedConnectionId: 'mcp',
    needsCredential: true,
    credentialHint: 'Authorization: Bearer <PAT>，只存在本机服务',
    mcpInstallExample: MCP_EXAMPLE,
    draft: {
      type: 'mcp',
      provider: 'mcp',
      label: '手机端 MCP',
      routes: [],
    },
  },
]

export function listCapabilityPackages(): CapabilityPackage[] {
  return CAPABILITY_PACKAGES.filter(
    (p) => p.id !== 'sepzok-web' || webSearchCapabilityOn(),
  )
}

export function getCapabilityPackage(id: string): CapabilityPackage | undefined {
  return CAPABILITY_PACKAGES.find((p) => p.id === id)
}

export function officialHostPackages(): CapabilityPackage[] {
  return CAPABILITY_PACKAGES.filter(
    (p) =>
      p.kind === 'official' &&
      (p.id !== 'sepzok-web' || webSearchCapabilityOn()),
  )
}

export function communityTemplates(): CapabilityPackage[] {
  return CAPABILITY_PACKAGES.filter((p) => p.kind === 'template')
}
