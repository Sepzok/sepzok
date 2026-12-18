# 角色实时聊（`mascot-live-chat`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `mascot-live-chat` |
| name | 角色实时聊 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `platform` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `mascot-live-chat` |
| platformExampleIds | `speech-asr`, `speech-tts`, `reply-chat-oneshot`, `home-info` |
| heavy | `false` |

## 2. 用户价值

自绘角色舞台：按住说话听写，本机短答，朗读回答；可选同步到首页信息栏。不进安装包，打开 `vendor/sepzok-samples/mascot-live-chat.sepzok.json` 装入。

## 3. 范围与非目标

- **范围内**：听写、本机短答、朗读、应用内舞台气泡；可选 `sepzok.home.info`。
- **非目标**：内置进 APK；调用宿主吉祥物桥；硬编码第三方 Key；在 iframe 里 `getUserMedia`。

## 4. 依赖宿主 API

- `sepzok.speech.listen` / `record` + `recognize`、`speak`
- `sepzok.reply.chat`
- 可选 `sepzok.home.info.say` / `clear`

## 5. 文件结构

`index.html` / `styles.css` / `main.js`
