# Agent 插件：标准 harness 与附着

对人入口叫 **项目** 与 **轻应用**。工程 id：`official.coding`（项目）/ `official.app`（轻应用附着）。

完整产品面与权威边界见 [`PRODUCT_SURFACE.md`](PRODUCT_SURFACE.md)。宿主插件骨架见 [`HOST_PLUGINS.md`](HOST_PLUGINS.md)。创作方式 pack 格式见 [`studio-harness.md`](studio-harness.md)。

## 标准 harness

没有 DSH 时，宿主插件 `agent-official` 提供标准工具环（`runToolLoop`）。有 DSH 的桌面用 DSH / DeepSeek Harness 当标准环；随造不重写那份环。

标准环只做日常项目对话：

- 项目根内搜索、读取、修改、删除、重命名
- 在该根执行命令，回传 stdout / stderr / 退出码
- 本次改动的 diff、按需打开网页、提问、结束、按需读规则

边界是项目根：根外路径与根外命令失败可见。标准环 **不** 自带创作计划、轻应用预览必过、灵感页、platform-examples。

## 三个界面插件

| 插件 id | 提供 | 职责 |
| --- | --- | --- |
| `companion-page` | `ui.companionPage` | 登记 / 打开 / 关闭一页；无打开页时不占画面 |
| `quick-commands` | `ui.quickCommands` | 登记指令、设定当前可见集合；空集合不占画面 |
| `agent-companion` | `ui.agentCompanion` | **requires** 前两者；`enter(stage)` 打开对应页并只显示该阶段指令 |

`companion-page` 与 `quick-commands` **互不** `requires`。项目对话可以只有指令没有页；工具也可以只开一页当时没有指令。联动政策只写在 `agent-companion`。

`agent-official` 对这三份只做 optional inject。缺插件时通用对话仍成立；轻应用附着找不到 `agent-companion` 则失败可见。

## 轻应用附着

`official.app` 是挂在标准环上的官方 pack（`workspace: light-app`），不是第二套循环：

- 多出来的工具：创作计划、预览、测试、语法闸门、platform-examples 等
- 工作区切到轻应用正文
- 灵感 / 计划 / 预览登记为 `agent-companion` 的阶段

进入轻应用是插件 `activate`（叠附着），离开是 `deactivate`（卸附着）。标准循环里不写「如果是轻应用」。会话只读通用附着栈：工作区根、当前工具表、按需规则。附着为空即项目模式。

手机上这些工具 **进程内** 注册。不把手机创作改道到桌面或远程 MCP。桌面 DSH / Cursor 缺的预览与测试由 **本机 MCP** 包一层现有 `verify-app` kit；电脑不调用手机 Studio。

## DSH 跟进

DSH 不重写工具环。缺的是同一套「原语分开、组合插件联动」：

- `dsh-quick-commands`：当前可见指令集合（空则不占画面）
- 可 inject 的定制页服务（对话旁一页）
- 组合插件：`enter(stage)` 同时开页与指令

轻应用阶段登记在调用方，不进 quick-commands 内置示例，也不进 DSH 核心。

## 约定（以后都按这个做）

1. 标准 harness 保持干净；新能力做成宿主插件。
2. **先改进现有插件，改进不了再新建。** 禁止绕过插件席在视图里硬编码平行入口、子路由或第二套状态机（用户级 `prefer-existing-host-plugins.mdc`）。
3. 能单独用的插件互不硬依赖；要联动就另做组合插件。
4. 模式切换是附着 activate / deactivate，不是 MCP、也不是循环里的 `if light-app`。
5. 社区 harness 包仍是数据-only，拒绝 `entry`。`workspace: project` 若开放，工具白名单更严。

## 入口文案

| 位置 | 文案 |
| --- | --- |
| 底栏 / 一级入口 / 设置分组 | 项目 · 轻应用 |
| 项目空态 | 选择项目文件夹 |

禁止入口 / 分组标题：日常管理、专用应用、日常项目、做应用、编写/创建、编程/创作，以及单独的「日常 / 专用」。

## 手机：基础对话页 + 插件席（架构）

项目对话与轻应用创作共用**同一套基础对话页**；标准环与日常对话的用法不变。灵感 / 计划 / 预览 / 试跑与「四键」只经 `companion-page` · `quick-commands` · `agent-companion` 按需出现，不侵入标准对话骨架。

### 分层

| 层 | 职责 | 禁止 |
| --- | --- | --- |
| **BaseChatPage** | 唯一对话骨架：气泡流、输入条（键/麦）。日常 / 项目 / 轻应用三处都挂这一壳。气泡 chrome、长文折叠、`speak*` 非技术展示、气泡附带动作（ask/prompt / quick-commands）是**标准对话合同**（`components/chat` · `lib/chat`），不是轻应用专用 | 在骨架里写 `if (light-app)` 改底栏结构；为创作另做第二套对话页；把折叠 / speak / 气泡动作只留在 Studio IM |
| **AgentCompanionChrome** | 插件席：无打开页且可见指令为空 → **不占画面** | 在创作 sheet 再维护平行的 idea/plan/preview 主路由 |
| **附着栈** | 工具表与工作区；空 = 项目/日常，`official.app` = 轻应用 | 用循环内 `if light-app` 代替 activate/deactivate |

日常长按进对话：附着空 + companion `leave` → 无四键、无弹窗。  
项目：同一 BaseChatPage + `official.coding`；可有指令，无轻应用阶段页。  
轻应用：同一 BaseChatPage + `activateLightAppAttachment` → `enter(idea)` → **主动开灵感弹窗**；四键 = 当前 stage 的 `quickCommands.listVisible()`。

### 在现有三插件上改进（不新开平行机制）

1. **`companion-page`**：手机默认 `presentation: 'modal'`（桌面项目可 inline）。关页 = `close()` / `leave()`。页面正文由宿主按 `pageId` **slot 登记**渲染（灵感/计划/预览面板）；capability 核只存 id/title/opaque，不引入 React。
2. **`quick-commands`**：轻应用入口（创意、计划、预览、历史四步，加头部动作运行）登记为 command；`setVisible([])` 即藏条。创作 sheet 头上是**对话 / 制作**两页签（`create-page-tabs`：`create-open-chat` 为底、`create-open-make`）；选中制作后出现步骤行（`create-page-steps`：`create-open-idea|plan|preview|history`，`aria-current='step'` 表当前步骤）；运行（`create-open-run`）是 `tier: 'head-action'`，在头部右侧的 `create-head-actions`，不是步骤。历史（`create-open-history`，面 `create-history-page`）列计划版本与应用版本，是去处而不是进度步骤，所以没有进度条。步骤行只在制作页签下挂载；回到对话须点 `create-open-chat`，不再靠重复点已选步骤回退。
3. **`agent-companion`**：继续只做 `enter` / `leave`。气泡关联是 chrome 渲染锚点（默认最近助手气泡），不是新宿主插件，也不是标准环工具。

创作**过程条**（制作中进度）可保留，但**不得**再兼四键页签；四键只来自 `quick-commands`。

### 收敛

- `StudioCreateSheet` / 项目会话 / `VoiceChatPage` → 同挂 BaseChatPage；创作另挂 `AgentCompanionChrome`（与 `ProjectView` · `StudioSurfaceView` 同模式）。
- 创作 sheet 页签与步骤 testid（`create-open-chat|make` + 四步，运行另在头部）与 `quickCommands.listVisible()` / command 对齐；e2e 经 `create-page-tabs` / `create-page-steps` 断言，不靠已删除的 `create-bubble-page-actions` 底条。
- 删除创作 sheet 内以 `page === 'idea'|'plan'|'preview'` 为真相的主路由。

### 验收（机制 + 负例）

- 日常对话、无轻应用附着：无 `sepzok-companion-commands`、无四键入口。
- 激活轻应用：`companionPage` 打开 `light-app-idea`（或现行 stage 页 id），呈现为 modal；对话骨架仍是 BaseChatPage。
- 可见四键来自 `quickCommandsApi.listVisible()`（或 chrome `data-command-id`），不是平行硬编码条。
- 负例：`create-process-dock` 内不再出现 `create-open-idea|plan|preview|run`；标准环 system prompt 不写创作四键。
