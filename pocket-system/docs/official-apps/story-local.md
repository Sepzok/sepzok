# 本机小说（`story-local`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `story-local` |
| name | 本机小说 |
| kind | `app` |
| tier | `complex` |
| source | `cloud` |
| domain | `journalLife` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `story-local` |
| packageKey | `pocket.story-local` |
| platformExampleIds | `ai-chat-stream`, `story-local-shape`, `share-send` |
| heavy | `false` |

## 2. 用户价值

设定/大纲、流式写章、续写队列与导出。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学/引导或平台能力演示。
- **非目标**：官方架上直接当个人应用长期写入；硬编码第三方 API Key；在沙箱臆造未注入的宿主 API。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `ai-chat-stream`, `story-local-shape`, `share-send`

## 5. 文件结构

`index.html` / `styles.css` / `main.js`（或 factory 预设）

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 本地键使用应用前缀；宿主 storage 按 appId 隔离
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 主路径可完成（或诚实空态）
- [ ] 移动端安全区 / 触控目标可用
- [ ] 无网关 / 无权限时不假装成功
- [ ] 官方预览不落库
- [ ] （LLM 模板）配置 `CLOUD_LLM_*` 后 live smoke 可通过；缺 key 显式 FAIL

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `ai-chat-stream`, `story-local-shape`, `share-send`
- 整包：`list_official_templates` / `read_official_template_file`（若已启用）
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例
- 文档与 `packages:build` / registry 交叉校验

## 10. 实现波次与 changelog

- **波次**：A→D
- **changelog**：由 `scripts/generate-official-template-assets.mjs` 生成文档骨架；预设随同脚本落地
