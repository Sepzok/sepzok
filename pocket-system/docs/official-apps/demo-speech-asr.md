# 语音输入演示（`demo-speech-asr`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-speech-asr` |
| name | 语音输入演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-speech-asr` |
| packageKey | `—` |
| platformExampleIds | `speech-asr` |
| heavy | `false` |

## 2. 用户价值

按住说话，由 `pocket.speech.record` 采集 16 kHz WAV（安装版走原生麦）；说话过程用 `snapshot` 周期识别出字，松手再 `recognize` 定稿。未授权时诚实报错。

## 3. 范围与非目标

- **范围内**：平台能力演示；复制后可在已登录、已授权 `pocket-speech` 的设备上试识别。
- **非目标**：硬编码 OpenSpeech Key；在轻应用 iframe 里 `getUserMedia`；把 MediaRecorder webm 标成 wav；预览环境假装识别成功。

## 4. 依赖宿主 API / 权限 / 网关

- `pocket.speech.record`（安装版走原生麦；`snapshot` 边说边出字）
- `pocket.speech.recognize`
- `openHostAppSettings`（永久拒绝或麦被占用后由按钮打开）
- `requestedCapabilities`: `pocket-speech` / `speech_recognize`
- platform-examples: `speech-asr`
- WebView 自采对照：`demo-speech-asr-webaudio` / `speech-asr-webaudio`

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`origin.type = official-copy`
- 识别记录用 `pocket-demo-speech-asr-` 前缀
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 有桥时按住说话能出字，或诚实失败
- [ ] 无桥时横幅说明，不假装成功
- [ ] 触控目标 ≥ 44px；安全区可用
- [ ] 走 `pocket.speech.record`，勿在本应用里 `getUserMedia`

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `speech-asr`
- 整包：`list_official_templates` / `read_official_template_file`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 安装版走原生麦；网页请允许使用麦克风

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：轻应用改走宿主采集；WebView 自采拆到对照演示
