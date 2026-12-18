# 随身办（`shensui-ban`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `shensui-ban` |
| name | 随身办 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `productivity` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `shensui-ban` |
| packageKey | `pocket.shensui-ban` |
| platformExampleIds | `companion-act` · `ai-chat-stream` · `remind-schedule` · `alert-call` · `web-search` · `speech-tts` · `speech-asr` · `share-send` · `share-receive` · `list-preview` · `local-storage-prefix` · `mobile-safe-layout` |
| heavy | `false` |

## 2. 用户价值

开口就能办的私人助手。提醒、搜索、记下、朗读走本机网关，不用装电脑上的命令行。

## 3. 范围与非目标

- **范围内**：流式对话；模型用 `<act skill>` 标签调用 remind / alert / note / search / speak；本事可单独开关并用；快捷条与未授权对话时也能直接办事；本机记事与办过流水；系统分享入站；首页一行摘要。
- **非目标**：在轻应用里跑电脑上的助手进程；替代「电脑会话」；硬编码模型/搜索密钥；把记事默认同步到云。

## 4. 依赖宿主 API / 权限 / 网关

- 对话：`pocket.ai.chatStream` / `pocket.ai.chat`（`pocket-llm` / `chat_completions`）
- 听写 / 朗读：`pocket.speech.listen` 或 `record` + `recognize`，以及 `speak`（`pocket-speech`）
- 搜索：`pocket.web.search` 或 `capability.invoke('pocket-web','web_search')`
- 提醒 / 唤起：`pocket.remind` / `pocket.alert`
- 分享：`acceptShare` + `pocket.share.consume` / `send`
- 首页摘要：`pocket.listPreview.set`

## 5. 文件结构

`index.html` / `styles.css` / `main.js` / `act.js` / `skills.js` / `llm-messages.js` / `listen-hold.js` / `direct.js` / `llm-messages.js` / `listen-hold.js` / `direct.js`

## 6. 复制后行为与 storage 约定

- 本地键前缀 `pocket-shensui-ban-`
- 复制 → 新 `PocketApp.id`，空消息与记事
- 官方模板本体不持久化用户业务数据到云；预览 ephemeral

## 7. 验收清单

- [ ] 已配对并授权 pocket-llm 时可多轮对话；模型发出的 act 会变成「已办」卡片
- [ ] 未授权对话时诚实横幅，本事仍可单独用
- [ ] 关掉某项本事后，模型再调该项会提示去「本事」打开
- [ ] 无网关 / 无搜索 / 无语音时不假装成功
- [ ] 系统分享文本会填进输入框
- [ ] 官方预览不落库

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `companion-act`、`ai-chat-stream`、`remind-schedule`、`web-search`
- 勿把本模板全文塞进 system prompt
- 固定 system 前缀，本事状态插在最后一条 user 之前

## 9. 已知缺口 / 下一优化点

- 未做多会话归档（`harness.archiveSession`）
- 搜索结果二次总结依赖再一次模型调用，额度敏感
- 电脑上的助手走「电脑会话」轻应用，不在本应用内登录外部会话

## 10. 实现波次与 changelog

- **波次**：线上商业架
- **changelog**：1.0.0 初版
