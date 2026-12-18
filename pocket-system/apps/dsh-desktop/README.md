# DSH 桌面（Sepzok 桌面会话主路径）

与 **手机安装版并列**的桌面会话交付面（网页 + DeepSeek Harness Mac 安装版）。单独 Vite、macOS 随造桌面仍可独立打开，底座与本端共用——见 [`docs/PRODUCT_SURFACE.md`](../../docs/PRODUCT_SURFACE.md)、[`docs/REPLICA_ARCHITECTURE.md`](../../docs/REPLICA_ARCHITECTURE.md)。

| 形态 | 底座 | UI |
| --- | --- | --- |
| DSH 网页 | 网页底座（Vite SPA + 本机 StoreCore 所有者） | 手机视图 → 移动版；桌面视图 → **桌面版 UI 标准** |
| DSH Mac 安装 | 安装底座（同 `SepzokStoreCore` / `sepzok-data`；headless + HTTP） | 同上两视图；无 Chromium 假 `SepzokMac` |
| 对齐 | Darwin 默认 `~/Library/Application Support/sepzok-data/` | 移动布局标准 = 安卓境外版；桌面标准 = 本插件桌面视图 |

用同级 `dsh-session-view` + `dsh-session-data` 做项目栏；绑定数据目录后，项目栏出现顶层 **Sepzok**。布局真相是 Session Views 席位：`browseSurface2`（视图在 main，`surfaceColumns: 2`）与 `focusConversation`（对话占 main，单栏视图在官方右轨）。范围视图（我的 / 互联）注册 `surfaceColumns: 1` 与 `preferFocus: true`（点选即进 focus；仅 `surfaceColumns: 1` 不会进 focus）：

| 文件夹 | 导航 | 对话席 | 视图（右轨） |
| --- | --- | --- | --- |
| **我的** | 应用列表 + 新建 | 官方对话（Cursor Headless → 磁盘 kit） | 本人设备名单 + 汇合服务启停 + 手机运行框 |
| **互联** | 互联应用（宿主面板） | 官方对话 | 别人互联确认 + 手机运行框 |

手机安装版的会话视图只从「我的设备」节点的空间菜单进入（叶子落到对话席或运行席，用浮层「运行 | 对话」切换），系统返回离开，详见 [`docs/SESSION_VIEWS_MOBILE_SEATS.md`](../../docs/SESSION_VIEWS_MOBILE_SEATS.md)。

完整原生 SPA 宿主仍是随造桌面；本端互联经同一 StoreCore（产品启停钉同一数据根与稳定身份，不是 e2e 临时目录）。

## 磁盘 kit 主路径（「我的」）

与网页 / 安装版创作**同门**（meta / 语法 / 预览 / 测试），编排是磁盘 + External tools，不是 Studio 工具环。

左栏层级与中栏会话（Session Views `ensureScopeConversation`）对齐：

| 选中 | bindKey | 发送 cwd | 说明 |
| --- | --- | --- | --- |
| Sepzok 根 | `sepzok:root` | 应用库 dataRoot | 空间项目对话 |
| 我的 | `sepzok:mine` | dataRoot | 空间项目对话；右侧可跑某个应用 |
| 互联 | `sepzok:linked` | dataRoot | 空间项目对话 |
| 点选某个轻应用行 | 仍为 `sepzok:mine` | dataRoot | **只**打开右侧运行；中栏不换会话；发送**不加**应用作者前缀 |
| 左栏分段「对话 \| 创作」 | 仍为文件夹键 | dataRoot | 席位模式（不是 Harness Agent mode）：创作占中栏 Studio；对话清 guest 回到项目对话 |
| 空间菜单「进入创作页」无选中应用 | 仍为文件夹键 | dataRoot | 打开「我的」范围列表并在列表上提示先选应用（不画在空间首页） |
| 创作中再点另一应用 | 仍为文件夹键 | dataRoot | 中栏 guest 换到新应用 Studio；不退出创作 |
| 磁盘 kit 显式 `sepzok:app:{id}` | `sepzok:app:{id}` | 该应用 `filesDir` | 仅显式开发范围；界面点选不再写入 |

`sv:menu:` 与 `sv:group:` 不走上表的内存绑定。会话是 session-data 里该菜单下的 chat 条目；间隔后再发送仍是这一条，不另开。官方输入框发出的消息没有开回合前的压缩挂点，仍由 DeepSeek Harness 按长度压缩。手机经桥发送时，间隔后的第一次发送先压缩再开回合。

sidecar（`.dsh-develop-session.json`）只转发已解析的 `scope` + `cwd`（及可选 `appId`）。发送时与解析结果对不上则失败，不得退回整库 dataRoot。会话挂在已有宿主空间上，不为每个应用 `workspaces.create`。

1. `npm run dev:dsh-desktop`（播种 `AGENTS.md` / `create-app.mjs` / `verify-app.mjs`）
2. 打开 **Sepzok → 我的**（中栏挂 `sepzok:mine`；sidecar cwd = 应用库）
3. **新建轻应用**或点选列表行（中栏仍是 `sepzok:mine`；打开右侧运行）
4. 中栏直接说项目要做什么；需要改某个应用源码时在左栏点分段 **创作**（中栏换创作页，不改 bindKey；不是新建对话的 Agent mode）
5. Agent 改完后：`node version-app.mjs commit --app <id>`，再 `node verify-app.mjs --app <id> --require-tests`
6. 右侧运行预览

点选**不**打开创作 overlay，也**不**把中栏换成应用作者会话。手机视图宫格仍可开 `shell.overlay` 编辑窗。

### MCP（`sepzok-dsh`）

`data_root` · `list_apps` · `get_app` · `create_app` · `get_active_app` · `set_active_app` · `verify_app`（默认 `requireTests`）· `version_app` · `run_url` · `studio_url` · `host_status`

Cursor Headless **不**依赖这些 MCP 当上下文；上下文靠 sidecar + 拼进用户原文。

`npm run dev:dsh-desktop` 会准备旁边的 `sepzok-mine`（生成 `dataRoot/.mine/mine.env`、必要时 `npm install`），**不**自动起服。我的右栏用「开启服务 / 关闭服务」开关；宿主接口在 `http://127.0.0.1:5173/__sepzok_dsh/*`。

主屏里「自己的云端」在插件环境会 `postMessage` `open-mine-cloud`，自动选中 **Sepzok → 我的** 并打开管理 tab。

## Session Views：本机宿主任务

**Phone 视图**加载 Vite 移动版 UI（`pocket-dsh-home` 等）；**Desktop 视图**加载桌面版 UI（`pocket-dsh-desktop` + DesktopCompositor：坞随 `resolveDockPlacement`，首页宫格在 Dock 主屏手机弹窗里）。两视图共用首页组件树；桌面版只换坞边与宫格手机弹窗。空间 `sepzok:light-apps` 用通用 **任务**（`sv.task`）启停，看板与「任务」页、左栏省略号同一套，不另做开关。

任务只存**相对路径**（`cwd=.sepzok-dsh-host`，命令 `node host-service.mjs start|stop`），相对空间数据目录。本机绝对路径会被 session-data 拒绝。

```bash
# 装 runner 到数据目录并登记任务（dev:dsh-desktop 也会跑）
npm --prefix apps/dsh-desktop run ensure-host-task

# 本仓直接起停；也可在 Session Views 看板点启动 / 停止
npm --prefix apps/dsh-desktop run host -- start
npm --prefix apps/dsh-desktop run host -- stop
npm --prefix apps/dsh-desktop run host -- status
```

探活：`http://127.0.0.1:5173/__sepzok_dsh/ok`。

## 普通空间 → 随造节点

1. 本机 data catalog 须含产品模块（`sepzok` + 同级 `dsh-joint-products` / `dsh-flowdoc` 等）：`npm --prefix apps/dsh-desktop run start:session-data`（`resolve-product-session-modules.mjs`；会重启 `:4531`，默认 `~/Library/Application Support/record-store`）。清点见 [`docs/SESSION_VIEW_MODULES.md`](../../docs/SESSION_VIEW_MODULES.md)。DSH 里启动的任务继承这个进程的环境；要让发版、设备、插件架构这几个本机页面看到组装仓，需在运行该脚本的环境里设置 `SEPZOK_ASSEMBLY_ROOT`（未设置时脚本会提示）。
2. 在该空间「应用」里安装 **Sepzok**。
3. 菜单「随造 → 随造节点」启用 / 启停 / 连接码。卸模块会停掉该空间 worker。
4. 多份节点名单仍在项目栏 `sepzok:saas`（随造节点）。

## 启动

在应用仓根：

```bash
npm run dev:dsh-desktop
npm run dev:dsh-desktop -- --data /tmp/other-sepzok-data
```

macOS 默认数据根是 `~/Library/Application Support/sepzok-data/`。`SEPZOK_DATA_DIR` / `--data` 可覆盖。

会依次：播种 agent kit、起 `dsh-session-data`、Vite 宿主（5173 + `/__sepzok_dsh/*` + `/__sepzok_replica/*`）、装入 `dsh-session-view` 与本插件。Vite / host-service 会钉 `SEPZOK_DATA_DIR` 与稳定 `SEPZOK_PREFS_SUITE`（`sepzok.store.headless.product`），与随造桌面共用同一 StoreCore 所有者；不注入假 `window.SepzokMac`。

### Mac 安装版（DeepSeek Harness）

仍用 **`dsh --profile web`** + 本仓插件；本仓交付启停（`host-service` / `dev:dsh-desktop`）与底座合同，不在本波重写 Harness 原生壳。互联经网页底座 HTTP sidecar（与 Vite 同路径），数据根默认 Application Support `sepzok-data`。随造桌面继续走 `SepzokMac.openAppReplicaRpc`；两边都认同一 `replica-owner.lock` / `replica-owner.json`，禁止双 beacon。

浏览器控制台可改宿主基址：

```js
localStorage.setItem('dsh-desktop.hostBase', 'http://127.0.0.1:5173')
localStorage.setItem('dsh-session-view.dataBase', 'http://127.0.0.1:4531')
```
