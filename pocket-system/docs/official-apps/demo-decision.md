# 本机决策演示（`demo-decision`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-decision` |
| name | 本机决策演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `demo-decision` |
| packageKey | `—` |
| platformExampleIds | `decision-system-one` |
| heavy | `false` |

## 2. 用户价值

sepzok.decision.systemOne 选择题 / 打分 / 是否；须下载多语言决策。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学/引导或平台能力演示。
- **非目标**：官方架上直接当个人应用长期写入；硬编码第三方 API Key；调用 `sepzok.ai` / 云端决策接口。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `decision-system-one`
- requestedCapabilities: `sepzok-decision` / `systemOne`

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 本地键使用应用前缀；宿主 storage 按 appId 隔离
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 主路径可完成（或诚实空态）
- [ ] 移动端安全区 / 触控目标可用
- [ ] 多语言决策未下载时不假装成功
- [ ] 官方预览不落库
- [ ] 不出现 `sepzok.ai` 调用

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `decision-system-one`
- 整包：`list_official_templates` / `read_official_template_file`（若已启用）
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例
- 文档与 `packages:build` / registry 交叉校验

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：多语言本机决策内置演示
