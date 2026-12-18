# 油画静物：用画素材铺形体

用户要油画、厚涂、写实静物（苹果、梨、瓶、色团）时读本篇。图标、地砖、线框仍走 `draw-sprite-for-app`。

1. 确认用户已授权「画素材」。设置里已接系统 AI（对话模型）。没接就请用户去接，不要改用 `level=paint` 贴生成图，也不要改用 `call_capability`。
2. `sprite_build({ prompt })`：**不要传 `level=paint`**。默认 `level=shape` + 系统 AI 会进画素材，一次铺完整幅形体。`kind` 默认 icon，边长建议 256–512（硬顶 2048）。
3. `prompt` 须让画素材一次 `paint_subject` 能定形体，写成一句完整口令：
   - `form`：苹果用 `apple`（不要 `blob`），梨 `pear`，瓶 `bottle`，色团 `blob`
   - 固有色 `local`（如红苹果 `#c23a2b`），约占画布七成
   - 能定则写 `material`（苹果 `fruit`）、`ground`（有桌面就写暖桌色，如 `#c9b48a`）、`lightAngle`（225=左上光，画布 Y 向下）
   - 示例：「form apple，material fruit，固有色 #c23a2b，桌面 #c9b48a，光从左上 lightAngle 225，约占画布七成」
   - 不要拆成一堆几何圆，不要当作风景出图，不要让它贴照片
4. 工具只回摘要，PNG 已暂存。不要把 base64 抄进对话。要微调：`sprite_edit({ prompt })` 写具名动作。高光偏大写「高光再小一点」；明暗不够写「暗部再重」。蒂或叶子断开写「把蒂接上」「叶子靠茎」；果身太歪写「果身圆一点」。不要写「提边」若剪影已经淡出（会画出脏轮廓）；不要用「湿染」当补纹理（会冲掉形体）。不要为了接蒂再整只重画。
5. `install_generated_sprite({ name })` 写入 `assets/{name}.png`（内容为 data URL）。
6. `read_platform_example` id=`draw-sprite-load`，再 `read_file` 拿到 data URL 画到 Canvas / WebGL。禁止相对 `./assets/*.png`。
7. `check_preview` 通过后再收反馈。
