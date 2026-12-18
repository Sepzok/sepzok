# 随造桌面（原生 macOS 完整宿主）

**随造桌面**（Sepzok Desktop）原生应用：WKWebView 加载与 iOS 同构的 SPA，含**创作 + 运行 + 存储**。对齐 DSH 桌面视图：首页宫格在 Dock 主屏手机弹窗里；库 / 发现 / 设置 / 创作整页呈现；打开的轻应用为手机比例框（最多 8 个），可自动整齐排版，也可拖拽自由摆放（双击舞台空白处重新整理）。底/侧栏复用手机 `LauncherDock`（同图标样式；宽窗竖排）。局域网 Open App 组播与 HTTP 副本仍由本进程后台运行。

| 表面 | 本目录 |
| --- | --- |
| 桌面原生 Mac（产品） | **本目录** `SepzokStore` |
| 桌面网页（手机单视口镜像） | 根仓 Vite 网页 + `hostSync` |
| Node 联调替身 | `apps/macos-shell`（不是产品端） |

切法总图：[`docs/REPLICA_ARCHITECTURE.md`](../../docs/REPLICA_ARCHITECTURE.md)。

## 启动（一条命令；改文件自动 sync）

```bash
VITE_CHANNEL_ID=macos-oss-x npm run dev:macos-store
```

会启动 **SPA watch**（`vite build --watch` → 打进 `Sources/SepzokStore/www/`），等首包就绪后用 Xcode 的 `swift` 打开原生窗（自动清掉与当前工具链不符的 `.build`），并优先读这份 `www`（避免 Bundle 旧资源）。之后改 TS/界面会自动再 sync，原生端监视 `.macos-sync-stamp` 后刷新页面。

- 只挂 watch、不开窗：`VITE_CHANNEL_ID=macos-oss-x npm run watch:macos`（或 `dev:macos-store:watch`）
- 只改 Swift、不挂 SPA watch：`SKIP_MACOS_SYNC=1 npm run dev:macos-store`
- 一次性整包（无 watch）：`VITE_CHANNEL_ID=macos-oss-x npm run sync:macos`

窗口标题「随造桌面」。加载 `sepzok://appassets.sepzok.desktop/index.html`（`isMacShell()`）。

- 应用库：`~/Library/Application Support/sepzok-data/`（`dev:macos-store` 开窗前播种与网页同一套 `AGENTS.md` / `create-app.mjs` / `verify-app.mjs`；外部 coding agent 打开此目录即可）
- 网关：`~/Library/Application Support/sepzok-gateway/`（运输层 `mac-bridge`）
- OAP 副本数据：`~/Library/Application Support/SepzokStore/`

无头联调（协议 / e2e，无 UI；同样会先 sync）：

```bash
SEPZOK_DATA_DIR=/tmp/sepzok-store-e2e SEPZOK_OWNER_TOKEN=mac_tok \
  npm run dev:macos-store:headless
```

## 本机测试登录 / BYOK（Debug）

Debug 构建经 `SepzokMac.emuDevSessionRpc` 读仓外的本机会话文件与 `dev-llm.json`（与网页 / Android 模拟器同一份）。先在旁边仓换票，再 `npm run sync:dev-test-auth` 写出 BYOK。Release 构建恒回 `disabled`，不读 HOME。细则见 [`docs/WEB_E2E.md`](../../docs/WEB_E2E.md)「本机测试登录与 BYOK」。

## 创作

与网页 / iOS 相同：TypeScript `runToolLoop`（无原生 `studioAgentRpc`）。预览与反馈走 `captureVisible`。

## 桌面布局

仅 Mac 壳（或 DEV `?pocket-desktop-grid=1`）启用桌面合成器：首页 = Dock 手机弹窗宫格；其它壳页整页；轻应用手机框（自动布局，可拖拽；双击空白整理）。Dock 为手机同款 `LauncherDock`，并前置「首页」；窗口偏宽时自动侧栏（竖排同一套图标）。

### 验收（网页）

```bash
node e2e/run.mjs --mode fast --only mac-desktop-grid --locale zh-CN
```

## 与手机连接

后台 replica 默认只听；产品 UI 经 SPA 设置/互联入口操作（与升级前侧栏能力对齐）。真机：同一 Wi‑Fi。模拟器：见 [`docs/REPLICA_ARCHITECTURE.md`](../../docs/REPLICA_ARCHITECTURE.md)。

## 测试

```bash
npm run test:macos-store
```
