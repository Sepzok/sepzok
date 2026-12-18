# Host plugins

Compile-time and gateway-declared modules that extend the Sepzok host SPA. Light apps run in a sandbox; they consume host services via `pocket.*` and may expose typed ports to other apps through scene wires.

Reconcile graph, tier table (core / default-on / default-off chrome), blocking hotspots, and “cost to split feature X”: [`HOST_PLUGIN_RECONCILE.md`](HOST_PLUGIN_RECONCILE.md).

## Three plugin tiers

| Tier | Examples | Register | Consume / provide |
|------|----------|----------|-------------------|
| Host plugin | `home-in-use`, `llm-chat-facade`, `conn-http:{id}` | Startup + gateway | `HOST_SPACES` inject |
| Host module | Draw, Voxel | `module-draw`, `module-voxel` | Embedded SPA (not iframe) |
| Light-app instance | Each `PocketApp` in RunView | `app:{id}` at mount only | `requestedCapabilities` / `ports` |

## Authoring rules

1. **Mutually exclusive surfaces** — one provider per exclusive space (`ui.home`, `ui.skin`, …). Use `ready()` selectors and `exclusivePriority` when needed.
2. **Host UI changes** — split core surface from chrome. Chrome plugins use `hostUserToggle` (default off). Views use `HostChromeSlot`, not shared default styling.
3. **Single truth** — UI reads `resolveActive*` / `injectHostService`, not selection prefs directly.
4. **Boot skeleton** — home/scene wait for the first reconcile (`useHostChromeReady`) before calling `resolveActiveHomeSurface`, so persisted prefs do not flash the wrong surface.
5. **Light apps** — declare `requestedCapabilities` for consume; `packageKey` + `ports` for provide. Port spaces are `app.port.{appId}.{portId}`. Host mailbox (`emit` / `publish` / `pull`) only. No iframe-to-iframe calls.

## Chrome vs core (Harness pattern)

- **Core** — default UX (e.g. centered home title).
- **Chrome** — optional layer injected at consumption boundary (`ui.home.header`, …).
- Toggle off → dispose chrome plugin → retract space.

## Agent UI plugins (companion page + quick commands)

标准 coding harness 保持干净；对话旁定制页与按需快捷指令是独立宿主插件：

| Plugin | Provides | Notes |
|--------|----------|-------|
| `companion-page` | `ui.companionPage` | One page beside chat; hidden when none open |
| `quick-commands` | `ui.quickCommands` | Visible command set; empty = no chrome |
| `agent-companion` | `ui.agentCompanion` | Requires both; `enter(stage)` links page + commands |

前两者互不 `requires`。联动只在组合插件。`agent-official` optional inject 这三份。轻应用附着 requires `agent-companion`。约定见 [`AGENT_PLUGINS.md`](AGENT_PLUGINS.md)。

## Capability → host space (consume)

| Connection | Host spaces |
|------------|-------------|
| `pocket-llm` | `llm.chat` |
| `pocket-speech` | `speech.asr`, `speech.tts`（facade；backend 由 `speechAsrPluginId` / `speechTtsPluginId` 路由） |
| `pocket-web` | `web.search`, `capability.http` |
| Online API | `cloud.api`（facade；backend 由 service profile 路由 `cloud-official` / `cloud-selfhost:{id}`；声明式云函数按函数自己的 `backendId` 选槽，未登录不回退） |
| Studio 创作方式 | `studio.harness`（facade；backend 为官方 / 本机加入的 pack；设置「创作方式」管理。见 [`studio-harness.md`](studio-harness.md)） |
| Other / dynamic | `capability.http` |

## Catalog vs runtime (light apps)

- **Settings catalog** — static scan of library apps (`buildLightAppCatalogRows`).
- **Runtime** — only the active RunView app registers `app:{id}`; unmount clears it.

## Gateway manifest (E1/E2)

L0 declarative manifests from Gateway (`hostPluginManifest.ts`). **Today: L0 only** — no downloadable executable modules. See [Future: signed entry (E3)](#future-signed-entry-e3) below.

### E2 rules (gateway)

- **Permissions whitelist** — `permissions[]` must map to allowed inject spaces and/or contribution anchors (`capability.http`, `web.search`, `ui.shell.tab`, `settings.nav`, …).
- **Blocked surfaces** — gateway plugins cannot `provide` exclusive UI spaces (`ui.home`, `ui.skin`, `llm.*`, …); official compile-time plugins only.
- **Layer** — gateway manifests limited to `L0` / `L1`.
- **Opt-in** — registered gateway plugins always get `hostUserToggle.defaultEnabled: false`.
- **Ready gate** — `ready()` requires Gateway paired (`isGatewayPaired()`); reconcile still enforces `requires[]`.
- **Priority cap** — `exclusivePriority` ≤ 40 for gateway plugins.
- **Contributions** — parsed from manifest JSON only when a matching permission exists; `gateway.hostPlugins` anchor is official-only.

## Future: studio harness `entry`

`zaoget-studio-harness` v1 **rejects** `entry` (executable worker). Same isolation + trust-store bar as E3 below. Until then, community packs are data only and `run` always uses the official kernel.

## Future: signed entry (E3)

**Status (2026-08): deferred.** Product chose **E1/E2 hardening only**; **E3 / E3a are not implemented**. Revisit before Gateway ships downloadable host-plugin code or third-party `apply()` modules.

### Why this stays on the roadmap

E1/E2 treats gateway host plugins as **declarative manifests** parsed and registered by the host. A future **E3** would add an **`entry`** (downloaded JS) that runs `apply(ctx)` in or near the host SPA — same trust tier as system code, **not** a light-app iframe sandbox.

Signing alone does not make that safe. It only proves a payload was not tampered with after a publisher signed it. It does **not** answer:

- Whether that publisher should be trusted on this device
- Whether the downloaded bundle matches the manifest (`entry` substitution)
- Whether an old, vulnerable signed version can be replayed
- Where code runs (host origin vs isolated worker / iframe)

### Security review summary (2026-08)

| Option | Recommendation |
|--------|----------------|
| **E3 full** — signed `entry` + host `import()` / `apply()` | **No-go** until execution isolation + manifest/bundle binding + trust store exist |
| **E3a** — signed **manifest only** (no code download) | **Consider later** with official trust anchor; smaller step than executable entry |
| **Current** — E1/E2 L0 + hardened parse/register | **Ship**; sufficient while `BUNDLED_GATEWAY_HOST_PLUGINS` is empty and Gateway has no host-plugin packages |

**E1/E2 hardening does not replace E3 decisions.** It reduces blast radius (opt-in toggles, blocked UI surfaces, permission whitelist, pairing gate) but still assumes **Gateway pairing is the trust boundary**.

### Open questions (decide before any E3 work)

1. **Trust anchor** — Official keys only vs per-gateway keys vs user-approved publishers?
2. **Revocation** — Blocklist, `minHostVersion`, max manifest age?
3. **Binding** — Canonical manifest bytes + `entrySha256` (or single signed bundle); reject URL-only trust
4. **Execution model** — Worker / separate origin iframe / pre-approved slot backends only; **no bare same-origin `import()`**
5. **API surface** — If `apply()` exists, whitelist operations (e.g. slot backend + contributions only); reconcile must re-check `provides` vs permissions
6. **Product** — Explicit “third-party host plugin” opt-in, source badge, audit in settings

### Pre-ship checklist (E3 or E3a)

Use as a gate; do not implement executable entry until all **E3 full** items pass review:

- [ ] Threat model written (official / gateway-signed / user-approved)
- [ ] Trust store + key rotation + revocation documented and tested
- [ ] Signature covers full canonical manifest (permissions, contributions, version fields)
- [ ] For executable entry: bundle hash bound to manifest; download verify before load
- [ ] Execution isolated from host SPA origin; penetration test on malicious `apply`
- [ ] parse → reconcile → apply enforce permissions at all three layers
- [ ] Regression tests: tampered manifest, swapped entry, replay downgrade, exclusive hijack
- [ ] User-visible consent and disable path

### Implementation pointers (when resumed)

- Schema: extend `HostPluginManifest` in `hostPluginManifest.ts` (`entry`, `signature`, `keyId`, …) — **not present today**
- Verify: new module (e.g. `hostPluginVerify.ts`); keep verify **fail-closed**
- Load: separate from `syncHostPluginInstances`; never register unverified plugins
- Docs: update this section with chosen trust model and ship date

## Related code

- Reconcile graph & cost model: [`HOST_PLUGIN_RECONCILE.md`](HOST_PLUGIN_RECONCILE.md)
- Reconcile: `src/lib/capability/reconcile.ts`
- Catalog UI: `src/components/HostPluginsSettingsPanel.tsx`
- Light-app instance: `src/lib/capability/lightAppInstance.ts`
- Home routing: `src/lib/capability/homeSurface.ts`
- Boot gate: `src/lib/capability/hostBootstrap.ts` + `src/hooks/useHostChromeReady.ts`
- Skin / brand-character routing: `src/lib/capability/appearanceSurface.ts`
- RunView bridge gating: `src/lib/capability/lightAppRuntimeBridges.ts` + `RunnerFrame`
- App grant blocking: `src/lib/capability/lightAppBlocking.ts`
- Scene wires: `src/lib/scene/sceneDesired.ts`
- Gateway manifest (E1): `src/lib/capability/hostPluginManifest.ts` + `plugins/hostPluginGateway.ts`
- dependsOn lint: `scripts/lint-host-plugin-deps.mjs`
- Extensibility contract (all pack kinds, not a marketplace): [`EXTENSIBILITY_CONTRACT.md`](EXTENSIBILITY_CONTRACT.md)

## RunView vs Studio preview (F2)

| Bridge | RunView (lightAppBridgeSource) | Studio preview |
|--------|--------------------------------|----------------|
| `pocket.capability` | Only when `requestedCapabilities` non-empty + gateway paired | Explicit `capabilityBridge` prop |
| `pocket.web` | When app requests `pocket-web` + `web-search` plugin applied | Same host-space gate |
| `pocket.share` | When source uses `pocket.share` or `acceptShare` + share plugin | Prop / default off |
| `pocket.lan` | When source uses `pocket.lan` | Same API; `isAvailable` probes native bridge or Vite `/__zaoget_lan/ok` |
| `pocket.ports` | When `ports[]` declared | Prop / default off |
| `pocket.remind` | When source uses `pocket.remind` | Host-space gate only |
