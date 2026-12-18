# 立体游戏：先示例再写

1. 写三维场景前先 `read_platform_example`（`webgl-scene-lite` / `webgl-scene-full` / `webgl-game-loop`）。本轮需要立体即可写，不必等用户勾选加号里的立体游戏。
2. 美术：索引或本清单已有的 id 直接 `ensure_asset_module` 写入 `lib/*.js`；不知道有哪些再 `list_asset_kits`。勿臆造 `./tex.png` / `.glb` / `.mp3` 路径，勿把大资源塞进约束包。核心三件套 `textures-core` · `sfx-core` · `character-kit` 安装版走本机素材包、预览须联网；其余须联网。ensure 之后禁止 `write_file` / `edit_file` / `delete_file` 该素材包文件。
3. 本清单已点名的 id 直接 `read_platform_example`（不必先 list）：
   - 轻量场景：`webgl-scene-lite`
   - 完整场景：`webgl-scene-full`
   - 可玩循环：`webgl-game-loop`
   - 贴图、音效和角色：webgl-starter-assets · webgl-sfx-kit · webgl-character-kit。先 list_asset_kits，再 ensure_asset_module。文字默认用 system-ui, sans-serif。

4. 经典脚本 UMD Three.js（优先工作区 `lib/three.min.js`）；禁止 npm/ESM/完整引擎；勿依赖 CDN。
5. 先骨架可预览（canvas + 空循环）：`setSize(w, h, true)` + `ResizeObserver`；禁止 `setSize(..., false)` 靠 CSS 拉满（易全黑）。细则见 `studio-runtime-pitfalls` 第 4 节。`check_preview` 通过后再填玩法。
6. 横屏游戏：`set_meta({ preferredOrientation: 'landscape' })`；先读 `preferred-orientation`。
7. 开局/结算全屏面板：先读 `overlay-modal-center`（短横屏舞台易裁切按钮）。
8. 本地分：`local-storage-prefix` + try/catch。
9. `check_preview` → `finish`。
