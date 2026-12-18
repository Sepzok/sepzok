# Sepzok gateway

The gateway holds business API credentials on the device. Light apps and exported packages do not receive those credentials. Where product behavior is accepted is the Android app; see [docs/PRODUCT_SURFACE.md](../docs/PRODUCT_SURFACE.md). Trust rules are in [SECURITY.md](SECURITY.md).

## Implementations

| Implementation | Role | Transport |
| --- | --- | --- |
| Android `GatewayCore` (Kotlin) | Product path on the Android app | `SepzokAndroid.gatewayRpc` → `native://android-gateway` |
| iOS `GatewayCore` (Swift) | Same contract in the iOS project | `SepzokIos.gatewayRpc` → `native://ios-gateway` |
| Node process in this directory (`server.mjs`) | Desktop development | `http://127.0.0.1` only |

The three share one vocabulary: `connections`, `routes`, `grants`, principal, confirm token, rate limit, and truncation. Each platform has one transport. A missing transport fails with an explicit error.

### Android bridge

`gatewayRpc(secret, method, bodyJson)` methods: `health`, `pair`, `config.get`, `connections.toggle`, `connections.upsert`, `connections.delete`, `grants.upsert`, `grants.revoke`, `credentials.upsert`, `mcp.toolsRefresh`, `capabilities.list`, `confirm`, `invoke`, `audit.tail`, `audit.export`.

Implementation: `apps/mobile-shell/android/.../gateway/`.

### Connections

| connectionId | What it is |
| --- | --- |
| `pocket-llm` | Host model connection synced from Settings. OpenAI-compatible chat. Response cap 512KB. The connection is not deletable. |
| `demo-http` | Sample read-only HTTP route |
| A connection you add | HTTP, or remote MCP (`type: mcp`) over HTTPS. Tool names come from `tools/list`. See [MOBILE_MCP.md](MOBILE_MCP.md). |

A light app selects an authorized `connectionId`. It does not pass an arbitrary base URL. Hosted search and speech connections are part of the same contract; the open channel files in [docs/DISTRIBUTION.md](../docs/DISTRIBUTION.md) leave hosted-account features off.

Bundled demos with no key inside the package: `demo-ai-chat` and `demo-ai-chat-stream`. Further examples are files under `vendor/sepzok-samples`.

### Phone MCP

Settings accepts an `mcpServers` document with `url` and `headers`. Refresh is `POST /v1/mcp/refresh` or the bridge method `mcp.toolsRefresh`. Provider notes are in [docs/MOBILE_MCP_PROVIDER.md](../docs/MOBILE_MCP_PROVIDER.md). `npm run gateway:test` checks the desktop contract, including `test/fixture-mcp-server.mjs`. The Android acceptance path is the embedded gateway.

## Desktop development

```bash
npm run gateway
```

Default address: `http://127.0.0.1:18402`.

Config directory: `~/.zaoget/gateway/` (`config.json`, `credentials.json`, `audit.jsonl`, `session.json`), created on first run. [config.example.json](config.example.json) shows the shape.

On the Android app, business API calls go through the embedded gateway.
