# 提供方 Agent 索引

执行面仍是设备内网关 + 轻应用 `capability.invoke`（命名 HTTP 路由）。提供方可在自己的源上放**机器路由表**和**给人读的说明书**；网关拉目录、持钥、确认。两份文件都是可选的。没有说明书不是未适配，也不是连接失败。

MCP（`tools/list`）是目录**方言**：对方只给 `mcpServers` JSON 时仍走现有刷新。不要把 MCP 当成默认发现协议。契约见 [`MOBILE_MCP_PROVIDER.md`](MOBILE_MCP_PROVIDER.md)。

## 分层（Studio 按需选用，不是网关静默探测）

禁止 `llms.txt` → OpenAPI → `robots.txt` → 搜索 → MCP 自动换源。

1. **执行底**：HTTP 模板里的 `routes[]`。没有提供方文件也能对已登记的 name 做 invoke。
2. **机器路由表（可选）**：`GET /.well-known/agent-capabilities.json`，或模板钉死的 `agentIndexUrl`。字段对齐网关 `GatewayRouteInfo`。有则刷新 `routes[]`。404 / 无索引 URL = `index_absent`：连接仍可用，routes 用模板底。
3. **说明书（可选）**：`llms.txt` 或表里 `docs[]` 声明的同源相对路径。没有就不提供散文；有 schema 就用 schema。Studio `read_provider_docs` 只拉已声明路径。
4. **`robots.txt`**：只给站外爬虫。安装与刷新都不读。
5. **未知连接（仅 Studio）**：已授权 HTTP 连接但没有可用业务 route / 没有说明书时，用已有联网搜索查该 `baseUrl` 的官方 API，再经 `register_http_routes` 把**同源相对 path** 登记进该连接。搜索结果不能直接 invoke。网关刷新路径不得搜网。

## 机器表形状

`Content-Type: application/json`。顶层：

```json
{
  "routes": [
    {
      "name": "list_events",
      "method": "GET",
      "path": "/calendar/v3/calendars/primary/events",
      "readOnly": true,
      "confirmRequired": false,
      "invokeStyle": "json_body",
      "description": "",
      "inputSchema": { "type": "object" }
    }
  ],
  "docs": [{ "path": "/llms.txt" }]
}
```

- `name` 必有。`invokeStyle` 只认网关已登记的 HTTP 风格（本波 fixture 用 `json_body`）。`mcp_tools_call` 与 MCP `tools/call` 信封一律拒绝。
- `path` 必须是相对路径（以 `/` 开头），禁止绝对 URL、禁止参数里带任意上游 `url`。
- 写入（POST/PUT/PATCH/DELETE）默认 `confirmRequired`，除非表里显式 `readOnly: true`。
- `docs[].path` 必须是同源相对路径。

## 索引 URL

- 默认：从该连接 `baseUrl` 的 origin 拼 `/.well-known/agent-capabilities.json`。
- 拆源（调用根与文档根不同源）：只允许**能力模板安装时钉死** `agentIndexUrl`。之后刷新只打这一处。用户改 `baseUrl` 不得静默改索引 URL。
- 未钉死的跨源 `agentIndexUrl` 拒绝（`index_cross_origin`），不要从 API 根改去文档根。

## 刷新结果（网关，短活）

| 情况 | 码 | 连接 | routes |
|------|----|------|--------|
| 无索引 URL / 404 | `index_absent` | 仍 `active`，`type` 仍 `http` | 模板底 |
| 非 JSON / 校验失败 | `index_invalid` | 不 `failed` | 上次成功或模板底 |
| 未钉死跨源 | `index_cross_origin` | 同上 | 同上 |
| 表合法 | 刷新成功 | `http` | 表里的 `routes[]` |

禁止静默改走 MCP，禁止 `mcp \|\| index \|\| template` 换协议装成功。

## 未知连接登记

`register_http_routes`：`connectionId` + `routes[]`。path 必须与该连接 `baseUrl` 同源（相对 path 或同 origin）。拒绝其它 host、绝对外站 URL、参数 `url`、未知 `invokeStyle`。写操作须用户确认，不能 Agent 默默改目录。登记前对该 name 的 invoke 必须失败。

未授权联网搜索时回可诊断错误，不得改走通用 URL 代理或让模型自己 `fetch`。

## 本仓 fixture

- `gateway/test/fixtures/provider-index/google-calendar/`：只有 well-known JSON，没有 `llms.txt`（云 REST 常态）。
- `gateway/test/fixtures/provider-index/obsidian-local-rest/`：JSON + `llms.txt`（有说明书）。

fixture 目录名只给测试用。轻应用可见文案、平台示例抄进应用的字符串写「已授权的日历连接 / 笔记库连接」+ `connectionId`，不要写第三方品牌。

本波不引入外部 SDK，不加官方能力包。

## 用户路径

设置里配连接和钥匙 → 授权。不出现「MCP / 文档索引」模式开关。

创作页可粘贴或扫描 HTTP JSON 分享文本/二维码并确认保存（凭证不进 Agent）。第三方格式见 [`HTTP_GATEWAY_SHARE.md`](HTTP_GATEWAY_SHARE.md)。
