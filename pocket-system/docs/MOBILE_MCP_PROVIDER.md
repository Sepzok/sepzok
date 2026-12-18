# 手机端 MCP 提供方契约

MCP（`tools/list` → 同一套 `routes[]`）是目录**方言**：对方只给 `mcpServers` JSON 时仍走这条。默认执行面是命名 HTTP 路由；机器表与说明书见 [`PROVIDER_AGENT_INDEX.md`](PROVIDER_AGENT_INDEX.md)。不要把「必须提供 MCP」写成接入前提。

给愿意配合本应用 / 安装包的厂商：**专为手机设计的远程 MCP**，不是桌面本机进程包的换皮。

Sepzok 在设备内网关做 **MCP 客户端**（出站 HTTPS）。凭证进 Gateway，不进轻应用或导出包。

客户端互操作细节：[`gateway/MOBILE_MCP.md`](../gateway/MOBILE_MCP.md)。

## 交付物

1. **托管的 HTTPS MCP 服务**（Streamable HTTP，JSON 响应）  
2. **手机端安装 JSON**（`url` + `headers` 模板，token 占位）  
3. 面向「小屏、弱网、Agent 设计轻应用 + 轻应用运行时调用」优化的 tool 面  

## 运输与协议

- 唯一运输：Streamable HTTP（单一 `url`）  
- 必须实现：`initialize`、`tools/list`、`tools/call`  
- 无状态 / 短会话（适配手机杀进程）  
- P0 Sepzok **不支持 SSE**；若只提供 SSE，视为不兼容  
- 若另有桌面本机进程版，须与手机端安装说明 **分开**，避免用户往手机粘 `command`/`npx` 配置  

## 鉴权

- 用户安装：`url` + `headers`（推荐 `Authorization: Bearer <PAT>`）  
- Token 可吊销 / 轮换  
- 禁止把长期密钥编进轻应用或官方 `*.zaoget.json`  
- OAuth 浏览器跳转为后置能力；P0 用预发 PAT / API Key  

## 安装片段示例

```json
{
  "mcpServers": {
    "vendor-name": {
      "url": "https://mcp.vendor.example/mcp",
      "headers": {
        "Authorization": "Bearer <USER_TOKEN>"
      }
    }
  }
}
```

- 只要 `url` / `headers`；不要 `command` / `args` / `env`  
- `vendor-name` 用稳定 id（小写、连字符），便于 grant 与 `requestedCapabilities`  

## Tool 原则（手机场景）

1. 少而稳（建议 ≤10，非协议强制）  
2. 每个 tool 完整 `inputSchema`  
3. 描述写给「在手机上设计/运行轻应用」的模型与用户；P0 Sepzok 默认只向 Agent 注入短描述 + schema（长描述信任开关为后续）  
4. 读写分名：`list_*` / `get_*` / `search_*` vs `create_*` / `update_*` / `delete_*`（便于确认写操作）  
5. 禁止参数传任意上游 URL（防 SSRF / 通用代理）  
6. 分页、小响应（流量与网关截断）  
7. 稳定错误码 + 短 message  
8. 写入幂等（弱网重试）  

## 双用途

| 用途 | 提供方保证 |
| --- | --- |
| 设计时 Studio Agent | `tools/list` 的 name / description / schema 足够生成 `pocket.capability.invoke(connectionId, toolName, { arguments })` |
| 运行时轻应用 | `tools/call` 行为稳定；同名 tool 不随意做破坏性改参 |

可选：附无密钥的最小调用示例，供 Sepzok 平台示例索引引用。

## 安全

- 按 token 租户隔离与 rate limit  
- Tool 描述勿诱导模型外泄密钥  
- 写操作须服务端鉴权  
- 日志脱敏 token  

## 联调验收

Sepzok 客户端就绪后：

1. 公网/可达 `url` 上可 `initialize` + `tools/list`  
2. 错误 token → HTTP 401（可诊断）  
3. 至少一个只读 tool、一个写入 tool  
4. 官方给出上述安装 JSON（token 占位）  
5. APK：安装 → 授权 Agent → list 见 schema → 授权测试轻应用 → invoke 成功  

## 参考实现

## 明确不要做

- 把「装 npm / 本机进程」当手机主路径  
- 要求轻应用直连你们域名持钥  
- 桌面进程配置与手机 `url` 配置混成一份不说明  
- 在 MCP 参数里接收用户任意 URL 去服务端抓取  

