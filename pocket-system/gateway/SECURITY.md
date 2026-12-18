# Sepzok gateway — invoke security

This contract covers the Android embedded gateway (the product path), the iOS embedded gateway, and the desktop Node process used for development. The product surface is [docs/PRODUCT_SURFACE.md](../docs/PRODUCT_SURFACE.md).

## Trust boundary

Business credentials live in device-private storage:

- Desktop Node: `~/.zaoget/gateway/credentials.json`
- Android: app-private storage, reached through the `SepzokAndroid` bridge
- iOS: Keychain, reached through the `SepzokIos` bridge (see `apps/ios-shell`)

The light-app frame does not hold the host session secret or the pairing key. The desktop Node process listens on `127.0.0.1`. Other processes on that same machine can still read the desktop session key. The mobile product path is the embedded bridge on the phone.

## Principal

The host sets the caller:

- Desktop HTTP: the `X-Sepzok-Principal` header (`agent` or `app:{uuid}`)
- Mobile bridge: the same value is passed by the host page into native code

`/v1/invoke`, `/v1/confirm`, `/v1/capabilities`, and the matching bridge methods take that host-supplied principal. A principal field inside an untrusted body is ignored. The iframe bridge uses `app:{RunnerFrame.appId}`. The agent uses `agent`.

## Confirm token

The token binds `(principal, connectionId, name, argsHash)`. Its lifetime is 60 seconds and it is single-use. Writes, and HTTP routes that are not GET or HEAD, require a confirm step.

## Responses and audit

One HTTP response read stops at 64KB and is marked `truncated` past that. Agent tool results that go to a model are truncated to 64KB, and `token`, `password`, and `authorization` fields are redacted. The audit log redacts the same fields.

## Rate limit

Each principal may invoke at most 120 times per minute. Above that the call is rejected. On the desktop process the status is HTTP 429.

## Transport

| Where it runs | The one transport |
| --- | --- |
| Android app | `SepzokAndroid` bridge → embedded GatewayCore |
| iOS app | `SepzokIos` bridge → embedded GatewayCore |
| Desktop browser and other non-app hosts | loopback HTTP → Node `gateway/` |

A missing transport fails with an explicit error.

## Cross-app code reference

Studio can read a redacted summary of another app's code after the person grants `AppAccessGrant(summarize_code)` on the host page. That grant is stored in IndexedDB (`appAccessGrants`). It is separate from a gateway grant and from the host model connection. The light-app frame does not receive that summary bridge. Harness rules are loaded by Studio agent tools when a turn needs them.

## Outbound addresses (Node gateway)

`gateway/lib/http-target.mjs` checks invoke, streaming completion, and MCP HTTP before the request and again after every redirect.

- The scheme is `https`. A model server on this machine may use `http://127.0.0.1`, `http://localhost`, or `http://[::1]`.
- When a redirect changes hostname, credential headers (`Authorization` and headers taken from the stored credential) stay on the original host.
- An `https` endpoint the user configured, including a private address, is still contacted. The next hop after a hostname change keeps only the non-credential headers.

The Android embedded gateway's outbound check is separate work and is not described here.

## What the gateway is

The gateway calls routes that are registered on a connection. It is not an open URL proxy. Business API keys stay in the gateway store. The preview frame does not receive the capability bridge. A browser shortcut without the native bridge can run installed light apps and a local model key; the business-API host is the embedded gateway. A light app reads its own storage.
