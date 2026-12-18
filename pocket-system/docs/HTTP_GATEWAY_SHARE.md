# HTTP JSON 网关分享格式

第三方把 **HTTP JSON** 连接参数做成一段文本或二维码，用户在随造创作页粘贴或发图即可预填并确认保存。凭证只进本机网关，不会发给创作 Agent。

本格式**只**覆盖 HTTP JSON（`provider: http`）。手机端 MCP 见 [`MOBILE_MCP_PROVIDER.md`](MOBILE_MCP_PROVIDER.md)。

机器路由表与说明书见 [`PROVIDER_AGENT_INDEX.md`](PROVIDER_AGENT_INDEX.md)。

## 两种合法写法

文本与二维码使用**同一载荷**。

### 1. 前缀串（推荐放进二维码）

```
sepzok-http-gateway:v1:{"sepzokHttpGateway":"v1","id":"vendor-cal","label":"日历","baseUrl":"https://api.example.com","auth":{"type":"bearer","token":"<USER_TOKEN>"}}
```

前缀固定为 `sepzok-http-gateway:v1:`，后面紧跟一段 JSON（可 minify）。

### 2. 纯 JSON（适合粘贴）

顶层必须有 `"sepzokHttpGateway": "v1"`：

```json
{
  "sepzokHttpGateway": "v1",
  "id": "vendor-cal",
  "label": "日历",
  "baseUrl": "https://api.example.com",
  "auth": {
    "type": "bearer",
    "token": "<USER_TOKEN>"
  }
}
```

## 字段（v1）

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `sepzokHttpGateway` | 纯 JSON 时必填 | 固定 `"v1"`。前缀串可省略，解析器会补上 |
| `baseUrl` | 是 | `http:` / `https:` API 根；末尾 `/` 可有可无 |
| `id` | 否 | 连接 id：`^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$` |
| `label` | 否 | 显示名 |
| `auth` | 否 | 见下 |
| `routes` | 否 | 命名路由数组；省略则用宿主 HTTP JSON 模板底 |
| `agentIndexUrl` | 否 | 机器路由表 URL；默认与 `baseUrl` 同源 |
| `agentIndexPinned` | 否 | `true` 时允许安装时钉死跨源索引 URL |

### `auth`

```json
{ "type": "bearer", "token": "<TOKEN>" }
```

或：

```json
{
  "type": "headers",
  "headers": {
    "Authorization": "Bearer <TOKEN>",
    "X-Api-Key": "<KEY>"
  }
}
```

### `routes` 项

与网关 `GatewayRouteInfo` 对齐，例如：

```json
{
  "name": "list_events",
  "method": "GET",
  "path": "/v1/events",
  "readOnly": true,
  "invokeStyle": "json_body",
  "description": "列出事件"
}
```

- `name` 必填
- `path` 须为相对路径（以 `/` 开头），禁止绝对 URL
- 写入类方法默认应由提供方标 `confirmRequired`（宿主也会按方法推断）

## 生成二维码

把**前缀串**（写法 1）整段编码为 QR（UTF-8）。用户在创作页把码图当附件发送，或扫码得到同一字符串后粘贴。

示例（Node，需自行安装 `qrcode`）：

```js
import QRCode from 'qrcode'

const payload =
  'sepzok-http-gateway:v1:' +
  JSON.stringify({
    sepzokHttpGateway: 'v1',
    id: 'vendor-cal',
    label: '日历',
    baseUrl: 'https://api.example.com',
    auth: { type: 'bearer', token: process.env.USER_TOKEN },
  })

await QRCode.toFile('gateway.png', payload, { errorCorrectionLevel: 'M' })
```

## 安全

- 含 token / headers 的文本与二维码等价于钥匙。只给需要安装的用户，不要发到公开聊天或论坛。
- 随造创作页会在**发给 Agent 之前**识别并拦截该格式，改为弹窗让用户确认保存；完整载荷与钥匙不会进入模型上下文。
- 用户取消保存则不写入本机网关。

## 拒绝的内容

解析器会拒绝（勿混用）：

- `mcpServers` / 手机端 MCP 安装 JSON
- 非本格式字段（如顶层 `db` / `uid`）
- `command` / `args` / stdio 本机进程
- 非 `http:` / `https:` 的 `baseUrl`
- 未钉死的跨源 `agentIndexUrl`
- 无 `sepzokHttpGateway` 且无前缀的普通 JSON / 普通 URL 散文（交给用户与 Agent 对话，不自动弹窗）
