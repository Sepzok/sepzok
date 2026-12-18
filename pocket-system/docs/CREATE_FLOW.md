# 创作流程验收

创作是核心。3D / 游戏 / 画素材工具面不在本清单。设置全页另册。

怎么验：先单测锁机制 → 模拟 LLM 的 e2e 尽量跑完整条、失败记一批再改 → 最后真实 BYOK（不进默认 `e2e:fast`）。

「回放」= `?pocket-create-replay=` / fixture 脚本 LLM。`create-plan-live` 与 `create-action-pair-byok` 才打真模型。

## 怎么做

1. 单测：选择是否进点子 user 消息、自由文本是否与按钮同意图、跨应用 `invoke` 是否不 `open`、提醒是否带可查看目标、过程/清单入口在对应 occupancy 下是否为真；噪音计须 `speech.record().level`（勿 iframe `getUserMedia`）。
2. 模拟 e2e：选题 → 出点子 → 改选择再出 → 用更早点子 → 清单可见 → 制作中过程可见 → 一对应用调用后留在调用方并出现带「查看」的提醒 → 第一版头栏目录图标已设 → 加号选「自备密钥」后空钥匙发送失败（不打真模型）。某步失败先记下，能继续就继续，再按整批修。
3. 真实 BYOK：模拟路径能跑完后再跑同一条。要钥匙；失败同样收集一批再改。

用户在首页点被调用应用自己的快捷动作，仍然打开该应用。只有另一个轻应用通过 `capability.invoke` 打过来时：写入待处理内容、不 `openApp`、宿主统一提醒；点「查看」才打开。

## 1. 选用途 / 能力 / 联动 / 偏好，再出点子

必须：选完后点子反映这些选择（至少选择进了发给模型的 user 消息；有联动时点子/计划带可供调用或要调用）。

负例：没选就出与选择无关的点子；选了可供调用却点子/计划里没有被调用动作。

代码：[`generateIdea.ts`](../src/lib/createGuide/generateIdea.ts)、`CreateGuideExamplePicker`、[`ideaAppActions.ts`](../src/lib/createGuide/ideaAppActions.ts)。

| 层 | 状态 |
| --- | --- |
| 单测 | `buildIdeaUserMessage` / 能力进 user（`generateIdea.test.ts`） |
| 模拟 e2e | `create-idea` 只点「出个点子」；完整选题出点子仍靠单测 + 加号面板 |
| BYOK | 未锁 |

## 2. 改选择后再出点子

必须：改用途 / 能力 / 联动 / 偏好后再生成一张；新卡对上新选择；旧卡还在。

负例：改了选择仍复读上一张。

| 层 | 状态 |
| --- | --- |
| 单测 | 意图 `reselect_*` / `lucky`（`createImIntent.test.ts`） |
| 模拟 e2e | `create-idea-again` 是同一选择下再出一张，不是改选择 |
| BYOK | 未锁 |

## 3. 用最新点子开工

必须：多张点子时「就用这个」/ 等价自由文本走最新一张。

| 层 | 状态 |
| --- | --- |
| 单测 | 底栏 `use_idea` |
| 模拟 e2e | `create-idea-again` |
| BYOK | 未锁 |

## 4. 用更早的点子开工

必须：点第一张或自由文本点名更早那张后开工；用户句含该标题，不含仅最新一张。

负例：点了更早的却执行最新一张。

| 层 | 状态 |
| --- | --- |
| 单测 | 意图别名 |
| 模拟 e2e | `create-idea-pick-prior`（按钮）；自由文本见第 6 条 |
| BYOK | 未锁 |

## 5. 一对应用：调用不跳转，宿主提醒

必须同时成立：

- 被调用方注册可被调用的动作（`quickActions` 或接收口）。
- 调用方在动作发生时真正 `capability.invoke`。
- 两边都实现；失败能看出是哪一侧、哪个动作名。
- 成功时调用方不离开当前页；宿主一条提醒，含「查看」；点了才打开被调用应用并带上内容。

负例：只注册一侧；两侧注册但没发出；发出了却直接 `open`；提醒没有查看。

向对方要数据（回答口）：被调用方声明带 `handler` 的输入口（须同时有 `packageKey`），`capability.invoke` 返回 `{ ok: true, kind: 'result', result }`，`result.json` 是对方当场的答复。宿主在隐藏沙箱里跑 handler，对方不必打开，也不出「查看」提醒；对方没有答复就以 `no_answer` 失败，调用方要提示，不用缓存或默认值顶替。快捷动作和无 `handler` 的输入口仍是单向交接。示例：做同款里的「记花销」回答本周已记的合计，「购物清单」把它显示在清单顶上。

互联是增强，带互联的应用独立使用也完整：对方应用按 `pkg:` / `light:` 在调用时从应用库解析，装的先后与事后删除都不影响；对方不在时 `invoke` 以 `error.code === 'not_installed'` 失败。`pkg:` / `light:` 的 `requestedCapabilities` 行都写 `optional: true`（打开时不弹授权，首次真正调用才询问，对方没装就不询问），应用代码自己判断 `not_installed`，把联动那块隐藏或弱化，不弹错误；宿主对这个 code 不出修复提示、不记问题单。其它 code（对方有应用但没这个动作、没有答复）仍是真故障。finish 闸门检查这两点。示例：「购物清单」没装「记花销」时照常记清单，顶部合计不出现；装上之后自动出现。

代码：[`lightAppInvoke.ts`](../src/lib/capability/lightAppInvoke.ts)、[`portRequest.ts`](../src/lib/scene/portRequest.ts)、[`portHostNotice.ts`](../src/lib/scene/portHostNotice.ts)、[`PortHostNoticeHost`](../src/components/PortHostNoticeHost.tsx)。

| 层 | 状态 |
| --- | --- |
| 单测 | 跨应用 quickAction：写入 pending、不出 `open`、有 success 提醒（`lightAppInvoke.test.ts`） |
| 模拟 e2e | `create-action-pair` 与 `demo-action-invoke`：调用后仍在调用方 + 提醒含查看；点查看后被调用页出现正文 |
| BYOK | `create-action-pair-byok`（`npm run create-flow:byok`；钥匙来自旁边服务仓环境文件里的 `CLOUD_LLM_*`） |

## 5b. 找灵感：对话空态入口 + 选题出点子

必须：空白创建落在对话页（`DEFAULT_CREATE_PAGE === 'process'`）；对话空态中间有「找灵感」按钮（与创意页安静 brief 同控件）；点找灵感后进入选题（主题页固定方向在上、随机方向在下，无方向模式开关）；推出点子后出现点子卡；点某张点子再「开始制作」时对话里的点子正文就是该卡标题+idea（`adoptSeed`），不走 `generateCreateIdea` 换成回放点子「记花销」。创意页写要求屏仍可「补充选题」而不必先进找灵感。

负例：空白创建对话空态没有找灵感入口；仍有方向开关；默认一进页就摊满选题墙；点了点子卡却重生出 fixture 的「记花销」；固定/随机两段缺失；要改选题只能先进找灵感。

代码：[`brainstormKeywords.ts`](../src/lib/createGuide/brainstormKeywords.ts)、[`shouldShowChatInspireEntry`](../src/lib/studio/createImScope.ts)、[`StudioView` spark / inspire]、[`startCreateIdea` adoptSeed](../src/views/studio/useStudioAgentRun.ts)、回放 `noTools.brainstorm`；e2e `assertCreateOpensOnChat`。

| 层 | 状态 |
| --- | --- |
| 单测 | 对话空态 inspire 入口 / 创意页 brief / adoptSeed（`createPickerLayout.test.ts` / `createImTurns.test.ts` / `createImIntent.test.ts`）；回放 brainstorm 相位（`createReplay.test.ts`）；`DEFAULT_CREATE_PAGE === 'process'` |
| 模拟 e2e | `create-brainstorm`（点找灵感 → 推出点子 → adoptSeed）；`create-idea`（找灵感 → 选题 → 帮我想一个）；`openCreateFromHome` 锁对话页 |
| BYOK | 未锁 |

## 6. 自由文本 = 预制按钮（点子出来之后）

必须：点子已在对话里之后，打字能做到按钮能做的——再出点子、点名某一张开工、改计划再执行。不是生成过程中实时插话。

负例：打「用第一张做」却执行最新；改计划的话开工仍用旧清单；只有点芯片才走得通。

| 层 | 状态 |
| --- | --- |
| 单测 | `matchCreateImIntent` 与按钮同一 intent；`resolveUseIdeaFromComposer` / `looksLikeAdoptIdeaText`（序数、标题） |
| 模拟 e2e | 按钮路径：`create-idea-again` / `create-idea-pick-prior`；自由文本整条预览仍靠单测（composer 打字与 intent 闸门已接上） |
| BYOK | 未锁 |

## 6b. 选了自备密钥 但调用失败

必须：创作台加号 → 模型 →「自备密钥」选出模型后发送；没有钥匙时本地拒绝，过程区出现「请先在设置中连接 AI，然后重试。」，带详细说明 / 复制 / 发给官方。不要打真模型。

负例：点了自备密钥 仍走官方代理；空钥匙却发出 `chat/completions`；失败卡没有「发给官方」。

代码：[`resolveAppStudioRunSettings`](../src/lib/studio/createOffline.ts)、[`useAppStudioRun`](../src/views/studio/useAppStudioRun.ts)、[`StudioErrorDetailFold`](../src/views/studio/StudioErrorDetailFold.tsx)。

| 层 | 状态 |
| --- | --- |
| 单测 | 空钥匙 BYOK 经对话绑定后 `resolveAppStudioRunSettings` 为 `need-key`（`createOffline.test.ts`） |
| 模拟 e2e | `create-own-ai-fail` |
| BYOK | 有钥匙的成功路径仍是 `create-action-pair-byok`（全面版） |

## 6c. 噪音计 / 环境音量走宿主麦电平

必须：计划或点子要「测环境噪音 / 分贝 / 电平条」时，第一版用 `sepzok.speech.record().level`（平台示例 `speech-mic-level`）轮询 RMS；安装版走宿主原生麦。听写填地点仍用 `speech-asr`。轻应用 iframe 的 Permissions Policy 不含 `microphone` / `camera`；运行时拦截 `getUserMedia` / `MediaRecorder`；写文件闸门拒绝调用形态（注释里的「勿 getUserMedia」仍可过）。

负例：轻应用 iframe 里 `getUserMedia(` / `new MediaRecorder` 当测量或听写（部分 WebView 会报没拿到麦克风，即使系统已授权）；`RunnerFrame` 仍 `allow` 麦克风或相机；`record()` 手柄没有 `level`；索引把 `speech-asr-webaudio` 当成可抄的自采路径。

代码：[`hostCaptureGate.ts`](../src/lib/runtime/hostCaptureGate.ts)、[`syntaxGate.ts`](../src/lib/agent/syntaxGate.ts)、[`StudioClassicScriptGate.kt`](../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioClassicScriptGate.kt)、[`speechBridge.ts`](../src/lib/runtime/speechBridge.ts)、[`hostRecord.ts`](../plugins/speech-capture/web/hostRecord.ts)、[`speech-mic-level.js`](../src/lib/agent/platform-examples/speech-mic-level.js)。

| 层 | 状态 |
| --- | --- |
| 单测 | `record().level` 经桥回 `rms`；写闸拒绝 `getUserMedia(` / `new MediaRecorder`、放行注释（`syntaxGate.test.ts`）；注入脚本拦截采集（`hostCaptureGate.test.ts`）；示例正文无调用（`platform-examples.test.ts`） |
| 模拟 e2e | 未锁（本机原生麦；闸门单测锁机制） |
| BYOK | 未锁 |

## 7. 过程页和清单页该出现时必须能看见

必须：制作中过程在主舞台或停靠可开；有清单时能打开并读条目；第一版可用后主舞台是作品，过程和清单仍能从停靠打开。

负例：制作中只有预览；有清单却没有任何入口。

代码：[`createSurfaces.ts`](../src/lib/studio/createSurfaces.ts)、`StudioCreateProcessDock`。

| 层 | 状态 |
| --- | --- |
| 单测 | `createSurfaces.test.ts` occupancy / dock 规则 |
| 模拟 e2e | `create-action-pair`：制作中过程占主舞台（采样 `create-stage-making`）；第一版后 `occupancy=preview`，过程与清单停靠均可开且能读条目；头栏目录图标已设（id + 颜色 + 底色） |
| BYOK | 未锁 |

## 8. 第一版必须带目录图标

必须：做成第一版时应用已设目录图标，含图标颜色和背景色（`#rrggbb`）。创作台头栏能看见图标。没有图标不能 finish。方块世界第一版同样拦：一项计划不算可用清单，但仍须上色目录图标。

负例：计划只有名称；`icon` 只有 id 没有颜色；头栏没有图标；点了自备密钥 仍交白图标；方块世界只写岛、不设图标也能 finish。

代码：[`isCreatePlanIconReady`](../src/lib/studio/createPlan.ts)、[`createPlanFinishItemsBlock`](../src/lib/studio/createPlan.ts)、[`createPlanIconFinishBlock`](../src/lib/studio/createPlan.ts)、[`StudioCreatePlan.finishItemsReason`](../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioCreatePlan.kt)。

| 层 | 状态 |
| --- | --- |
| 单测 | 未上色图标 `createPlanFinishItemsBlock` 为真；方块世界一项计划 `createPlanIconFinishBlock` 为真；上色后可 finish（`createPlan.test.ts` / `tools.test.ts` / Kotlin `StudioCreatePlanChecklistTest`） |
| 模拟 e2e | `create-action-pair` 与 `create-voxel` 第一版头栏图标 + `studioAppMeta` 的 id/color/background |
| BYOK | `create-action-pair-byok` 同样锁 |

## 相关命令

两档：

```bash
npm run create-flow:fast    # 日常：单测 + 仅中文 mock
npm run create-flow:full    # 全面：单测 + 中英 mock + BYOK（慢）
```

`create-flow:check` 与 `create-flow:full` 相同。`create-flow:smoke` 与 `create-flow:fast` 相同。

快速版为了提速拿掉的（英文 mock、真 AI BYOK）都只在全面版里跑。每条流日志带耗时。

只要单测 / 只要模拟 e2e（中英、不含 BYOK）/ 只要 BYOK：

```bash
npm run create-flow:unit
npm run create-flow:e2e
npm run create-flow:byok
```

`e2e/run.mjs` 在 Playwright `--mode fast` 下默认仍跑中英；显式 `--locale zh-CN` 才收成单语种（`create-flow:fast` 用这个）。

BYOK 钥匙在旁边服务仓环境文件的 `CLOUD_LLM_*`，写进应用仓 `.env` 会把钥匙留在错误的树里。脚本会映射成 `POCKET_E2E_BYOK_*`；也可临时 `POCKET_E2E_BYOK_KEY=…`。

脚本：`scripts/create-flow-check.mjs`。详见 [WEB_E2E.md](./WEB_E2E.md)。

## 本轮模拟批次

日常：`npm run create-flow:fast`。交前全面：`npm run create-flow:full` / `create-flow:check`（约 15 分钟 mock + BYOK；会先探活 `:5173`）。

- 单测：清单相关过（含 `ensureReady`：`pkg:`/`light:` 不碰网关配对与 list；`studioPersist` 防同戳 props 盖掉对话）
- `demo-action-invoke`：过（发送前等 `#cap-pill.is-ok`）
- `create-action-pair`：过（被调用方第一版后验创作台 chrome：预览可交互控件、头栏使用、头栏目录图标已设、过程/清单停靠均可开且能读条目；制作中过程占主舞台；成功提醒不自动关；点「查看」后 `hist.appId` 切到被调用应用且正文含投递行）。打开清单后「使用」不再因 mark-seen 保存而 disabled。首页「使用」脉冲在离开首页或再开创作台时取消，避免延迟 `openRun` 盖住下一场创作。不再另跑 `create-expense`（轻应用业务字段不进闸门）
- `create-idea` / `create-idea-again` / `create-idea-pick-prior`：过（离开空态挂对话；制作占台仅 `isCreateExecuting`；出点子前等 persist 链）

BYOK（全面版内）：`create-action-pair-byok` 中英；发送钮认 `送到|发送|Send`。
- `create-own-ai-fail`：过（加号「模型」点「自备密钥」并选模型后发送；空钥匙在本地失败，卡片为「请先在设置中连接 AI」且有详细说明 / 复制 / 发给官方；不打 `chat/completions` 或 `/v1/llm`）
- 单测：`speech.record().level` / `speech-mic-level`；写闸与运行时拦截 iframe `getUserMedia(` / `MediaRecorder`
