# 吉祥物实时聊天（`demo-mascot-live-chat`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-mascot-live-chat` |
| name | 吉祥物实时聊天 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `platform` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `demo-mascot-live-chat` |
| platformExampleIds | `speech-asr`, `speech-tts`, `reply-chat-oneshot`, `home-info` |
| heavy | `false` |

## 2. 用户价值

按住说话听写，本机短答，朗读回答，可选把回复同步到首页信息栏。不进安装包，打开 `vendor/sepzok-samples/demo-mascot-live-chat.sepzok.json` 装入。

## 3. 范围与非目标

- **范围内**：把听写、本机短答、朗读、信息栏提示串成一条实时聊天路。
- **非目标**：内置进 APK；硬编码第三方 Key；在 iframe 里 `getUserMedia`；再调 `sepzok.mascot`。

## 4. 依赖宿主 API

- `sepzok.speech.listen` / `record` + `recognize`、`speak`
- `sepzok.reply.chat`
- `sepzok.home.info.say`（可选同步信息栏）

## 5. 文件结构

`index.html` / `styles.css` / `main.js`
