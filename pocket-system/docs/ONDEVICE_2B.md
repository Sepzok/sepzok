# 本机 2B：要点提炼与用途对照

独立脚本，不走 Studio / Vite。官方 darwin zip 的 Ollama、`/api/generate` + raw ChatML、`think:false`、不传 OpenAI `tools[]`。XML 标签见 `scripts/lib/qwen35-xml.mjs`。

桌面本次 `n_ctx=1024`，对应随造里 2B 在约 8GB 以上的窗口；更小机器是 512。这不是安卓 JNI 采样。live 不进 CI，数字会过期。

首装默认仍是 0.8B。这里不改产品路由。

```bash
export OLLAMA_ORIGINS='*'
export OLLAMA_HOST='127.0.0.1:11434'
export OLLAMA_CONTEXT_LENGTH=1024
export OLLAMA_MODELS="${OLLAMA_MODELS:-$HOME/MochiDiffusion/ollama}"
/tmp/ollama-dl/Ollama.app/Contents/Resources/ollama serve
```

另开终端：

```bash
node scripts/qwen35-2b-summarize-smoke.mjs --dry
node --test scripts/lib/qwen35-2b-summarize-harness.test.mjs
node scripts/qwen35-2b-summarize-smoke.mjs --live --matrix
node scripts/qwen35-2b-summarize-smoke.mjs --live --xml
node scripts/qwen35-2b-summarize-smoke.mjs --live --opt

node scripts/qwen35-2b-uses-smoke.mjs --dry
node --test scripts/lib/qwen35-2b-uses-harness.test.mjs
node scripts/qwen35-2b-uses-smoke.mjs --live --matrix
node scripts/qwen35-2b-uses-smoke.mjs --live --xml
node scripts/qwen35-2b-uses-smoke.mjs --live --opt
```

模型：`qwen3.5:2b-q4_K_M`（和目录 Q4_K_M 同档）。

## 要点提炼

候选在 `scripts/lib/qwen35-2b-summarize-harness.mjs`。`--opt` 只跑新候选，不重跑全矩阵。

评分：覆盖金标前去掉空白，所以「8 月 27 日」算中「8月27日」。否定词用整词 `勿|别|不要`（不要用「不」单字，避免「不受影响」误伤）。带否定的「水务局电话」不算编造；把水务局当成问询对象才算。

### 本机实测（2026-08-26，n_ctx=1024）

短文（会 / 通知 / 群聊）`extract_only` 最稳，零编造。更好读用 `bullets_strict`。`json_points` 不守 3–5 条。`lead_then_bullets` 会长文说反（「21:00 延长至 20:00」）。长通知写满 3–5 条就停，尾部「7月16日 / 还书箱」常漏；512 与 1024 一样，要切段。

| 配置 | 短文 | 长文 |
| --- | --- | --- |
| `extract_only` | 过 | 漏尾 |
| `bullets_strict` | 过（通知改写仍忠实） | 漏尾 |
| `loose` | 能用 | 小标题作文，易截断 |
| `json_points` | 覆盖高，条数爆 | 19 条 |
| `lead_then_bullets` | 会多写 | 可能说反 |

产品口径：短文系统提示用 `extract_only` 或 `extract_one_fact`，`max_tokens` 220。超过约 400 字由**脚本切段再合**（`extract_chunked`），不要指望模型自己记得结尾。

## Qwen XML 对照（2026-08-26）

Qwen3.5 原生是 `<function=` / `<parameter=`，不要在提示里硬逼 JSON。2B 按同一套独立脚本重跑（`--xml`，`n_ctx=1024`，关 thinking）。见 `scripts/lib/qwen35-xml.mjs`。

| 配置 | 结果 |
| --- | --- |
| `xml_points`（示例里写「一条要点」） | 0/4。短会/通知把全文塞进 **一个** item；群聊/长文照抄「一条要点」 |
| `xml_points_bare`（空标签） | 常丢掉 `<function=>`。群聊其实抽出了 5 条原文（评分器后来认孤儿 `<parameter=item>`）；会/通知仍是整段一条 |
| `json_points`（上次） | 覆盖高，但 10 / 6 / 19 条，不守 3–5 |
| `extract_only` 短杠 | 仍是短文胜出 |
| `companion_xml` | 打开应用/设置/库都失败：照抄「应用id」「可选操作id」，或把「语音设置」当 id |
| `companion_xml_bare` | 标签写残（`</function` 无 `>`），k 乱填。`none` 也不是显式 `k=none` |
| `companion_judge` JSON | 仍是 0/4，全 `{"k":"none"}` |
| `entities_xml` | 照抄「人名 / 时间 / 地点」占位 |

结论：这条 XML 经验针对的是 **真在调工具的 4B 页环**，不是 2B 的结构化短输出。2B 一逼 XML 就抄示例或拆烂标签。包包判断 JSON / XML 都不行，继续用规则匹配。提炼继续用 `extract_only`。

```bash
node scripts/qwen35-2b-summarize-smoke.mjs --live --xml
node scripts/qwen35-2b-uses-smoke.mjs --live --xml
```

短会例子（`extract_only`）：

```
- 周五下午 3 点产品会阿陈说首页改版延到下周三插画还没齐
- 小周周一交两张草图预算仍是 8000 不能加包包提醒不要在会上承诺上线日期
- 下次站会改到下周二上午 10:00 线上会议号 6281
```

## 本项目场景（2026-08-26 live）

提示词抄已上线字符串，脚本不 import 产品 TS。

| 场景 | 提示 / 上限 | 结果 |
| --- | --- | --- |
| 包包聊一句 | `promptLead`，≤40 字，`max_tokens` 96 | 2/2。例：「好呀！今天想聊什么？我随时都在～」 |
| 键盘润色 | `润色用户刚写的字，只返回改好的正文。` | 过。保留 3 点 / 8000，无前言 |
| 包包动作判断 | `COMPANION_ACT_JUDGE_SYSTEM`，一行 JSON，`max_tokens` 48 | **0/4**。打开应用 / 语音 / 应用库都回 `{"k":"none"}`；闲聊回 `ask`。加到 96 token 仍是 `none` |
| pocket.slm 一问一答 | 无 40 字截断 | 过。「小满咖啡馆周六下午两点至五点营业中。」 |
| 语音转写清理 | 未上线相邻 | 过。口语「六二八一」收成 6281 |
| 单页 / 做应用 / Play / 立体建模 | — | 不做。2B 不是 Studio-eligible，窗口写不下一页 |

识图：catalog 的 `qwen35-2b` 带 mmproj，安卓 mtmd **本脚本未测**。桌面 `qwen3.5:2b-q4_K_M` 对 1×1 图 HTTP 200，正文空、`done_reason=length`，只在 thinking 里写「观察图像内容」。这只说明该 Ollama 标签没给出可用图说，**不要**写成「2B 不能识图」。

## 项目外（同一次 live）

| 任务 | 结果 | 例子 |
| --- | --- | --- |
| 待办 | 过 | 三条，含周四 / 王途 / 1200 |
| 短译英 | 过 | 保留 27、hot water |
| 语气改写 | 过 | 「预算控制在 8000 以内哦…」 |
| 实体 JSON | 过 | who=阿陈，when=周五下午3点 |
| 标题 ≤12 字 | 未过 | 「小满咖啡馆周六下午手冲体验免费」（15 字，意思对） |

适合短输入、硬格式。标题要更短就再收紧字数并写进提示。

## 优化（2026-08-26，`--opt`）

只跑新候选。

| 配置 | 结果 |
| --- | --- |
| `extract_one_fact`（一条一事） | 短文 3/3，覆盖 1.0，零编造。长文仍只写开头 2 条（覆盖 0.14） |
| `extract_chunked`（脚本按句切 ~220 字再合） | `--opt` 时 `max_tokens` 160 为 4/4，尾段抽出「7月16日 / 还书箱」，第一段被截断漏「7月19日」。调到 220 后金标全中。合文会超过单段 280 字，评分用 `briefLimit` 600 |
| `companion_line`（`app <应用id> …` / `set` / `tab` / `none`，示例不填真 id） | 2/4。语音设置、闲聊 `none` 对；打开随手记、去应用库仍回 `none` |
| `title_tight`（提示 ≤8 字，评分仍 ≤12） | 过。「小满咖啡馆周末手冲体验」（11 字；上次 ≤12 提示写出 15 字） |

短文更好读用 `extract_one_fact`。长文必须切段，单靠「一条一事」不够（规划里把切段再合看成简版 RAG，见 [`ONDEVICE_LORA_RAG.md`](ONDEVICE_LORA_RAG.md)）。包包判断一行空格比 JSON 多对了设置，仍不要交给 2B。

## 怎么用 2B

做得好：短聊、润色、短文要点（一条一事更稳）、长文要点（先切段再合）、待办、短译、改口吻、实体、把标题提示收到 8 字。

不要交给它：包包动作判断（平局走 bundled Needle 2，绝不从 0.8B 切到 2B）、一次吃完的长文、单页工具环、把短输出改成 `<function=` 逼格式。

## 不改的默认

- 首装 SLM 仍是 0.8B
- 单页仍是 4B `tool_first_6`
- 不把 2B 接到工具环
- 不把 2B 接到包包意图识别（平局用 `needle2`，与对话 SLM 并存）
