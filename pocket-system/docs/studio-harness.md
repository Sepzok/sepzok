# Studio 创作方式（harness pack）

对人的设置页叫「创作方式」。代码里是 `StudioHarnessPack`，格式 `zaoget-studio-harness`。

不要和设置里的「自动化规则」（L4 本机偏好、`search_harness_rules`）混在一起。可变规则仍按需读取，禁止 unshift 进 system 前缀。

## 路由

宿主槽 `studio.harness`：`studio-harness-facade` 做 `resolve` / `run` / `list`。官方与本机加入的方式都是 backend。Studio 只打 facade。`agent-official` 只跑 kernel。

顺序（单一来源，不暗回落）：

1. 应用钉了 `studioHarnessId` 且该方式可用 → 用它；没有或已关掉 → 失败
2. 否则用设置里「从哪里进，用哪种」
3. 表缺项 → 官方默认
4. 本机短答只接受够短的「单页」类方式

Play / 立体建模仍是一级模块。别人做的方式不能用在这两处。

新建应用时，创建页名称下面可以换做法，默认「跟默认」，不挡主路径。设置「创作方式」里按做法查看已指定的应用，可以指定或改回默认。

## 社区数据包（A）

设置 → 开发者选项 → 创作方式 → 从文件加入。和轻应用一样走打开文件，不是商店。总规则见 [EXTENSIBILITY_CONTRACT.md](EXTENSIBILITY_CONTRACT.md)。JSON 必须是：

```json
{
  "format": "zaoget-studio-harness",
  "version": 1,
  "id": "community.example",
  "title": "短名",
  "domain": "page",
  "workspace": "page",
  "systemPrompt": "……",
  "tools": ["list_files", "read_file", "write_file", "edit_file", "set_meta", "check_preview", "ask_user", "finish"],
  "loop": { "requirePreview": true, "requireTests": "never" }
}
```

`workspace` 只能是 `light-app`、`page`，或（官方）`project`。社区包不得用 `project` 冒充标准 coding 环并挂预览/创作计划闸门。见到 `entry` 或未知工具名则整份不用。工具仍是官方实现，只能点名白名单。第三种「重应用」工作区未做，见 [`HEAVY_APP_RUNTIME.md`](HEAVY_APP_RUNTIME.md)。

官方标准环 id：`official.coding`（`workspace: project`）。轻应用默认附着：`official.app`（`workspace: light-app`）。入口与插件约定见 [`AGENT_PLUGINS.md`](AGENT_PLUGINS.md)。

可选开场（不写则社区包不用官方选例子）：

```json
{
  "emptyNotice": "空槽上一句说明",
  "composerPlaceholder": "输入条提示",
  "chrome": { "createGuide": true }
}
```

`chrome.createGuide` 只对轻应用有意义：默认关；要官方选例子时才打开。单页没有创建向导。钉了包但包不可用时，不会退回官方开场。

恶意提示词仍可能改该应用文件；只作用于该应用工作区。

## 预留可执行（B）

```text
entry?: { kind: "worker"; sha256: string; permissions: string[] }
```

v1 解析见到 `entry` 即失败。与宿主插件 E3 同一门槛：未做隔离执行前不开放。

## 创作实验开关（开发调试）

日常创作加号菜单不再露出 Flow / Output 实验开关。入口只在 **设置 → 开发者选项 → 开发调试 → 创作实验**（具备打包、应用更新或键盘能力的完整包可见）。运行时仍读原 storage 键，默认行为不变。

| 开关 | 键 | 默认 |
| --- | --- | --- |
| 并行改文件 | `sepzok.dev.toolParallel` | 关（仅 `official.app` 生效） |
| 后台预览任务 | `sepzok.dev.bgJobs` | 关 |
| 制作中发送判断 | `sepzok.dev.busyBarge` | 关 |
| 只读探索 | `sepzok.dev.exploreReadonly` | 关 |
| 思考模式 | `sepzok.studio.thinkingEnabled` | 开 |
| 边写边显示 | `sepzok.studio.liveOutput` | 开 |
| 立体游戏 | `sepzok.studio.allowHeavyProjects` | 关（开启有确认） |

MiniCPM 短上下文 overlay 仍按 harness pack 存储；加号菜单不再露出对应行。改键后经 `notifyStudioDevPrefs` 通知已打开的 Studio。
