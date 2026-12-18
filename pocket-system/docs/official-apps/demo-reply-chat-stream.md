# 本机流式演示（`demo-reply-chat-stream`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-reply-chat-stream` |
| name | 本机流式演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-reply-chat-stream` |
| packageKey | `—` |
| platformExampleIds | `reply-chat-stream` |
| heavy | `false` |

## 2. 用户价值

sepzok.reply.chatStream；须下载本机模型。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学/引导或平台能力演示。
- **非目标**：官方架上直接当个人应用长期写入；硬编码第三方 API Key；调用 `pocket.ai` / `pocket-llm`。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `reply-chat-stream`
- requestedCapabilities: `sepzok-reply` / `chat_completions`

## 5. 文件结构

`index.html` / `styles.css` / `main.js` / `reply-provider-ui.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 本地键使用应用前缀；宿主 storage 按 appId 隔离
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 主路径可完成（或诚实空态）
- [ ] 移动端安全区 / 触控目标可用
- [ ] 本机模型未下载时不假装成功
- [ ] 官方预览不落库
- [ ] 不出现 `pocket.ai` 调用

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `reply-chat-stream`
- 整包：`list_official_templates` / `read_official_template_file`（若已启用）
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例
- 文档与 `packages:build` / registry 交叉校验

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：本机短答与官方 LLM 拆开后新增
