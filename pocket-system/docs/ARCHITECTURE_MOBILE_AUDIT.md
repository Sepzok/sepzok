# 架构与移动端走查（债清单）

**状态：债清单；部分条目已在后续提交中修复或改文档对齐。** 走查日期 2026-08-18；清单更新 2026-11-29。权威验收仍以 [`PRODUCT_SURFACE.md`](PRODUCT_SURFACE.md) 为准；本文件是现状债，不是交付口令。宿主插件 reconcile 边界见 [`HOST_PLUGIN_RECONCILE.md`](HOST_PLUGIN_RECONCILE.md)。

修的时候按 ID 改状态（`未修` → `已修`），并在本文件顶部更新日期。不要把本清单当成「必须一次做完」的发布门。

对人（文案、对话、设置）不要说「壳」：用安装版应用 / 应用更新。下文路径名（`apps/mobile-shell`、`isAndroidShell`）保持代码标识。

## 一句话

设备内网关和轻应用沙箱这条脊梁是清楚的。手机宿主叠了三套未收口的产品：微信式最近列表、仍在库里的 iframe 首页体系、Studio / Sepzok 3D 两台桌面工作台。再加上安装版特有坑：安全区双垫、Studio 键盘不收、srcdoc 扛重型包、三套网关会漂。

**先拍板首页，再修安装版 chrome，再削设置。**

## 运行时分层（现状）

```
轻应用 iframe（srcdoc + window.zaoget.*，不持钥）
        ↓ postMessage（principal 由宿主注入）
SPA 宿主（src/：App.tsx → AppRouter → 底栏）
        ↓ 显式分支，禁止静默串台
Android 桥 / iOS 桥 / 桌面 loopback
        ↓
设备内网关（用户钥匙留本机）
        ↓
已登记 HTTP / MCP / BYOK LLM /（可选）L2
```

| 层 | 路径 | 地位 |
| --- | --- | --- |
| 权威安装版 | `apps/mobile-shell` | 产品真相 |
| iOS 开发构建 | `apps/ios-shell` | 同契约，非商店权威 |
| 桌面 Node | `gateway/` | 仅开发，不算交付 |
| L2 线上 | `src/lib/cloud/` + `cloud/` | 可关，不得拖垮 L0/L1 |
| 一级模块 | `vendor/sepzok-draw` → 画素材 | 不是轻应用 iframe。方块世界、立体、Play 未进入本仓 |

运输层本身干净（`android-bridge` / `ios-bridge` / `http`）。问题在 SPA 壳与安装版 chrome。

## 各面在手机上的及格分

1 = 桌面工具硬塞进手机，5 = 单手可完成主任务。分数是走查判断，不是埋点。

| 面 | 分 | 说明 |
| --- | --- | --- |
| 运行轻应用 | 4 | iframe + 授权相对干净 |
| 最近在用 | 4 | 列表好扫；不是文档里的可换布局首页 |
| 发现菜单 | 4 | 分组清楚；和库重复后价值下降 |
| 底栏 | 3 | 安全区做了；创建偏小；尖括号仍绑已下线首页 |
| 设置根页 | 3 | 钻取方向对；根上入口过多 |
| 应用库 | 2 | 商店 + 我的 + 布局外观场景 + 助手叠一页 |
| Studio | 2 | 能力对，chrome 按短视频工具叠 |
| 设置深层 | 2 | 网关 / 供应商 / 开发者树过深 |
| 画素材 | 1 | 一级模块，手机壳仍粗 |
| 方块世界 | 2 | 世界舞台 + overlay |

## 建议顺序（修的时候按这个）

1. **拍板首页（A1 / A7）**：iframe 布局回家，或承认最近列表并拆掉布局/场景货架。未拍板不要两边各改一半。
2. **安装版 chrome（M2 / M3 / M9）**：顶安全区只归 `.app-shell`；Studio dock 跟 `--ime-bottom`；说话/发送 ≥44。
3. **发现与设置（A6 / A10 / A2）**：切开发现与应用；未开 L2 不露 cloud 模板。设置根页是账号卡、个性化 / AI / 语音与模型、我的设备 / 隐私 / 数据、帮助与反馈 / 关于随造；开发者选项分调试、创作、本机。
4. **Studio chrome（A3）**：一层 chrome。**A12** 已与 [`PRODUCT_SURFACE.md`](PRODUCT_SURFACE.md) 文档对齐（Studio 预览可 invoke，RunView 仍为 APK 验收面）。
5. **发布（A13）**：发应用更新前跑 assets freshness。一级模块手机 chrome（A4）已落到视口 + 底栏 + 互斥抽屉。

网关三端对测（A8）和 srcdoc 上限（A9）是持续约束，新能力不要再加重。

## 仍站得住（不要为了重构先拆）

- 网关运输层显式分支，无 `bridge \|\| loopback` 静默链
- 轻应用不持钥；业务流量走宿主 → 网关 → 已登记路由
- L0/L1 可离线；L2 故障不得拖垮本机生成/运行
- 运行页「改一改」、最近列表已经像手机产品

## 清单

状态列：`未修` = 代码未动。修完改 `已修` 并写 PR / commit。

### P0

| ID | 状态 | 面 | 问题 | 证据 | 手机上会怎样 | 怎么收 |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | 已修 | 首页 | 未引用的 iframe 首页已删 | `HomePresetFrame`、`HomeView`、`SceneView` 已删除。首页是 `InUseHomeView`。导航 view id `scene` 仍在（见 A7） | 打开的是当前首页宫格 | 不再恢复已删的 iframe 首页 |
| A2 | 已按此分组收口 | 设置 | 设置树按账号、个性化、AI、语音与模型、我的设备、隐私、数据、帮助、关于来排 | 根页手写分组，登记仍只在 `settingsRegistry.ts` | 旧 id 经 `canonicalizeSettingsPage` 跳到现页 | 开发者选项内部分调试、创作、本机；回收站不在设置 |
| A3 | 部分已修 | Studio | 预览上叠侧栏 + dock + 键盘 | `StudioView` 1552 行；窄屏侧栏改底锚、dock 打开时隐藏展开轨 | 预览被挡住；键盘起来可点区域只剩一条缝 | 手机一层 chrome：预览 + 底栏（返回 / 改 / 发送）；M3 实机通过后继续收结构 |
| A4 | 已修 | Sepzok 3D / 画素材 / Play | 一级模块手机 chrome | 三栏 CSS 已是死代码。现网：视口保底 + 一级底栏单行 + 互斥抽屉（物件/外观/对话 `max-height: min(40vh, 360px)`）。交回钉顶栏右。授权页 `.page` 已垫底安全区（`src/lib/pocket3d/pocket3d.css`） | 预览占上半屏；对话是抽屉不是半屏 Modal | 后续只收词与实机键盘，不再回桌面三栏 |
| A8 | 未修 | 网关 | Kotlin / Swift / Node 三套会漂 | 契约对测在 `gateway:test`；验收在 APK | 桌面绿、安装版红 | 新路由必须有 APK 步骤；共享 fixture |
| A9 | 部分已修 | 运行 | 超限拒绝已有，分片未做 | `buildRuntimeDocument` 组装前量 HTML/CSS/JS，超过 8MB 抛错且不挂 iframe | 超限时打开失败，不再整包塞进 iframe | 大资源移出 srcdoc 仍另做 |
| A10 | 未修 | 发现 | 云模板在离线架上仍可能露出来 | `resolve.ts` 对 `source: cloud` 抛错；`public/packages` 仍打云包 | 未开线上点官方应用像故障 | 未开 L2 不出现 cloud id；文案指向「开启线上服务」 |
| M2 | 已修 | 安全区 | 壳已垫顶，子页又垫一次 | `.app-shell` `padding-top: var(--safe-top)`；`studio.css` / `settings.css` / `library.css` 已去掉重复 `--safe-top` / `env(safe-area-inset-top)` | 刘海下双倍空带，对话变矮 | 顶安全区只归 `.app-shell`；子页用固定 10–12px |
| M3 | 待实机确认 | 键盘 | 安装版 IME 由原生注入 | `viewport.ts` 在 Android/iOS 早退（故意）；原生写 `--android-ime-bottom`；`studio.css` dock 已 `padding-bottom: var(--ime-bottom)` | 若仍被挡需 APK 复测 | **勿**按旧 audit 重写 viewport 早退；实机失败再调 dock/CSS |
| M9 | 部分已修 | Studio / 助手 | 主操作与 dock chrome 已 ≥44px | `voice-first-composer.css` 按住说话、`studio.css` 发送/dock expand·grabber·头栏 btn-sm 已 ≥44px；`.studio-composer-input` 单行高仍 36px | 主路径好点；多行输入框仍偏矮 | 主操作 ≥44；composer 单行高可下一波 |

### 安全区合同

安装版应用由原生把当前安全区写成文档根元素的内联样式。页面样式只读 `--safe-*`。纯浏览器没有原生注入时，`env(safe-area-inset-*)` 是默认值，不是第二套来源。

| 变量 | 谁写入 | 页面怎么读 |
| --- | --- | --- |
| `--safe-top` / `--safe-right` / `--safe-bottom` / `--safe-left` | Android `WindowInsets`、iOS `safeAreaInsets`，单位是 CSS px | `var(--safe-top, env(safe-area-inset-top, 0px))`（其余三边对称） |
| `--android-inset-*` / `--ios-inset-*` | 同一处原生注入，留给已有代码 | 页面样式不读 |
| `--safe-t` / `--safe-b` | 轻应用沙箱：预览设备框，或宿主 `--safe-*` 减去 iframe 外侧已经垫过的部分 | `var(--safe-t, env(safe-area-inset-top, 0px))` |

`.app-shell` 用 `padding-top: var(--safe-top)` 垫顶。里面随文档流排的页面不要再垫一次。`position: fixed` 或 `sticky` 且 `top: 0` / `inset: 0` 的元素，包含块在内边距边缘，会盖住状态栏，必须自己消费 `--safe-top` 或 `--safe-t`。

全屏铺底、旋转舞台、应用外框已经垫顶的粘性标题，在规则上一行写 `/* safe-area-exempt: 选择器 原因 */`。

守卫：`npm run check:fixed-chrome-safe-area`。

### P1

| ID | 状态 | 面 | 问题 | 证据 | 手机上会怎样 | 怎么收 |
| --- | --- | --- | --- | --- | --- | --- |
| A5 | 未修 | 宿主 | `App.tsx` 仍是导航上帝对象 | 955 行；`AppRouter` 70+ props | 底栏/横屏/设置沉浸一处出错整机抖 | 按面切开：shell nav、run、studio session |
| A6 | 未修 | 发现 / 应用 | 两个底栏入口卖同一批货 | 都挂 `OfficialAppsPanel`、附近互传、导入；库还叠布局外观场景 | 分不清该进哪 | 发现 = 官方架 + 附近；应用 = 我的 |
| A7 | 未修 | 首页 | `home` 与 `scene` 指向同一列表 | `toHistoryView` 把 home 规范成 scene | 引导/历史仍说「场景」 | 删多余 view，或恢复两套语义并改文案 |
| A11 | 部分已修 | iOS | 保活 / 麦 / 状态栏 / 截图 / 崩溃落盘 / memoryInfo 已双端；仍差应用更新与原生 Studio | `taskKeepAlive` / `speechRpc` / `systemUiRpc` / `captureVisible` / crash / `memoryInfo` 已走双端桥；`appUpdate` 仍 `isAndroidShell()`；`studioAgentNative` 仅安卓；端侧 image/ocr/video/detect/laya 等 RPC 在 iOS 为 `engine_not_linked` stub | iOS 创作走 TS harness；无 IPA 自装；本机引擎未链 | 应用更新与原生 Studio 另波；端侧引擎见选项 3 |
| A12 | 已修 | Studio | 预览 capability 与权威文档一致 | `StudioView` `capabilityBridge={!skinMode && hostReady}`；[`PRODUCT_SURFACE.md`](PRODUCT_SURFACE.md) 已写清预览 vs RunView 分工 | 改应用时预览可 invoke（已 grant）；交付仍验 RunView | 文档对齐（2026-08-19）；不关 preview bridge |
| A13 | 未修 | 发布 | APK 可能吃旧 `www` 资源 | `dist` 与 `assets` 两份；有 freshness 守卫仍是高频坑 | 「我改了」安装版上看不到 | 发应用更新前强制 `sync:android` + freshness |
| M1 | 已修 | 底栏 | 旧底栏创建钮尺寸 | `BottomTabBar` 与 `.bottom-tab-create` 已删。现底栏是 `LauncherDock`，槽位 `min-height: 52px` | 底栏槽位按角色对齐 | 不再恢复旧底栏 |
| M4 | 已修 | 设置 / 局域网 | 确认与提示走宿主 Modal | `OnlineUploadsPage` 与 `lan/session.ts` 走 `HostDialogHost`。静态网页运行时的备份错误用页内对话框，不再 `alert` | 确认条和产品其它弹层同一套 | 保持这一条，不再接 `window.confirm` |
| M5 | 已修 | 底栏叠层 | 提示条和截图条共用 `--overlay-bottom` | `host-chrome.css` 把条放在底栏高度之上；`.host-toast` 与 `.screenshot-feedback-chip` 同用 | 反馈条停在底栏上方 | 保持这一条 |
| M10 | 未修 | 设置 | 能力勾选两列在窄屏不收 | `.settings-check-grid` 无断点 | 复选框挤、点偏 | 520 / 420 收成一列 |
| M11 | 部分已修 | 应用库 | 窄屏操作已换到标题下 | `.store-row-list` 容器查询把 `.store-row-action` 排到下一行，热区 ≥44px。FAB 层级未改 | 窄屏可点，不再被右侧按钮挤出 | FAB 层级另收 |

### P2

| ID | 状态 | 面 | 问题 | 怎么收 |
| --- | --- | --- | --- | --- |
| M6 | 未修 | Studio | 侧栏仍按 hover 画态 | 触控以 `:active` / `aria-pressed` 为准 |
| M7 | 未修 | 运行 | 网页用 CSS 旋转整页冒充横屏 | 不要把 `pocket-force-landscape` 当产品路径 |
| M8 | 未修 | 文案 | 2026-08-04 用语审查仍成立（「第 N 轮」、工具名、场景/首页分裂） | 先收信息架构，再收术语 |
| M12 | 未修 | 全局 | 弹层高度混用 `vh` 与 `--vvh` | 一律 `var(--vvh, 100dvh)` |

## 附录：未单独开 ID 的补充

走查里看到、暂不升正式条目：

- 安装版应用库在 `filesDir/pocket-data`（iOS 为 Application Support/`pocket-data`），不跟 WebView origin 一起被驱逐。卸载仍会清掉该目录与钥匙，须用户手动备份（本地文件或线上同一 v2）再恢复。电脑本机服务把同一棵树写到磁盘；没有该服务的网页不落库。
- iframe `postMessage` `targetOrigin: '*'`（沙箱缓解，仍宜收紧）
- 商业构建邀请门在导航启动；L2 故障不得砖 L0 首屏
- OEM WebView 语音/麦克风差异；优先走宿主录音
- Android `@JavascriptInterface` 禁止抽函数再调（已有规则 `android-js-bridge-invoke.mdc`）
- 画素材 / 方块世界一级模块：`DrawView` / `VoxelView`；不要用轻应用 iframe 冒充

## 宿主体积（走查时行数，仅作气味）

| 文件 | 行 | 角色 |
| --- | --- | --- |
| `src/views/StudioView.tsx` | 1552 | 改应用：预览 + 侧栏 + dock |
| `src/lib/runtime.ts` | 1517 | 注入轻应用桥 |
| `src/views/LibraryView.tsx` | 1443 | 我的 + 官方架 + 布局外观场景 |
| `src/App.tsx` | 955 | 导航上帝对象 |
| `src/views/SettingsView.tsx` | 792 | 40+ 子页 |
| `src/components/LauncherDock.tsx` | 现底栏 | 项目槽菜单含「管理应用」；听写槽仍长按说话 |
| `src/app/AppRouter.tsx` | ~650 | 导航仍保留 view id `scene`（A7） |
| `src/views/InUseHomeView.tsx` | 现首页 | `home-in-use` |

## 相关

- 交付面硬规则：[`PRODUCT_SURFACE.md`](PRODUCT_SURFACE.md)
- 本机 / 线上：[`LOCAL_VS_CLOUD.md`](LOCAL_VS_CLOUD.md)
- 产品定位：[`PRODUCT_POSITIONING.md`](PRODUCT_POSITIONING.md)
- 宿主插件 reconcile：[`HOST_PLUGIN_RECONCILE.md`](HOST_PLUGIN_RECONCILE.md)
- 2026-08-04 用语向审查（Canvas，非本仓文件）：移动端 UX 审查
