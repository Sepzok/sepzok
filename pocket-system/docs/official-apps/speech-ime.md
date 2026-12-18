# 随造听写（`speech-ime`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `speech-ime` |
| name | 随造听写 |
| kind | `app` |
| tier | `simple` |
| source | `cloud` |
| domain | `platform` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `speech-ime` |
| packageKey | `—` |
| platformExampleIds | `speech-ime` · `speech-asr` · `ime-pinyin` · `ime-pad-keys` · `ime-pad-fit` |
| heavy | `false` |

## 2. 用户价值

复制后把按住说话做成系统键盘。字进微信、备忘录等当前输入框。

## 3. 范围与非目标

- **范围内**：`acceptKeyboard: true` 后出现在设置 → 键盘，点选即占用（也可 `pocket.ime.claim`）；默认仍用内置听写。键盘面用 `pocket.speech.record` + `recognize` + `pocket.ime.commit`。
- **非目标**：改写/润色；密码/PIN 框写入（宿主用内置键盘）；在 iframe 里自绘一套未 claim 的假键盘。
- 组字 / `sendKey` / 剪贴板读取 / `pocket.slm` 润色是输入法 API 的可选项；随造听写不用。

## 4. 依赖宿主 API / 权限 / 网关

- `pocket.ime`（claim / status / field / commit / openSettings / showPicker）
- `pocket.speech.record` · `pocket.speech.recognize`
- `requestedCapabilities`: `pocket-speech` / `speech_recognize`
- 安装版才能当手机键盘；网页里只在随造里打字；桌面 `status().available === false`

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`origin.type = official-copy`
- 前缀 `pocket-speech-ime-`（本包暂不落业务数据）
- 预览 ephemeral；占用只在安装版生效

## 7. 验收清单

- [ ] 复制后出现在设置 → 键盘；点选后能打开系统输入法设置或切换器
- [ ] 在设置 → 键盘点选本应用后，系统输入框聚焦时出现本应用键盘面
- [ ] 按住说话能 `commit`，或诚实失败（无引擎/无麦）
- [ ] 密码/PIN 出现内置键盘，轻应用不能写入
- [ ] 桌面预览不假装可用

## 8. Studio Agent 参考要点

`read_platform_example` id=`speech-ime`（通用输入法）与 `speech-asr`（按住说话）。听写只是 `pocket.ime.commit` 的一种做法。

## 9. 已知缺口 / 下一优化点

- 键盘面识别走本机推理桥；设置页里的云识别不进系统键盘槽。
- 未 claim 时原生槽仍保留旧听写面板作退路。

## 10. 实现波次与 changelog

- 波次：线上架
- changelog：首发通用输入法宿主上的听写应用
