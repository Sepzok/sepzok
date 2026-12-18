# 首页小组件（`demo-home-widget`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-home-widget` |
| name | 首页小组件 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-home-widget` |
| packageKey | `—` |
| platformExampleIds | `home-widget` |
| heavy | `false` |

## 2. 用户价值

添加到应用库后，首页出现一张今日计数卡片。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学/引导或平台能力演示。
- **非目标**：官方架上直接当个人应用长期写入；把完整页当成卡片入口。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `home-widget`
- 先 `write_file widget.html`，再 `set_meta({ homeWidget: { entry, size } })`
- 先添加到应用库；只从内置打开，首页不会出现这张卡片

## 5. 文件结构

`index.html` / `styles.css` / `main.js` / `widget.html`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 本地键使用应用前缀；宿主 storage 按 appId 隔离
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 复制到应用库后首页自动钉上卡片
- [ ] 卡片用 `height:100%`，无 `100vh` / `100dvh`
- [ ] 点空白打开完整应用；「加一」自己拦住点击
- [ ] 官方预览不落库

## 8. Studio Agent 参考要点

- 流程：`read_agent_workflow` → `home-widget-skeleton`
- 短 API：`read_platform_example` → `home-widget`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：补内置首页卡片演示，并引导 Studio 先写文件再声明
