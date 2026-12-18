# 盲人 / 读屏优化（待办）

**状态：待办，未开工。** 2026-09 盘点；无对应实现 commit。定位见 [`PRODUCT_POSITIONING.md`](PRODUCT_POSITIONING.md) P1。Cursor 计划同题已 `deferred`，勿当进行中任务调度。

给后续实现 Agent：先守优先级与边界。技术选型可再定，但不要把「更多语音模型」当成无障碍交付。

## 现状

已有强语音栈（`sepzok.speech`、VoiceFirst、底栏听写、随造听写/键盘、Studio 气泡朗读），以及零散 `aria-*`。

还不是读屏友好产品：听写主路径是按住；首页/轻应用在 iframe 里对读屏不透明；无轻应用无障碍平台示例/闸门；无 TalkBack/VoiceOver 产品路径文档。

两条轨道不要混：

| 轨道 | 用户依赖 | 随造优势 |
| --- | --- | --- |
| 语音优先陪伴 | 说进去、听出来 | 已有 ASR/TTS，差异化大 |
| 读屏合规 | TalkBack / VoiceOver 扫界面 | 行业基线，现有 aria 零散 |

**推荐顺序：语音优先 → 宿主读屏 → 轻应用闸门。**

## Wave 1 — 语音主路径

目标：不依赖「看见并按住」，也能听写、听回复。

1. 听写可切换（非仅按住）：`VoiceFirstComposer`、`LauncherDock` / `dictationGesture`；开始/停止可激活；`aria-pressed` + `aria-live`；保留按住手势，界面不出现模式开关文案。
2. 创作回复可听：复用 `StudioMascotBubble` speak；流式结束与错误/暂停/完成用 `role="status"` / live region。
3. 点包包语音陪伴：`VoiceChatPage` 开关麦与播答可聚焦、有状态名。

验收：TalkBack 下「开始听写 → 说话 → 停止 → 得到最终字」；创作新回复可朗读；负例：不得只保留按住。

## Wave 2 — 宿主读屏导航

目标：读屏能独立走完底栏、库、设置、创作 chrome。

1. 底栏与听写：稳定命名、`aria-current`、面板开合宣布。
2. 库图标格：按钮名=应用名，装饰图 `aria-hidden`。
3. 设置列表：分组与行可聚焦，返回可宣布。
4. Modal / 告警：焦点落入、关闭后焦点回原处。
5. 首页 iframe：官方首页预设用带标签入口，避免纯画布宫格。

验收：桌面 → 库开应用 → 设置某一项 → 返回；装饰控件不得进焦点序。

## Wave 3 — Agent 轻应用默认可读

1. 平台示例（如 `a11y-light-app-basics`）：label、live region、图标旁文字、勿仅 canvas 可点。
2. `catalog` + `systemPrompt` 索引；约束包在合适题材提示 `read_platform_example`。
3. 可选闸门：拒绝「仅图标无名字的关键按钮」（网页 + Kotlin 对齐）。

## 明确不做

- 单独的「无障碍模式」设置开关（读屏/语音应默认可达）
- 游戏 canvas / 绑骨工坊的完整触觉替代
- 升协议版本、改宿主开机三级
- 用「更多语音模型」冒充无障碍交付

## 建议首发切片（开工时）

只做 Wave 1 第 1–2 项（听写可切换 + 创作朗读/live region），复用现有 `sepzok.speech`。
