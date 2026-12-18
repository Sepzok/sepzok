# 跨设备听写（`demo-mine-host-dictation`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-mine-host-dictation` |
| name | 跨设备听写 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-mine-host-dictation` |
| platformExampleIds | `mine-host-speech`, `speech-asr` |
| heavy | `false` |

## 2. 用户价值

按住说话听写；本机不够时用你的其它设备识别，结果写回本页。

## 3. 范围与非目标

- **范围内**：演示跨设备听写与结果回写。
- **非目标**：iframe 里 `getUserMedia`；硬编码第三方 Key。

## 4. 依赖宿主 API

- platform-examples: `mine-host-speech`, `speech-asr`
- `sepzok.speech`（可经 mesh 落到其它我的设备）

## 5. 文件结构

`index.html` / `styles.css` / `main.js` / `voice-listening.css`
