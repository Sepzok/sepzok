# 自定义图标 / 贴图：先画素材再装进轻应用

1. 确认用户已授权「画素材」（设置或 Studio 菜单「画素材」一次即可）。未授权时 `sprite_build` 会诚实失败，请用户去授权，不要改用 `call_capability`。
2. `sprite_build({ prompt, level, kind })`：默认 `level=shape`（几何+快捷口令）。`level=paint` 要设置里已指定图像生成模型，禁止落到 shape。`kind` 默认 icon，边长默认 128，硬顶 2048。图集用 `kind=sheet`，角色分层用 `kind=actor-parts`。
3. 工具只回摘要，PNG 已暂存。不要把 base64 抄进对话。要改外形：`sprite_edit({ prompt })`。
4. `install_generated_sprite({ name })` 写入 `assets/{name}.png`（内容为 data URL）。
5. `read_platform_example` id=`draw-sprite-load`（单张）、`draw-sheet-load`（图集）、`draw-actor-parts`（分层）。再用 `read_file` 拿到 data URL 画到 Canvas / WebGL。禁止相对 `./assets/*.png`。
6. 油画、厚涂、写实静物（苹果、梨、瓶）走 `draw-painterly-subject`，不要用本篇的 `level=paint`。
7. `check_preview` 通过后再收反馈。
