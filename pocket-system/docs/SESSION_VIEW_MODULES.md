# Session Views：可装卸载模块清点

空间「应用」里能装/卸的，来自 `dsh-session-data` catalog（builtin `modules/` + `RECORD_STORE_MODULES`）。装上后才出现菜单 / `client_actions` / 对应视图。

本机桌面起 data：**必须**走 `apps/dsh-desktop` 的 `start:session-data` / `dev:dsh-desktop`（`resolve-product-session-modules.mjs`）。公开仓 `dsh-session-data` 的 `start-detached` **故意**不写死产品路径。

产品模块进 catalog 的机制：脚本**自动发现** `pocket-system` 同级目录里根上有 `module.json` 的仓，再加 in-tree `modules/sepzok`。禁止在起服脚本里再手拼单个兄弟仓路径；漏登会再发。

## 合同：什么算「空间模块」

| 种类 | 进 Apps？ | 说明 |
| --- | --- | --- |
| **平台 builtin**（`dsh-session-data/modules/*`） | 是 | 纯 data；`version` 必填；**无** `dshPlugin` |
| **纯 data 产品模块**（标准 list/form/search/webpage） | 是 | `module.json` + `data.json` + `version`；不要求 Cordis |
| **自定义界面双件**（自有 `client_actions` / `registerView` 等） | 是 | 同仓再加 Cordis 插件；`dshPlugin` = `package.json` `name`；`inject` 含 `dsh-session-view`；桌面发现时对该仓 `dsh plugin add`。数据 `module.json.version` 与插件发布号分开 |
| 仅 Cordis `dsh.client` 插件（无 module.json） | 否 | 宿主 chrome，不是空间应用 |

**生命周期**：安装写 `sv.module_seed`；改种子或升 version → `to_upgrade`；显式 upgrade（migrations / 叠层冲突 take|keep）；卸载 purge 业务行。详见 data `docs/integrating.zh-CN.md`。

## 当前清单

### Builtin（`dsh-session-data/modules/`，起 data 即在 catalog）

| id | 作用 | 状态 |
| --- | --- | --- |
| `note` | 笔记 model / 菜单 | 正常可装 |
| `web_pages` | 网页视图类型 | 正常可装 |
| `session_game` | 解锁「游戏」视图 | 正常 |
| ~~`session_desktop`~~ | （已删）原通用「桌面」手机框视图；与随造 `sepzok-desktop` 重复，已从 catalog / builtins 移除 | — |

### 产品模块（须进 `RECORD_STORE_MODULES`）

| id | 仓 / 路径 | 作用 | 曾出问题 |
| --- | --- | --- | --- |
| `sepzok` | `pocket-system/apps/dsh-desktop/modules/sepzok` | 随造节点 / 手机 / 桌面壳 | 桌面脚本必挂；漏挂则应用里没有 |
| `joint_products` | `dsh-joint-products` | 交付链 + **导入会议**（`joint.import`） | 曾漏挂 MODULES → 应用里消失；现靠同级 `module.json` 自动发现 |
| `flowdoc` | `dsh-flowdoc` | **操作文档**（文档 / 控制台 / 采帧） | 同 joint：漏挂时空间仍记「已装」但 catalog 没有；现自动发现 |
| `cedar_test_cases` 等 | Cedar 仓 `_repo/dsh-modules/cedar_*`，本机 symlink 到 `myprj/cedar_*` | cedar 空间 Test Cases / Operation Docs / Features… | 曾误放进公开 `dsh-session-data/modules/`；清掉后 catalog 空、菜单消失。真相源在 Cedar；用 `link_cedar_dsh_modules.sh` 挂同级再 `start:session-data` + 空间 install |

新增产品模块：同级仓根放 `module.json`（+ `data.json`），再跑 `start:session-data`。不要改起服脚本手写路径。仅 Cordis、无 `module.json` 的包不会进 Apps。

**Catalog ≠ 每个空间都装上。** 进 `RECORD_STORE_MODULES` 只表示 Apps 里能看见、可装；左栏菜单只在该空间 `install` 之后出现。真正需要「可装可不装」的空间模块才写 `"installScope": "opt_in"`。验收时不要对 `GET /v1/spaces` 的结果逐个 `install_module`。守卫：`npm run check:opt-in-module-install`（可加 `--live`）。

**先判断形态，再写仓。** 随造开发专属工具（只服务 `pocket-system` 一类宿主仓）不要做成空间 Apps 模块；做成 Cordis-only + 路径挂入口。形态清单与硬拦截见 `check:session-feature-form` / 规则 `session-feature-form.mdc`。

## 手机（节点空间叶）

手机打开节点空间里的菜单叶时，**只认模块自己的 `module.json` → `phone.actions`**。社区模块不必改随造宿主 TypeScript / 专用 React；节点启动时按已发现的 `module.json` 装载 `phone_host`（与 catalog 自动发现同一原则）。

### 声明

| `phone.actions[<actionId>]` | 手机行为 |
| --- | --- |
| `list` | 节点 list / form |
| `webpage` | iframe；loopback URL 按节点广告主机改写 |
| `remote` | 通用遥控面 → 当前 peer 的 `host-rpc`（该 `slot`） |
| `desktop_only` | 打开失败可见（`reason: no_run_surface`）；菜单仍列出（与节点树一致）。不要写成「请在电脑打开」当交付 |
| 非标准 view、无声明 | 同 `desktop_only`。**禁止**因有 `res_model` 假装成列表 |

电脑侧管理面（如「随造节点」启停 worker）标 `desktop_only`：操作端与节点都没有运行面时两端失败可见；有运行面的叶须声明 `list` / `webpage` / `remote` / `host`，不得靠 `desktop_only` 只挡操作端。

标准 `list` / `form` / `webpage` 无声明时仍按现有语义（兼容笔记、网页）。自定义 immersive / client action **必须**声明。

### `remote` + `phone_host`

`remote` 再写：

- `slot`：开放字符串（例如 `flowdoc.bridge`、`acme.bench`），**不**进入随造 `HostCapabilitySlot` 闭集
- `phone_host`：相对模块根的实现文件

最小导出：`ready()`、`rpc(method, body)`、`descriptor()`（轮询方法、命令 `{ method, label }`、可选帧图字段）。资产经 `rpc('asset', …)` 回 `{ contentType, base64 }`。路径类操作（reveal、本机浏览）由该 `phone_host` 自己拒绝。

第一例：`dsh-flowdoc` 的控制台 / 采集 → `remote` + slot `flowdoc.bridge`，转发本机 `127.0.0.1:4761`。文档等标准 list 不必标 immersive。

### 负例

- 仅 Cordis 客户端 + localhost 控制台：**不会**自动进手机；须在 `module.json` 声明 `remote` 并提供 `phone_host`
- 不得把手机策略写进随造 `spaceOpen` 按模块 id 分支，也不得为社区模块扩展 `HostCapabilitySlot`

### 不是空间模块（不要做成 Apps 项）

| 包 | 原因 |
| --- | --- |
| `dsh-session-view` | Session Views 壳本身 |
| `dsh-external-tools` | 对话「外部工具」路由（composer） |
| `dsh-quick-commands` | Hero 快捷指令 |
| `apps/dsh-desktop` 客户端 | Cordis 插件：注册随造视图 / 贡献根；能力仍靠空间已装 `sepzok` 的 `client_actions` |
| `dsh-pack-bench` | **组装工作台**：随造开发空间专属工具；Cordis-only，`start.mjs` 显式 `dsh plugin add`；左栏只在路径为 `…/pocket-system` 的空间出现。禁止 `module.json` / `data.json`（守卫 `check:session-feature-form`） |

### 故意保留的「过时」面（不是损坏）

| 项 | 说明 |
| --- | --- |
| `joint_products` 左栏「录入/工作项/…（废弃）」 | 旧交付链菜单；主路径是仪表板「导入会议」。标题带「废弃」，勿当推荐入口 |

### 暂停 / 历史（勿再当主场）

| 项 | 说明 |
| --- | --- |
| `joint-products`（多进程仓） | 按用户合同暂停；主场是 `dsh-joint-products` |
| ReqBridge / CRF | 冻结历史；会议导入不写 `.reqbridge` |

## 损坏模式（再发还会）

1. **只改模块仓、桌面起 data 未进 MODULES** → Apps 没有该项；空间 `ir.module.module` 可能仍写着 installed。  
   **修法**：`resolve-product-session-modules` + 重启 `start:session-data`；必要时对该空间再 `install_module`。
2. **客户端永远 `registerView`，但未装模块** → 视图 `defaultEnabled: false`，靠 `session-capabilities` 解锁；这是合同，不是内嵌「已装」。
3. **调用已删的 `/v1/groups`** → 分组已迁菜单；导入等须用 `/v1/menus` + `menuId`。
4. **交付新功能时对全部空间批量 `install_module`** → 每个工作区左栏都多出菜单。Catalog 有了不等于该装遍。  
   **修法**：卸载多余空间上的安装态；真空间模块用 `installScope: opt_in` + `check:opt-in-module-install`；只在用户点名的空间安装。
5. **把项目专属开发工具做成空间模块（`module.json`）** → 进 Apps、可被装进任意工作区。  
   **修法**：去掉 `module.json` / `data.json`；Cordis-only + 路径挂入口；登记进 `HOST_TOOLING_SIBLINGS` + `check:session-feature-form`。

## 本机验收

```bash
npm --prefix apps/dsh-desktop run start:session-data
# modules=… 须含 sepzok、dsh-joint-products、dsh-flowdoc；不得含 pack_bench / dsh-pack-bench
curl -sS -H 'x-space-id:<空间>' -H 'x-user-id: admin' \
  -H 'x-user-groups: base.group_system,base.group_user' \
  http://127.0.0.1:4531/v1/modules
```

Apps 应同时能看到（可装项）：笔记、网页入口、会话游戏、Sepzok、交付链（会议导入）、操作文档。组装工作台不在 Apps；只在开发空间（路径 `…/pocket-system`）左栏出现，须经 `dev:dsh-desktop` 把 `dsh-pack-bench` 加进 Cordis。
