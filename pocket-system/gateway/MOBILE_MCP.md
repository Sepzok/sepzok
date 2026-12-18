# 手机端 MCP — 客户端最小互操作（P0）

Sepzok 在 **APK 设备内网关** 上作为手机端 MCP **客户端**出站调用。桌面 Node 仅契约对照，不是产品正路径。

## 运输

- **仅 Streamable HTTP**：对安装配置中的 `url` 发 `POST`
- 请求头：
  - `Accept: application/json, text/event-stream`
  - `Content-Type: application/json`
  - `MCP-Protocol-Version: 2024-11-05`
  - 另加 credential 中的 `headers`（如 `Authorization`）
- **响应**：P0 要求 `Content-Type: application/json` 的单条 JSON-RPC  
  若返回 `text/event-stream`（SSE）→ **明确错误**，不静默降级
- 不支持本机进程 / stdio / `command`+`npx` 安装

## JSON-RPC 方法

客户端会调用：

1. `initialize`（每次 list/call 前可重做，适配杀进程）
2. 可选 `notifications/initialized`（失败可忽略）
3. `tools/list`
4. `tools/call`（`params.name` + `params.arguments`）

## 安装配置

```json
{
  "mcpServers": {
    "vendor-name": {
      "url": "https://mcp.example.com/mcp",
      "headers": {
        "Authorization": "Bearer <TOKEN>"
      }
    }
  }
}
```

- 必须有 `url`（http/https）
- `headers` 写入 credential `type: "headers"`，不进轻应用导出包
- 仅含 `command` / `args` / `env` → 安装拒绝

## 路由与确认

- `tools/list` 结果缓存为 connection `routes[]`（`name` = tool name）
- 名称匹配 `list_` / `get_` / `search_` / `read_` 等 → `readOnly: true`，默认不强制确认
- 其余 → `confirmRequired: true`
- 未知 tool 的 invoke → **明确失败**（可提示刷新工具），禁止静默乱调

## Fixture

契约测试：`gateway/test/fixture-mcp-server.mjs`（`list_notes` 只读、`create_note` 写入）。

## 提供方

见仓库 [`docs/MOBILE_MCP_PROVIDER.md`](../docs/MOBILE_MCP_PROVIDER.md)（专为手机 / Sepzok APK）。
