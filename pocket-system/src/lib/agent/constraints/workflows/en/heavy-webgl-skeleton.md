# 3D games: read examples before writing

1. Before writing a 3D scene, `read_platform_example` (`webgl-scene-lite` / `webgl-scene-full` / `webgl-game-loop`). This turn may write 3D when the request needs it; do not wait for the Plus-menu 3D games switch.
2. Art: ids already in the index or this list → `ensure_asset_module` into `lib/*.js`; if you do not know what exists, `list_asset_kits`. Do not invent `./tex.png` / `.glb` / `.mp3` paths, and do not stuff large assets into the constraint pack. Core trio `textures-core` · `sfx-core` · `character-kit` uses the on-device pack in the installed app; preview needs the network. Everything else needs the network. After ensure, do not `write_file` / `edit_file` / `delete_file` those kit files.
3. Ids named in this list: `read_platform_example` directly (no list first):
   - Lite scene: `webgl-scene-lite`
   - Full scene: `webgl-scene-full`
   - Playable loop: `webgl-game-loop`
   - Use webgl-starter-assets, webgl-sfx-kit and webgl-character-kit. Call list_asset_kits before ensure_asset_module. Use system-ui, sans-serif for text.

4. Classic-script UMD Three.js (prefer workspace `lib/three.min.js`); no npm/ESM/full engines; no CDN.
5. Skeleton must preview first (canvas + empty loop): `setSize(w, h, true)` + `ResizeObserver`; never `setSize(..., false)` and stretch with CSS (easy full black). Details in `studio-runtime-pitfalls` section 4. Fill gameplay only after `check_preview` passes.
6. Landscape games: `set_meta({ preferredOrientation: 'landscape' })`; read `preferred-orientation` first.
7. Full-screen start/result panels: read `overlay-modal-center` first (short landscape stages clip buttons).
8. Local scores: `local-storage-prefix` + try/catch.
9. `check_preview` → `finish`.
