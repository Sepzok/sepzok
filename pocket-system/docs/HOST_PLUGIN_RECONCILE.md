# Host plugin reconcile — graph, tiers, and cost model

给 Agent / PR / 架构评审用：官方插件的 **dependsOn / provides** 关系、**blocking** 热点、以及「再拆一个功能」要付多少 **reconcile 税**。

Companion doc: [`HOST_PLUGINS.md`](HOST_PLUGINS.md)（authoring rules、gateway E1/E2）。实现锚点：`src/lib/capability/reconcile.ts`、`plugins/registerOfficial.ts`。

**Scope (2026-08-24):** compile-time 官方插件约 **69** 个（`registerOfficialHostPlugins()`，含 `ui.mascot.switcher` 三选一 + `cloud-api` facade/backends + `device-activity` + `ime-pinyin`），外加运行时 **`app:{id}`**（[`lightAppInstance.ts`](../src/lib/capability/lightAppInstance.ts)）与 gateway 动态插件。Reconcile/catalog MVP 已落地（commit `a191e675`：blocking reason、light-app catalog、`reconcile.test.ts`）。`dependsOn` 在 catalog 里是 **UI 树边**；运行时生效的是 `requires[]` / `inject.required[]`。speech ASR/TTS 与 cloud API 已与 LLM 对齐为 facade + slot backend。

---

## 1. dependsOn / provides 简图

图例：

- **实线** — 运行时 `requires` 或 `inject.required`（缺 → `missing_service`）
- **虚线** — catalog `dependsOn`（设置页树；不单独阻塞）
- **粗框子图** — 互斥槽（`EXCLUSIVE_SERVICE_IDS`；多候选 → `exclusive_blocked`）
- **account 枢纽** — 高频 `missing_service` 来源
- **UI 选举** — 高频 `exclusive_blocked` / `ready_but_not_desired` 风险

```mermaid
flowchart TB
  subgraph CORE["不可拆（非插件）"]
    GW["GatewayCore + client transport"]
    REC["reconcile + context + input"]
    RT["AppRouter / RunView / Settings 壳"]
  end

  subgraph L0_ALWAYS["L0 · ready≈always · 默认 desired"]
    LAR["light-app-runtime<br/>provides runtime.light-app"]
    LAI["app:id runtime<br/>mount in RunView only"]
    SMIC["speech-mic<br/>provides speech.mic"]
    SIME["speech-ime<br/>provides speech.ime"]
    IPY["ime-pinyin<br/>provides ime.pinyin · requires speech.ime"]
    SFASR["speech-asr-facade<br/>provides speech.asr · slot facade"]
    SFTTS["speech-tts-facade<br/>provides speech.tts · slot facade"]
    HARN["harness-official<br/>provides harness.rules"]
    DEV["device-* · notify-remind · share-send"]
    STABS["shell-tabs → ui.shell.tabs"]
    SNav["shell-nav-chrome<br/>requires ui.shell.tabs"]
    FAC["llm-chat-facade<br/>provides llm.chat · slot facade"]
    SFAC["slm-chat-facade<br/>provides slm.chat · slot facade"]
    CFAC["cloud-api-facade<br/>provides cloud.api · slot facade"]
  end

  subgraph CLOUD_BACK["cloud.api backends · 非互斥"]
    COFF["cloud-official · ready: baked API"]
    CSELF["cloud-selfhost:{id} · ready: 该台自建 URL"]
  end

  subgraph ACCOUNT["account 枢纽"]
    ACC["account<br/>provides account.session<br/>inject→cloud.api"]
  end

  subgraph LLM_BACK["LLM backends · slot llm.chat · 非互斥"]
    LL["llm-local · ready: apiKey"]
    LO["llm-online · inject→account.session"]
  end

  subgraph SLM_BACK["SLM backends · slot slm.chat"]
    OD["llm-ondevice-llamacpp · ready: model · parent slm-chat-facade"]
  end

  subgraph AGENT_STUDIO["Agent / Studio 链"]
    AG["agent-official<br/>inject→llm.chat"]
    STU["studio-official<br/>inject→agent.runtime<br/>provides studio.surface · 互斥"]
  end

  subgraph CLOUD_CAP["L2 · 强依赖 account.session"]
    WSA["speech-asr · speech.asr.cloud<br/>requires speech.mic + account"]
    WST["speech-tts · speech.tts.cloud<br/>requires account"]
    WS["web-search · requires account"]
  end

  subgraph SPEECH_OD["speech 本机变体"]
    ASR1["speech-asr-ondevice-light/zh<br/>requires speech.mic"]
    TTS1["speech-tts-ondevice-*<br/>requires 无"]
  end

  subgraph VISION_OD["vision 本机"]
    IMG["image-ondevice-facade / sdcpp<br/>provides image.generate"]
    OCR["ocr-ondevice-facade / rapid<br/>provides vision.ocr"]
  end

  subgraph CONN["条件就绪 · ready 看网关配置 / 会话"]
    CH["conn-http · ready: 有用户 HTTP 连接"]
    CM["conn-mcp · ready: 有 mcp 连接"]
  end

  subgraph MOD["一级模块"]
    Q["module-p3d · requires llm.chat · ready: p3dGranted"]
    P["module-play · requires llm.chat"]
  end

  subgraph EX_HOME["ui.home · 7+ 候选 · selection"]
    HI["home-in-use"]
    HV["home-v1…v6"]
  end

  subgraph EX_SKIN["ui.skin · 10 候选"]
    SK["skin-plain…terminal-dark"]
    SU["skin-user"]
  end

  subgraph EX_MASC["ui.mascot · selection"]
    MB["mascot-bun"]
    MU["mascot-user / 社区包"]
  end

  subgraph EX_SWITCH["ui.mascot.switcher · 3 候选 · selection"]
    SR["mascot-switcher-recents"]
    SC["mascot-switcher-cover"]
    SS["mascot-switcher-slide"]
  end

  subgraph EX_STCH["ui.studioChrome · 2 候选 · requires studio.surface"]
    SCR["studio-chrome-rail"]
    SCM["studio-chrome-mascot"]
  end

  subgraph SHELL_TABS["底栏 tab 插件 · multicast"]
    TH["tab-home"]
    TL["tab-library"]
    TD["tab-discover"]
    TS["tab-settings"]
    TW["tab-app-workbench<br/>hostUserToggle default OFF"]
  end

  subgraph CHROME_OFF["默认-off chrome"]
    HEH["home-in-use-editorial-header<br/>provides ui.home.header"]
  end

  GW --> REC
  REC --> L0_ALWAYS
  LAR --> LAI
  FAC --> AG
  AG --> STU
  CFAC --> COFF
  CFAC --> CSELF
  CFAC --> ACC
  ACC --> LO
  ACC --> WSA
  ACC --> WST
  ACC --> WS
  SMIC --> WSA
  SMIC --> ASR1
  SFASR --> WSA
  SFASR --> ASR1
  SFTTS --> WST
  SFTTS --> TTS1
  STU --> SCR
  STU --> SCM
  STABS --> SNav
  STABS --> TH & TL & TD & TS & TW
  HI -.-> HEH
  FAC --> Q & P
```

### 1.1 Blocking 热点

| 节点 | 典型 `HostPluginBlockingReason` | 触发条件 |
|------|-----------------------------------|----------|
| **`account`** | `missing_service` → `account.session` | 非 cloud build / 未同意协议 / 未登录；拖累 `llm-online`、`speech-asr/tts`、`web-search` |
| **`llm-chat-facade`** | 下游 `missing_service` → `llm.chat` | facade 未 apply 时 `agent-official`、`module-p3d/play` 进不了 desired |
| **`agent-official`** | `missing_service` → `agent.runtime` | `studio-official`、Studio chrome 链断 |
| **`studio-official`** | `missing_service` → `studio.surface` | `studio-chrome-*` 的 `requires` 不满足 |
| **`speech-mic`** | `missing_service` → `speech.mic` | 云 ASR / 本机 ASR 变体均依赖 |
| **`ui.home`（7 选一）** | `exclusive_blocked` / `ready_but_not_desired` | 新 home 插件 `ready()` 写宽、或忘记 `activeHomePluginId` 守卫 |
| **`speech.asr` / `speech.tts` 后端未就绪** | `host slot unavailable` / wired not ready | facade 已 applied，但选中 backend 未 ready（未登录 / 未装包） |
| **`ui.skin`（10 选一）** | 同上 | `activeSkinId`；`skin-user` 与 builtin 互斥 |
| **`ui.studioChrome`（2 选一）** | 同上 | `activeStudioChromeId`；默认 `studio-chrome-mascot` |
| **`conn-http` / `conn-mcp`** | `not_ready` | 网关无对应连接实例 |
| **`tab-app-workbench`** | `toggle_off` | 唯一官方 `hostUserToggle.defaultEnabled: false` 的底栏 tab |
| **gateway 动态插件** | `exclusive_blocked` / `toggle_off` | `exclusivePriority` ≤ 40；默认全关 |

**说明：** home / skin / mascot 靠 `ready(input)` 绑 pref，正常只有一个进 `desired`。speech 变体不再互斥占槽：`ready()` 表示 backend 可用，调用由 facade + `speechAsrPluginId` / `speechTtsPluginId` 路由。`exclusive_blocked` 多见于 **ready 写错**、**gateway 抢槽**、或 **exclusivePriority 选举**（见 `reconcile.test.ts`）。

### 1.2 互斥槽（`EXCLUSIVE_SERVICE_IDS`）

| Space | 官方竞争者 | 选举方式 |
|-------|------------|----------|
| `ui.home` | `home-in-use`, `home-v1…v6` | `activeHomePluginId` + `ready()` |
| `ui.skin` | `skin-*`, `skin-user` | `activeSkinId` |
| `ui.mascot` | `mascot-bun`, `mascot-user`, 社区包 | `activeMascotId` |
| `ui.studioChrome` | `studio-chrome-rail`, `studio-chrome-mascot` | `activeStudioChromeId` |
| `studio.surface` | `studio-official`（官方仅一个） | apply + inject 链 |
| `speech.asr` | `speech-asr-facade` | facade；backend 由 `speechAsrPluginId` 路由 |
| `speech.tts` | `speech-tts-facade` | facade；backend 由 `speechTtsPluginId` 路由 |

---

## 2. 三层分类：不可拆核心 / 默认-on / 默认-off chrome

定义：

- **默认-on** — 无 `hostUserToggle`，或 `defaultEnabled: true`；`ready()` 通过即进 `desired`
- **默认-off chrome** — `hostUserToggle.defaultEnabled: false` 的可选装饰层
- **selection** — 互斥候选，通过 pref + `ready()` 选一个（不是 toggle off，但是「多选一」）

### 2.1 不可拆核心（今天不是 host plugin）

| 组件 | 为何不可拆 | 与插件边界 |
|------|------------|------------|
| **GatewayCore**（Kotlin/Swift）+ `gateway/client.ts` | 凭证、grants、invoke 唯一真相 | 连接**实例**可 declarative 插件化 |
| **`reconcile` + `context` + `collectHostRuntimeInput`** | 路由总线 | — |
| **`startHostPluginRuntime` + boot gate** | 首屏 skeleton 防闪（`useHostChromeReady`） | — |
| **AppRouter / 视图切换** | 产品骨架 | 只把 **surface** 交给 `ui.*` inject |
| **RunView / RunnerFrame / 轻应用沙箱** | 安全与交付面 | `light-app-runtime` 仅 provide space |
| **SettingsView / LibraryView / Discover 页** | 硬编码 React 视图 | **缺口**：整页未 plugin 化 |
| **画素材 / 方块世界嵌入** | 一级模块宿主 | `module-*` 只 provide 入口 space |
| **底栏 UI 渲染** | 读 `ui.shell.tabs` inject | tab **定义**已是插件 |
| **Onboarding 壳** | 部分走 `account` 的 `startup.gate` | 非完整插件 |

### 2.2 默认-on 官方插件（`registerOfficial` 已注册）

| 分组 | plugin id | provides / 作用 | manageMode | 备注 |
|------|-----------|-----------------|------------|------|
| 运行时 | `light-app-runtime` | `runtime.light-app` | core | 轻应用前提 |
| LLM | `llm-chat-facade` | `llm.chat` facade | core | `settingsVisible: false`；不挂本机 SLM |
| | `llm-local` / `llm-online` | 各 backend space | conditional | online 要 session |
| Cloud | `cloud-api-facade` | `cloud.api` facade | core | `settingsVisible: false`；官方云函数 / 自建并列 |
| | `cloud-official` / `cloud-selfhost` / `cloud-selfhost:{id}` | 各 backend space | conditional | official 要 baked URL；每台自建单独 URL + 会话；动态 id 不进设置 catalog |
| SLM | `slm-chat-facade` | `chat.reply` facade | core | `settingsVisible: false` |
| | `llm-ondevice-llamacpp` | `chat.ondevice` | conditional | 短答走 pocket-slm；Studio 选 4B 时 llm.chat 也走这里 |
| Agent | `agent-official` | `agent.runtime` | core | inject `llm.chat` |
| Studio | `studio-official` | `studio.surface` | core | inject `agent.runtime` |
| Harness | `harness-official` | `harness.rules` | core | |
| Speech 基座 | `speech-mic` | `speech.mic` | core | |
| 输入法 | `speech-ime` | `speech.ime` | core | 系统键盘槽 |
| | `ime-pinyin` | `ime.pinyin` | core | requires `speech.ime`；词库在安装版原生实现 |
| Speech | `speech-asr-facade` / `speech-tts-facade` | `speech.asr` / `speech.tts` facade | core | `settingsVisible: false` |
| | `speech-asr` / `speech-tts` / ondevice 变体 | 各 backend space | conditional / variant | invoke 走 facade |
| 设备 | `device-orientation` / `wake` / `haptic` / `media` / `activity` | `device.*` | core | 无 toggle |
| | `notify-remind` / `share-send` | notify / share | core | |
| Shell | `shell-tabs` / `shell-nav-chrome` | `ui.shell.tabs` / `nav` | core | |
| | `tab-home` / `library` / `discover` / `settings` | 各 `ui.tab.*` | core | 贡献 `shell.tab` |
| UI **当前选中** | `home-in-use` 或 `home-v1…v6` | `ui.home` | selection | 7 选一 |
| | `skin-*` / `skin-user` | `ui.skin` | selection | 10 候选 |
| | `mascot-bun` / `mascot-user` | `ui.mascot` | selection | |
| | `studio-chrome-rail` 或 `mascot` | `ui.studioChrome` | selection | 默认 mascot |
| 条件 | `web-search` | `web.search` | conditional | session + fiber |
| | `conn-http` / `conn-mcp` | `capability.http` / `mcp` | conditional | 要有连接 |
| | `module-p3d` / `module-play` | `module.p3d` / `play` | conditional | quoin 要 grant |
| Cloud | `account` | `account.session` | conditional | **仅 `isCloudBuild()`** 注册；inject `cloud.api` |

LLM 四条在 `HOST_PLUGINS` 循环里 **skip**，在 `registerLlmChatFacadePlugins()` 单独注册。speech facade + backends 同样 skip，在 `registerSpeechIoFacadePlugins()` 注册（维护时注意 `HOST_PLUGINS` 与这两处）。

### 2.3 默认-off chrome

| plugin id | provides | 依赖 | 说明 |
|-----------|----------|------|------|
| `tab-app-workbench` | `ui.tab.app` | `shell-tabs` | 底栏「工作台」tab |
| `home-in-use-editorial-header` | `ui.home.header` | `home-in-use` + pref | 仅 React home 可选头图 |
| 所有 **gateway** 注册插件 | 按 manifest | 配对网关 | 官方规则：默认关 |

---

## 3. 对照 `registerOfficial` 的缺口

| 理想分层 | 现状 | 缺口 / reconcile 税 |
|----------|------|---------------------|
| 设置 / 应用库 / 发现 **整页**可插拔 | 仅有 `settings.nav` / `shell.tab` **贡献点** | 整页仍是 core view；再拆 = 路由 + 可能的新 exclusive |
| Studio **编辑区**与 chrome 分离 | `studio-official` + chrome 插件 | Studio 主体不可关 |
| 首页 **HomeView 逻辑** | `ui.home` inject + `HomePresetFrame`（`b108f1cb`） | bridge（`openStudio` 等）在 core；**IA**（Library 布局 vs 最近列表）未收口 |
| Onboarding / 邀请 | `account` + `startup.gate` | 非独立插件 |
| 布局 / 场景 | `layout.ts` + `shell-tabs` effect | **不是** host plugin |
| 云 catalog / L2 下载 | 网关 + 官方模板 API | 无 `official-catalog` 插件 |
| LLM 后端切换 UI | Settings → AI | 后端是插件，**设置 UI 不是** |
| 品牌角色 **bubble 行为** | `mascotBubble.ts` + chrome | 行为在 lib，形象在插件 |
| Gateway 连接实例 | `conn-http:{id}` 动态 | 与 `conn-http` 模板并列 |
| 轻应用实例 | `app:{id}` runtime（`lightAppInstance.ts`） | catalog 组 `light-apps`；RunView mount 注册，unmount 清除 |

**Catalog / 运行时错位（维护税）：**

- `account` 在非 cloud build **不存在** → 离线包上云 LLM / 云 speech 永远 `missing_service`（符合 L0，文档与测试须写清）。
- `studio-chrome-*` 的 catalog `dependsOn: ['studio-official']` 是 UI 边；运行时靠 `requires: [studio.surface]`。

---

## 4. 「再拆 X 功能」reconcile 税速查

| 你想拆的东西 | 预计税 | 要动什么 |
|--------------|--------|----------|
| 新 **互斥 UI 面**（如「应用库布局 A/B」） | **高** | 新 `HOST_SPACES` + 进 `EXCLUSIVE_SERVICE_IDS` + `resolveActive*` + boot skeleton + selection pref + blocking 文案 |
| 新 **account.session 消费者** | **中** | `requires` / `inject` + 离线行为 + 可能连带 `lightAppBlocking` |
| 新 **底栏 tab**（可关） | **中低** | `shell-tab` + `hostUserToggle` + `contributions.shell.tab` + layout merge |
| 新 **home chrome 层**（可关） | **低** | 仿 `home-in-use-editorial-header`；非 exclusive 更安全 |
| 新 **LLM / speech backend** | **中** | slot backend + `ready()` + facade wired id；勿再把 backend 挂上 `speech.asr` / `speech.tts` exclusive |
| 新 **settings 子页** | **低** | `contributions.settings.nav`；通常不必新 exclusive |
| 新 **gateway 能力** | **中** | manifest 白名单、priority cap、默认 off；**不能** provide `ui.home` 等 |
| **Library / Settings 整页**插件化 | **很高** | 接近重写 AppRouter + 默认面 + 首屏路径 |

---

## 5. 产品结论（全插件 + 品牌角色）

- 已有 **~57 官方插件 + 5 个互斥 UI 槽 + account 枢纽**；税 mainly 在 **互斥选举** 和 **account → llm → agent → studio** 链，不在 device / share 等 always-on 节点。speech 与 LLM 一样走 facade + backend，不再占 exclusive 槽。
- **品牌角色**占 `ui.mascot` + `ui.studioChrome`，不是导航总线；再拆 Tab / 设置 / 库页会指数增加 exclusive + boot gate + blocking UI。
- **合理上限**：继续加 **chrome（默认-off）**、**backend 变体（selection）**、**settings / gateway 贡献**；不要把 AppRouter / RunView / 网关 / reconcile 本身插件化。

目标形态：

```text
[不可拆] 网关 + RunView/Studio 运行时 + 应用库/设置骨架 + reconcile
    ↓ HOST_SPACES
[可插拔官方] home 变体、studio chrome、品牌角色包、LLM facade、连接模板…
    ↓ consume
[用户内容] 轻应用 +（可选）场景连线 ports
```

---

## 6. Related code

| 主题 | 路径 |
|------|------|
| Reconcile 算法 | `src/lib/capability/reconcile.ts` |
| 官方注册 | `src/lib/capability/plugins/registerOfficial.ts` |
| Catalog 元数据 / dependsOn | `src/lib/capability/hostPluginMeta.ts` |
| 运行时输入 | `src/lib/capability/input.ts` |
| Boot gate | `src/lib/capability/hostBootstrap.ts`, `src/hooks/useHostChromeReady.ts` |
| Home / 外观路由 | `src/lib/capability/homeSurface.ts`, `appearanceSurface.ts` |
| 轻应用 blocking | `src/lib/capability/lightAppBlocking.ts` |
| RunView instance | `src/lib/capability/lightAppInstance.ts` |
| dependsOn CI | `scripts/lint-host-plugin-deps.mjs`（`npm run lint`） |
| 设置 catalog UI | `src/components/HostPluginsSettingsPanel.tsx`（blocking 文案链到设置子页：`settingsPageForBlockingReason`） |
