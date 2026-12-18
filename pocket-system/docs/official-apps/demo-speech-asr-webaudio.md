# 语音输入（`demo-speech-asr-webaudio`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-speech-asr-webaudio` |
| name | 语音输入 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-speech-asr-webaudio` |
| packageKey | `—` |
| platformExampleIds | `speech-asr`, `speech-asr-webaudio` |
| heavy | `false` |

## 2. 用户价值

与「语音输入演示」同一条路：按住说话，由 `sepzok.speech.record` 采集（安装版走原生麦），再交给 `sepzok.speech.recognize`。

## 3. 范围与非目标

- **范围内**：宿主采集听写。
- **非目标**：轻应用 iframe 里 `getUserMedia` / `MediaRecorder`；硬编码密钥。

## 4. 依赖宿主 API / 权限 / 网关

- `sepzok.speech.record` / `recognize`
- `requestedCapabilities`: `sepzok-speech` / `speech_recognize`
- platform-examples: `speech-asr`（`speech-asr-webaudio` 只作停用提示，不要照抄旧自采）

## 5. 文件结构

`index.html` / `styles.css` / `main.js` / `speech-provider-ui.js`
