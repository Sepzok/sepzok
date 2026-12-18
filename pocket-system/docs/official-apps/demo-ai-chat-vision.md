# AI 识图演示（`demo-ai-chat-vision`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-ai-chat-vision` |
| name | AI 识图演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-ai-chat-vision` |
| packageKey | `—` |
| platformExampleIds | `ai-chat-with-image` |
| heavy | `false` |

## 2. 用户价值

相册或拍照后用 `pocket.ai.chat` 问图；安装版可走本机 Qwen 3.5 识图。禁硬编码 Key。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；验证宿主多模态 / 本机识图。
- **非目标**：官方架上直接当个人应用长期写入；硬编码第三方 API Key；在沙箱臆造未注入的宿主 API。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `ai-chat-with-image`
- 相册 / 相机：宿主 `requestHostPermission('media_images'|'camera')`；安装版 WebView 文件选择器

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
- [ ] 安装版选本机模型后可对真实照片提问

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `ai-chat-with-image`
- 整包：`list_official_templates` / `read_official_template_file`（若已启用）
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例
- 文档与 `packages:build` / registry 交叉校验

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：本机识图验证演示；与短答 / 流式并列
