# 语音输出演示（`demo-speech-tts`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-speech-tts` |
| name | 语音输出演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-speech-tts` |
| packageKey | `—` |
| platformExampleIds | `speech-tts` |
| heavy | `false` |

## 2. 用户价值

输入一段文字，用 `pocket.speech.speak` 合成并播放；无桥时诚实报错。

## 3. 范围与非目标

- **范围内**：平台能力演示；复制后在已登录、已授权 `pocket-speech` 的设备上试合成。
- **非目标**：硬编码 OpenSpeech Key；预览环境假装播放成功。

## 4. 依赖宿主 API / 权限 / 网关

- `pocket.speech.speak`
- `requestedCapabilities`: `pocket-speech` / `speech_synthesis`
- platform-examples: `speech-tts`

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`origin.type = official-copy`
- 草稿与记录用 `pocket-demo-speech-tts-` 前缀
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 有桥时能合成并播放，或诚实失败
- [ ] 无桥时横幅说明，不假装成功
- [ ] 触控目标 ≥ 44px；安全区可用
- [ ] 无原生系统弹窗（不用 `alert` / `confirm`）

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `speech-tts`
- 整包：`list_official_templates` / `read_official_template_file`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 音色列表随当前供应商变化：豆包走云端 speakers；Piper 仅小雅；Kokoro 为 v1.1-zh 的 103 音。设置页与演示均可试听并 selectSpeaker。

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：补齐平台演示里缺失的语音输出例
