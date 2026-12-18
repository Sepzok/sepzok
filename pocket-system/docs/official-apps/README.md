# 官方应用模板

应用内**没有**官方云架。目录字段 `source: cloud` 只表示「不进安装包」，正文在 [`vendor/sepzok-samples`](../../vendor/sepzok-samples/README.md)，下载文件后用随造打开。发现页只列安装包里的内置演示。

下列条目是**模板**，不是个人应用。内置条目的使用方式：

| kind | 主 CTA |
|---|---|
| app / domain | **复制使用** |
| home | **套用布局**（或复制为用户 home） |
| skin | **套用外观**（或复制为用户皮） |
| scene | **启用场景**（域应用装到用户侧） |

- 单一真相源：[`src/lib/officialTemplates/catalog.ts`](../../src/lib/officialTemplates/catalog.ts)
- 单篇结构：[`_template.md`](./_template.md)
- 每条目前一份：`docs/official-apps/<id>.md`
- 宿主流程（不是模板）：[投到大屏](./display-cast.md)

## 总表

| id | 名称 | kind | tier | source | domain | status | 波次 |
|---|---|---|---|---|---|---|---|
| `demo-remind` | 提醒演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-alert` | 全屏唤起演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-share-receive` | 接收分享演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-share-send` | 发出分享演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-clipboard` | 剪贴板演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-home-info` | 首页信息栏演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-mascot-live-chat` | 吉祥物实时聊天 | `app` | `standard` | `cloud` | `platform` | `ready` | B |
| `demo-capability` | 能力调用演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-session-data` | 会话数据演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-local-storage` | 本地存储前缀演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-mobile-safe` | 安全区与键盘 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-orientation` | 首选方向 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-status-bar` | 状态栏主题 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-media-pick` | 相册与拍照演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-camera-preview` | 实时开镜 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-activity-steps` | 步数演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-device-wake` | 常亮和震动 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-overlay-modal` | 居中弹层 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-app-theme` | 应用内换色 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-quick-actions` | 首页快捷操作 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-action-provide` | 记一条 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-action-invoke` | 调用记一条 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-list-preview` | 首页摘要 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-home-widget` | 首页小组件 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-scan-dispatch` | 扫码打开 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-web-search` | 联网搜索 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-connections` | 已配对连接 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-canvas-2d` | 平面小游戏 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-ports` | 场景端口发出 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-harness` | 会话归档演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-ai-chat` | AI 短答演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-ai-chat-stream` | AI 流式演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-ai-chat-vision` | AI 识图演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-translate` | 中英互译演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-decision` | 本机决策演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-reply-chat` | 本机短答演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-reply-chat-stream` | 本机流式演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-mine-host-chat` | 问我的设备 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-mine-host-dictation` | 跨设备听写 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-speech-asr` | 语音输入演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-speech-asr-webaudio` | 语音输入 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `demo-speech-tts` | 语音输出演示 | `app` | `simple` | `builtin` | `platform` | `ready` | B |
| `speech-ime` | 随造听写 | `app` | `simple` | `cloud` | `platform` | `ready` | 线上架 |
| `hello-official` | 官方示例：你好 | `app` | `simple` | `cloud` | `platform` | `ready` | A |
| `xiangqi-drill` | 象棋残局练习 | `app` | `standard` | `cloud` | `boardGames` | `ready` | C |
| `mahjong-score` | 麻将计分器 | `app` | `standard` | `cloud` | `boardGames` | `ready` | C |
| `gomoku-local` | 五子棋同机 | `app` | `standard` | `cloud` | `boardGames` | `ready` | A2 |
| `memory-flip` | 翻牌配对 | `app` | `standard` | `cloud` | `boardGames` | `ready` | A2 |
| `moba-minimap` | 迷你推塔战 | `app` | `standard` | `cloud` | `lightGames` | `ready` | C |
| `royale-circle` | 收圈生存 | `app` | `standard` | `cloud` | `lightGames` | `ready` | C |
| `tile-2048` | 2048 | `app` | `standard` | `cloud` | `lightGames` | `ready` | A2 |
| `brick-break` | 打砖块 | `app` | `standard` | `cloud` | `lightGames` | `ready` | A2 |
| `fitness-log` | 健身打卡 | `app` | `standard` | `cloud` | `healthNews` | `ready` | C |
| `news-clip` | 资讯收藏夹 | `app` | `standard` | `cloud` | `healthNews` | `ready` | C |
| `journal-sticker` | 手帐贴纸本 | `app` | `standard` | `cloud` | `journalLife` | `ready` | C |
| `req-board` | 需求看板 | `app` | `standard` | `cloud` | `productivity` | `ready` | C |
| `tutor-quiz` | 陪学小测本 | `app` | `standard` | `cloud` | `parentLearn` | `ready` | C |
| `fraction-story` | 分数原理闯关 | `app` | `standard` | `cloud` | `parentLearn` | `ready` | C |
| `zhuanchang` | 转场 | `app` | `standard` | `cloud` | `productivity` | `ready` | A |
| `today-workbench` | 今日工作台 | `app` | `standard` | `cloud` | `productivity` | `ready` | A |
| `ai-rewrite` | 文案润色 | `app` | `standard` | `cloud` | `productivity` | `ready` | C |
| `ai-summarize` | 笔记摘要 | `app` | `standard` | `cloud` | `productivity` | `ready` | C |
| `ai-translate` | 中英互译 | `app` | `standard` | `cloud` | `productivity` | `ready` | C |
| `pocket-ledger` | 记账 | `app` | `standard` | `cloud` | `productivity` | `ready` | 线上架 |
| `water-sip` | 一口水 | `app` | `standard` | `cloud` | `healthNews` | `ready` | 线上商业架 |
| `habit-dots` | 点阵习惯 | `app` | `standard` | `cloud` | `productivity` | `ready` | 线上商业架 |
| `countdown-board` | 倒数日 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `packing-kit` | 出行匣 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `recipe-box` | 家常匣 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `tip-split` | 聚餐分账 | `app` | `standard` | `cloud` | `productivity` | `ready` | 线上商业架 |
| `focus-timer` | 一颗番茄 | `app` | `standard` | `cloud` | `productivity` | `ready` | 线上商业架 |
| `plant-care` | 绿植日历 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `gift-notes` | 送礼备忘 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `weixin-desk` | 店招 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `weixin-chat` | 口信 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `shensui-ban` | 随身办 | `app` | `standard` | `cloud` | `productivity` | `ready` | 线上商业架 |
| `color-cards` | 配色卡 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `caption-strip` | 字幕条 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `breath-box` | 呼吸方 | `app` | `standard` | `cloud` | `healthNews` | `ready` | 线上商业架 |
| `grocery-run` | 买菜单 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `movie-pick` | 今晚看 | `app` | `standard` | `cloud` | `journalLife` | `ready` | 线上商业架 |
| `stretch-desk` | 工位拉伸 | `app` | `standard` | `cloud` | `healthNews` | `ready` | 线上商业架 |
| `snake-lane` | 贪吃蛇 | `app` | `standard` | `cloud` | `lightGames` | `ready` | 线上商业架 |
| `word-guess` | 五字猜 | `app` | `standard` | `cloud` | `lightGames` | `ready` | 线上商业架 |
| `mines-grid` | 扫雷格 | `app` | `standard` | `cloud` | `boardGames` | `ready` | 线上商业架 |
| `slide-fifteen` | 移格十五 | `app` | `standard` | `cloud` | `boardGames` | `ready` | 线上商业架 |
| `connect-four` | 四子棋 | `app` | `standard` | `cloud` | `boardGames` | `ready` | 线上商业架 |
| `match-three` | 三消果 | `app` | `standard` | `cloud` | `lightGames` | `ready` | 线上商业架 |
| `piano-tap` | 节奏点 | `app` | `standard` | `cloud` | `lightGames` | `ready` | 线上商业架 |
| `solitaire-klondike` | 纸牌接龙 | `app` | `standard` | `cloud` | `boardGames` | `ready` | 线上商业架 |
| `tetris-drop` | 方块落 | `app` | `standard` | `cloud` | `lightGames` | `ready` | 线上商业架 |
| `idiom-chain` | 成语接龙 | `app` | `standard` | `cloud` | `parentLearn` | `ready` | 线上商业架 |
| `sudoku-nine` | 数独九宫 | `app` | `standard` | `cloud` | `boardGames` | `ready` | 线上商业架 |
| `reversi-local` | 黑白棋 | `app` | `standard` | `cloud` | `boardGames` | `ready` | 线上商业架 |
| `ai-chat` | AI 对话 | `app` | `complex` | `cloud` | `platform` | `ready` | A→D |
| `story-local` | 本机小说 | `app` | `complex` | `cloud` | `journalLife` | `ready` | A→D |
| `demo-lan-room` | 局域网房间 | `app` | `complex` | `builtin` | `platform` | `ready` | D |
| `webgl-avatar-studio` | 捏脸工坊 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | 角色检验 |
| `webgl-model-studio` | 道具工坊 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | 低模道具导出 |
| `webgl-lite` | 3D 轻量场景演示 | `app` | `simple` | `cloud` | `heavy3d` | `ready` | D (v1.0.1) |
| `webgl-full` | 3D 完整教学场景 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | D (v1.0.2) |
| `webgl-game` | 3D 水晶庭院 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | D (v1.0.0) |
| `webgl-royale` | 荒岛突围 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | D (v1.0.5) |
| `webgl-moba` | 棱光峡谷 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | D (v1.0.0) |
| `webgl-wilds` | 双域漫游 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | Wave5 (v1.0.1) |
| `webgl-runner` | 日光轨道 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | A2 |
| `webgl-defense` | 铁格塔防 | `app` | `standard` | `cloud` | `heavy3d` | `ready` | A2 |
| `reference-skin` | 参考主题 | `skin` | `standard` | `builtin` | `skin` | `ready` | E |
| `skin-hum` | hum | `skin` | `standard` | `builtin` | `skin` | `ready` | E |
| `skin-cobalt` | cobalt | `skin` | `standard` | `builtin` | `skin` | `ready` | E |
| `skin-editorial` | editorial | `skin` | `standard` | `builtin` | `skin` | `ready` | E |
| `skin-bloom` | bloom | `skin` | `standard` | `builtin` | `skin` | `ready` | E |
| `skin-terminal` | terminal | `skin` | `standard` | `builtin` | `skin` | `ready` | E |

条数以 `OFFICIAL_TEMPLATES` 为准；本表为文档索引。内置 `kind=app` 都是平台示例（`shelfRole: example`，发现页叫「内置示例」）。`source: cloud` 的消费向应用 / 游戏 / WebGL / 完整 AI 对话等不进安装包，正文在 `vendor/sepzok-samples`。对人用词见 [`docs/CONTENT_TAXONOMY.md`](../CONTENT_TAXONOMY.md)。首页套装 / 场景 / 教师学生等域应用已下架，只保留主题。

## 波次看板

| 波次 | 内容 |
|---|---|
| A | 现有业务包 + hello-official 模板语义 |
| B | 全部 simple `demo-*`（含 AI 短答/流式） |
| C | createGuide 标准应用 + ai-rewrite / summarize / translate |
| D | complex（ai-chat / story / lan / webgl）打磨 + LLM live |
| E | home / skin / scene / 域应用 |
| 线上架（历史列名） | 曾表示「须 L2 下载」。现：不进安装包，正文在 `vendor/sepzok-samples`，应用内不下 |

## LLM 模板与 live 测试

轻应用内 LLM（`demo-ai-chat`、`demo-ai-chat-stream`、`demo-ai-chat-vision`、`ai-rewrite`、`ai-summarize`、以及 complex `ai-chat` / `story-local`）**禁止**在应用内硬编码 API Key；统一走宿主 `pocket.ai.chat` / `chatStream`（`requestedCapabilities: pocket-llm / chat_completions`）。本机短答用 `demo-reply-chat` / `demo-reply-chat-stream` 与 `pocket.slm`（`pocket-slm`），不要和官方 LLM 混用。中英互译（`ai-translate`）走 `pocket.translate`（`pocket-translate` / `translate`），不要用 `pocket.ai` / `pocket.slm` 做翻译。

### 配置

在旁边服务仓的环境文件里设置：

- `CLOUD_LLM_API_KEY`
- `CLOUD_LLM_BASE_URL`（若需要）
- `CLOUD_LLM_MODEL`

本地 live 冒烟脚本应**显式读取**上述变量；**缺 key → FAIL**，禁止 mock 冒充通过。

### 建议命令（随仓库脚本落地）

- Studio Agent：`npm run agent:live-smoke`（读 `CLOUD_LLM_*`）
- 轻应用：`npm run app:live-llm-smoke`（若已添加）：复制模板 → 注入宿主 LLM → `chat` + `chatStream`（含 cancel）
- CI 默认**不**跑 live（无密钥）

### 费用注意

每模板固定 1～2 次短 prompt；发布前手动或受控 job 执行，避免在 PR CI 刷模型。

## 生成器

```bash
node scripts/generate-official-template-assets.mjs
```

会写入 `src/lib/presets/<slug>/`（跳过已有 `main.js` >50 行的目录）、嵌入 [`demoPresets.ts`](../../src/lib/officialTemplates/demoPresets.ts)，并刷新本目录文档骨架。
