# 宿主智能：有价值才提议，先列表确认

自己判断，不要每个应用都加。加上之后，用的人是否**明显少做一步、少打字、少想怎么写**？没有把握就不要提议。

## 默认官方对话；离线短改才用本机

- 整理、改写、问答、讲解、续写：`sepzok.ai`（`ai-chat-stream` 长文，`ai-chat-oneshot` 短答，看图 `ai-chat-with-image`）
- 用户要离线或只改一句：`sepzok.reply`（`reply-chat-oneshot` / `reply-chat-stream`）
- 中英互译：`sepzok.translate`（`translate-oneshot`），不要用对话冒充
- 对着说：`speech-asr`；读出来：`speech-tts` / `speech-tts-cache`
- 噪音计 / 分贝估值 / 电平条：`speech-mic-level`（`record().level`）；波形条 / 时域窗 / 自算频谱：`speech-mic-probe`（`probe` / `subscribe`）；不要 iframe `getUserMedia`
- 用户明确要左右拼接、裁切或首尾连接视频：`sepzok.video.edit`（`video-edit`）。不要当默认智能，也不要用 Canvas / MediaRecorder / FFmpeg
- 缺桥诚实失败，请用户去设置登录或下载本机模型；禁止硬编码密钥

## 常有价值（仍须本应用说得通）

手帐 / 日记整理、教练式问答、改写润色、看图说明、讲故事续写、需要对着说或读出来的陪伴。

## 通常没价值（不要提议，也不要问）

换算、计分、纯清单、规则确定的棋类（人机走子用本地逻辑）。不要为了「显得聪明」硬接。

## 时机

1. 接线前：有价值才读对应 `read_platform_example`。不要先画「按住说话」等未确认入口。
2. **先问再接**：`ask_user` 带选项列一张表。`rows` 最多 3 行，每行 `label` + `detail`，只写对人有什么好处。选项：「按这些做」「先不要」「我来改」（跟用户可见语言）。表上禁止模型、接口、授权、网关等说法。
3. 「按这些做」才 `set_meta` 并接线；「先不要」做完基础功能；「我来改」等用户说完再改。
4. 没有一项说得通：不要 `ask_user`，不要空表。

## 禁止

- 每个应用默认加对话 / 听写 / 朗读
- 问「要不要加 AI」
- 把实现要求写进界面
- 没问就接线
