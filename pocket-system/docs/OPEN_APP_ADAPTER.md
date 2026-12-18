# Open App 适配（维护者）

随造作为 Open App Protocol（OAP）v1 的**适配方**：写出与读入都走同一套包信封。协议真相源在私有旁路仓（与本应用仓并列的 `open-app`）；本仓**不** submodule、不依赖其 npm 包、不写公开仓库 URL。

## 用户路径

与现有「导入文件 / 剪贴板 / 系统分享装包 / 库导出」同一条路，无单独模式开关。

### 写出

`serializePackage` 写出 OAP 信封（`protocol: "open-app"`），含：

- 核心：`package_key`、`package_version`、`name`、`files`、`entry`、必填三档 `icons`（32 / 128 / 512 PNG）
- `requires`（由 `requestedCapabilities` 等映射）、可选 `accept` / `actions`
- 产品字段在 `annex["sepzok.app"]`（描述、消息、主题、`iconCatalog`、端口等）
- `capabilities.invoke` 恒为 false；有分享/扫码接受面时 `handoff: true`

旧格式 `format: "sepzok-app"` **不再**作为新的写出形状。

**互联 / Linked 薄导出**（Android `exportOpenAppPackageJson`、Mac `WorkspaceAppCatalog` / `PackageStore`）同样必须写 `annex["sepzok.app"]`（至少含 `iconCatalog` 与其它已有产品 meta）。不得只写顶层 `name` / `files` / `icon`——装包解析以 annex 为准；顶层 `icon` 仅作线格式别名与目录 API。产品键名单：[`src/lib/openApp/sepzokAppAnnex.ts`](../src/lib/openApp/sepzokAppAnnex.ts)；源码守卫 `npm run check:linked-pack-meta`。

### 读入

1. 入站 JSON 若 `protocol === "open-app"` 且 `version === 1`，走 OAP 解析（须含可运行 `files` + `entry`）。
2. 从信封还原 `accept` / `actions` / `requires` 相关字段；产品字段从 `annex["sepzok.app"]` 填回。目录图标优先 `iconCatalog`，没有时再认顶层 `icon`（已发出去的薄包）。
3. 映射为内部 `PocketPackage`（`format: 'sepzok-app'`）后调用既有 `installOrUpdateFromPackage`。
4. 否则仍按 `sepzok-app` 解析（旧文件可读）。

所有装包入口经 `parseInstallableLightAppPackage`（分享、探针、官方装、安装包内嵌、修复投递、互联打开对端应用等），避免只认旧信封。

实现：[`src/lib/openApp/parse.ts`](../src/lib/openApp/parse.ts)、[`src/lib/openApp/toOpenApp.ts`](../src/lib/openApp/toOpenApp.ts)。

## 运行时桥

打开轻应用时，页面仍调用 `window.sepzok.*` 别名；宿主侧转到协议操作名（见旁路仓 `docs/BINDING_WEB.md`）。供应商选择留在随造设置，不进调用参数。一致性套件对「协议门面」跑旁路仓 `conformance/`，验收时在引擎槽上换确定性实现。

## 副本与跨宿主对齐

包信封之外，存储行按 `package_key` 与对端 HTTP 对齐。

- **网页 + 手机**：同一套镜像能力（创作+运行+存储）；网页用 `hostSync`，不能收组播。
- **桌面原生 macOS**：创作+运行+存储（WKWebView SPA：壳页整页 + 轻应用手机框自动布局/可拖拽）→ [`apps/macos-store`](../apps/macos-store/README.md)。
- **`apps/macos-shell`（Node）**：仅联调替身，不是官方 Mac 端。

总图与切法见 [`REPLICA_ARCHITECTURE.md`](REPLICA_ARCHITECTURE.md)。

**双作者功能分叉**：产品闸在宿主（edition 店 + 创作台三路合并），见同文档「双作者 · 功能分叉 · 创作台合并」。OAP 线格式仍可按 `package_version` 整包覆盖；分叉时宿主不得静默盖未确认工作区。`content_digest` / `edition_parents` 可进 `annex["sepzok.app"]` 旁路字段，不要求改协议核心 schema。

## 验收

- 单测：`src/lib/openApp/*.test.ts`、`exportImport` 写出为 OAP
- 网页 e2e：`e2e/run.mjs --mode fast --only open-app-import`
- 旁路仓：`npm test`（含 conformance）/ `npm run test:e2e`
- Mac 壳：`npm run test:macos-shell`（含组播自动对齐）

产品界面不出现「Open App」说明文案。
