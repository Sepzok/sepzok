export const CONSTRAINT_COPY_EN: Record<string, { summary: string; body?: string }> = {
  'syntax-gate': {
    summary:
      'On write/edit, run acorn syntax checks on .js and classic HTML script; reject illegal writes',
  },
  'finish-requires-preview': {
    summary:
      'After writing files the loop needs preview; plan items must be done or skipped',
  },
  'sepzok-store': {
    summary: 'Use records for new apps, preserve custom schemas',
    body: 'Use model for the collection and ifRevision from the original read for edits. Keep drafts on conflict. run_db_migration previews changes without writing live data.',
  },
  'storage-bridge': {
    summary:
      'Sandbox always injects the localStorage bridge; never default allow-same-origin',
  },
  'no-allow-same-origin': {
    summary: 'Preview/run iframes do not default allow-same-origin',
  },
  'classic-scripts-only': {
    summary: 'Preview is classic inline scripts; import/export is unreliable',
    body: 'Output must be HTML+CSS+classic JS. The host inlines scripts into about:srcdoc; do not rely on ESM/import maps.',
  },
  'local-storage-prefix': {
    summary: 'Prefix localStorage keys + try/catch; depends on the host bridge',
    body: 'New apps use records (appRecords alias) from shared/records.js for private data including lists, state and files. The host supplies sepzok.store and db-schema.json. Preserve legacy localStorage. Never open IndexedDB directly. Preserve existing storage when editing. Prefix keys with the app id; wrap reads/writes in try/catch. The local-storage-prefix body is already on the system suffix; do not read it again.',
  },
  'data-schema-migrate': {
    summary: 'Inspect records, then write up/down before changing storage shape',
    body: 'Before renaming keys or changing shape, list_app_storage / read_app_storage. Write data-schema.json and migrations/<n>.js (both up and down), then run_data_migration. Missing down fails rollback and does not wipe. Flow data-schema-migrate.',
  },
  'skeleton-first': {
    summary: 'For large features, ship a previewable skeleton before filling in logic',
    body: 'Land index.html + styles.css + main.js (do not dump one HTML) plus empty states/entry first, pass check_preview, then add game objects and long flows. Do not `new` undefined global class names.',
  },
  'mobile-safe-layout': {
    summary: 'Safe-area and soft-keyboard layout',
  },
  'preferred-orientation': {
    summary: 'Landscape games use set_meta preferredOrientation',
  },
  'overlay-modal-center': {
    summary:
      'Fullscreen start/result overlays center on the short stage (no flex+overflow:auto)',
    body: 'For start/pause/result fullscreen panels, first read_platform_example id=overlay-modal-center. Do not flex-center and overflow:auto on the same node; on short landscape use inset:0 + overflow:hidden + symmetric safe-area. Do not change host #root.',
  },
  'mobile-dense-workbench': {
    summary: 'Dense creative pages use a fixed workbench',
    body: 'When the main workspace must stay visible (sequencer / editor / drawing / modeling), first read_platform_example id=mobile-dense-workbench. Many scenes or objects: also read mobile-dense-workbench-scale. Never use a vertical card stream. Safe-area / soft keyboard still use mobile-safe-layout.',
  },
  'studio-runtime-pitfalls': {
    summary:
      'Studio light-app high-regression pitfalls (layout/preview/landscape/system keyboard surface/dense workbench)',
    body: 'When writing overlays, landscape games, a system keyboard surface, a dense creative workbench, or fixing preview misalignment, read_agent_workflow id=studio-runtime-pitfalls.',
  },
  'ime-pad-fit': {
    summary: 'System keyboard surface fits the host slot (never 100vh)',
    body: 'Before claiming the keyboard surface, read_platform_example id=ime-pad-fit. Slot default 280px, max 640; html/body use height:100%, never 100vh/100dvh. setHeight matches the drawn strip.',
  },
  'ime-keyboard-claim': {
    summary:
      'A custom key keyboard must set acceptKeyboard; keyboard surface must not use 100vh',
  },
  'ime-keyboard-skeleton': {
    summary: 'For a key IME, read the workflow before writing',
    body: 'When the user wants an optional system keyboard (keys, not dictation), read_agent_workflow id=ime-keyboard-skeleton. First set_meta acceptKeyboard, then read ime-pad-fit / ime-pad-chrome / ime-pad-keys. Do not copy the large buttons from Sepzok dictation.',
  },
  'host-capability-fit': {
    summary:
      'Chat/dictation/speech: propose only when valuable, confirm with a list first',
    body: 'After the layout is confirmed, decide yourself whether adding them clearly saves work. Only then read_agent_workflow id=host-capability-fit, confirm with an ask_user list, then wire up. Do not propose for converters/scoring/plain lists.',
  },
  'home-widget-declare': {
    summary:
      'If widget.html exists, set_meta homeWidget; cards must not use 100vh',
  },
  'home-widget-skeleton': {
    summary: 'For a home card, write the file then declare it',
    body: 'When the user wants a home card/widget, read_agent_workflow id=home-widget-skeleton. First write_file widget.html, then set_meta homeWidget. No 100vh inside the cell.',
  },
  'heavy-webgl-read-example': {
    summary: '3D games must read a platform example first',
    body: 'After Studio opens 3D games, read_platform_example (webgl-scene-lite / webgl-scene-full / webgl-game-loop) before writing a 3D scene.',
  },
  'harness-on-demand': {
    summary:
      'Harness rules are search/read on demand; do not inject them at the system prefix',
    body: 'For cross-task preferences, use search_harness_rules / read_harness_rule. Do not assume rules are already injected. Platform hard constraints win on conflict.',
  },
  'draw-sprite-for-app': {
    summary: 'Custom icons/textures go through Draw, then install into the light app',
    body: 'For custom textures use sprite_build / sprite_edit (default level=shape; image-gen level=paint). Oil still lifes go through draw-painterly-subject. After install, read_platform_example id=draw-sprite-load / draw-sheet-load / draw-actor-parts.',
  },
  'draw-painterly-subject': {
    summary: 'Oil still lifes use Draw to lay in form; do not paste image-gen',
    body: 'When the user wants oil, impasto, or realistic still life, read_agent_workflow id=draw-painterly-subject. Do not pass level=paint to sprite_build; the prompt must name form (an apple is not a blob), local color, table, and light direction. Tweaks say join the stem / leaves to the stalk / round the body a bit — do not redraw the whole fruit.',
  },
  'actor2d-look-nod-tune': {
    summary:
      '2D actor look / nod uses four-corner warp; do not slide the whole layer',
    body: 'When looking-over or nodding feels off, read_agent_workflow id=actor2d-look-nod-tune, then read_platform_example id=actor2d-look-nod. Default 4×4, bottom edge near identity; nodding drives only nod.',
  },
}

export const GUIDE_TAILS_EN: { light: string; heavy: string } = {
  light:
    'Requirements: build a single-page light app; keep the UI simple; ship a previewable skeleton before filling in logic; New apps use records (appRecords alias) from shared/records.js for private data including lists, state and files. The host supplies sepzok.store and db-schema.json. Preserve legacy localStorage. Never open IndexedDB directly. Preserve existing storage when editing. Prefix keys and use try/catch; do not build your own backend, online multiplayer, heavy 3D, or a full game engine; complex apps and heavy games are still fragile at this stage — keep it simple and playable/usable. Host chat, dictation, and speech are not a custom backend; only propose them when they clearly save the user work, and confirm with a list first.',
  heavy:
    'Requirements: build a single-page local app; ship a previewable skeleton before filling in 3D/gameplay; you must use classic-script UMD Three.js (inline workspace lib/three.min.js; no CDN) for lite/teaching 3D scenes or a small playable loop; still no full game engine, npm, or ESM/import map; assets as data URLs / procedural geometry / embedded glTF JSON; no relative .glb paths; load failures must show an explicit error; store data in localStorage (host-bridged, prefix keys, wrap in try/catch); no custom backend, no online multiplayer. Must read_platform_example webgl-scene-lite, webgl-scene-full, or webgl-game-loop before writing code.',
}
