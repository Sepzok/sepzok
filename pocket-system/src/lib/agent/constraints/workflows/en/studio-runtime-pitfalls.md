# Studio light apps: high-regression runtime pitfalls (read on demand)

## Scope

**In scope (Studio Agent writing light apps / 3D games)**

- HTML/CSS/classic JS inside the sandbox iframe
- `set_meta` / `check_preview` / `read_platform_example` delivery chain
- Landscape games, full-screen start/result overlays, safe-area and keyboard layout, system keyboard surface, dense creative workbenches

**Out of scope (do not “fix” these inside a light app)**

- Sepzok host SPA: `src/index.css`, `#root`, CSS force-landscape/portrait, the installed app
- Cursor local-repo rules (commit / host-repo Agent rules / Agent Beat UI, etc.) — that is the host-repo Agent, not the light-app Agent
- Treating a whole preset / README as API docs (use platform examples + this workflow pack only)

Typical regression (2026-08): on a short landscape stage the start button “looks centered but is clipped”. Root cause is usually **app overlay CSS** (flex+overflow / asymmetric safe-area); occasionally host `#root { min-height: var(--vvh) }` fights forced landscape — only the host can fix that; the light app still writes overlays per section 1.

## 1. Full-screen overlay centering (required on short stages)

Symptom: start/result panel sits “a gap from the top” but sinks off-screen; buttons are clipped.

Inside the light app:

1. First `read_platform_example` → `overlay-modal-center` (then `mobile-safe-layout` if needed).
2. **Never** put `display:flex; align-items:center` and `overflow:auto` on the same node.
3. Overlay: `position:fixed; inset:0; overflow:hidden`; inner `flex:1; min-height:0` then center.
4. Panel `max-height:100%`, body scrolls, primary buttons stay in a non-scrolling `.panel-actions`.
5. Vertical padding uses `max(safe-t, safe-b)` (symmetric) — not large top / small bottom.

Landscape games also read `preferred-orientation`: lay out on the **logical landscape short side** (height is often only ~360–400px).

## 2. Landscape meta (inside the light app)

- Must `set_meta({ preferredOrientation: 'landscape' })`.
- Do not tell the user to turn on system rotation; do not `screen.orientation.lock` in the iframe.
- Studio preview staying portrait is host behavior; only fullscreen standalone forces landscape.
- Do not “fix” host `#root` / `--vvh` conflicts from the app.

## 3. Mobile safe area and keyboard

Fixed top/bottom bars or inputs: `read_platform_example` → `mobile-safe-layout`.  
`viewport-fit=cover`; top bar `safe-area-inset-top`; bottom bar stacks `--keyboard-inset`; fullscreen height prefers `--vvh`, never hard `100vh`.

## 3.1 Chinese squeezed into a vertical column (small anchors)

Symptom: Chinese on a bubble / toast / chip becomes one character per line, like vertical type.

Root cause: `overflow-wrap: anywhere` or `word-break: break-all` shrinks **min-content to about one character**. If the parent is a shrink-to-content absolute anchor, a `width:100%` float, or a narrow flex column, the box shrinks to one character wide, then wraps.

Inside the light app:

1. Body text: `overflow-wrap: break-word` + `word-break: normal` (host baseline already overrides `anywhere` / `break-all`).
2. Float / bubble width: `min(16rem, calc(100vw - 32px))` or `position:fixed` to the viewport — **never** `width:100%` hung on an icon-sized anchor.
3. Put absolutely positioned bubbles in a fullscreen overlay, then `left/top` to the brand character — do not let them be block children that eat the parent width.

## 3.2 System keyboard surface (required when claiming an IME)

Symptom: a custom IME is taller than the system keyboard slot; the bottom is clipped or you must scroll inside the keyboard.

Root cause: the keyboard WebView is a fixed-height strip (default 280px, max 640), not a full page. Studio often copies `mobile-safe-layout` / `100vh` / `100dvh` / `min-height: var(--vvh)` onto the keyboard surface.

Inside the light app:

1. For a key pad, first `read_agent_workflow` → `ime-keyboard-skeleton`, then `read_platform_example` → `ime-pad-fit` / `ime-pad-chrome` (then `speech-ime` / `ime-pad-keys` if needed).
2. `html,body,#pad { height:100%; overflow:hidden }`; **never** `100vh` / `100dvh`.
3. `setHeight` matches the drawn strip (typically 220–320). The host clamps at 640; taller still clips.
4. When `status().surface === 'keyboard'`, hide the settings page / full-page chrome; extra UI stays inside the strip.
5. Space / enter / delete / switch match letter-row height (`ime-pad-chrome`). Only dictation copies official Sepzok Dictation’s large buttons.

## 3.3 Dense creative workbench (not the same as safe-area)

Symptom: a sequencer / editor / drawing / modeling app stacks every feature as a vertical card stream; the workspace disappears or `overflow:hidden` clips it.

`mobile-safe-layout` covers safe-area and the soft keyboard only. Information architecture is a separate read:

1. First `read_platform_example` → `mobile-dense-workbench` (fixed command bar + persistent workspace + fixed mode dock; low-frequency tools in an overlay sheet).
2. Many scenes, objects, or still-growing actions → also read `mobile-dense-workbench-scale` (at most five fixed modes; scene + selection + mode resolves tools; rare commands go under More).
3. **Never** use a vertical card stream; **never** clip features by putting `overflow:hidden` on `body`.
4. Do not copy the workbench skeleton onto forms / articles / settings.

## 4. WebGL full black / empty canvas (required for 3D games)

Symptom: preview/play is a black screen or blank canvas; console sometimes has no error.

Inside the light app:

1. Three lives in workspace `lib/three.min.js`; HTML uses ordered `<script src>`; the host inlines core/small files in order. Large packs (`textures-hi` / `vfx` / `portrait` / `cc0-pbr*` etc.) are remounted by the host as CloudBase `<script src>` — not Poly Haven CDN.
2. `renderer.setSize(w, h, true)` — **never** pass `false` then stretch the canvas with CSS (buffer can be 0 → full black).
3. Size: `w/h = Math.max(window.inner*, root.client*, 2)`; attach both `window.resize` and `ResizeObserver(root)` (Studio panel resize often does not fire window resize).
4. Missing `THREE` / WebGL failure must show `#error` or copy — never a silent empty scene.
5. Skeleton may start with `read_platform_example` → `webgl-scene-lite` (includes correct resize).

## 5. Studio discipline distilled from host conventions (soft)

These come from host-repo conventions and high-regression history, **and only constrain light-app Agent behavior**:

| Topic | Requirement |
|---|---|
| Platform API | Ids already in the index: `read_platform_example` directly; do not invent `sepzok.*` |
| Home bridge | Ordinary light apps must not use `createSepzokHostClient` (home/skin only) |
| Script model | Classic inline scripts; no ESM `import`/`export` / import map; multi-file via globals; **never** a global `function $` helper — use `byId` defined once (see 5.1) |
| Preview gate | App changes: `check_preview` must pass before `finish`; Q&A need not check |
| Stack line numbers | `about:srcdoc:line` is **not** a workspace source line → `grep_file` by function name |
| Inline JS | Host inlines core/small `.js`; large packs use cloud `<script src>`. Bisection must edit/delete the matching file — deleting only the HTML `<script src>` is not enough |
| Storage | `local-storage-prefix` + try/catch; small state only. Use sepzok-store for record lists. Images, video, and other files use `files-save` (`sepzok.files.save`). A data URL file write is rejected |
| Capability keys | `pocket.capability` / `pocket.ai` — never hardcode business keys; missing → honest UI, never silent fake success |
| Icons | `list_icons` / `search_icons` / `set_icon`; never emoji as the app icon |
| Cross-app | Do not implement APIs that “read another app’s source” or “call parent Sepzok/Studio” |
| Harness | `search_harness_rules` / `read_harness_rule` on demand; do not assume they are already in system; platform hard rules win on conflict |
| 3D games Three | When this turn needs 3D, read `heavy-webgl-skeleton` and the matching `webgl-*` examples; black screen → section 4 |
| Debug leftovers | After layout/preview fixes, do not leave temporary `console` probes, placeholder debug buttons, or unused probe scripts |

### 5.1 `Identifier '$' has already been declared`

Symptom: preview/run console reports `Identifier '$' has already been declared` (or a similar redeclaration).

Cause: the host packs every classic `.js` (and HTML inline `<script>`) into one `about:srcdoc` — **globals are shared**. Each file writing `function $(id) { … }` redeclares it in the merged document.

Do this:

1. Name the DOM helper `byId` (or anything other than `$`), **defined once for the whole app**.
2. Do not write the same global function in both an `index.html` inline script and `main.js` (or another `.js`).
3. The write gate rejects `function $(`; a single file passing syntax is not enough — the merged scope is the truth.

## 6. Recommended read order when layout is involved

1. Overlay / start-result → `overlay-modal-center`
2. Forms / bottom bar → `mobile-safe-layout`
3. Dense creative pages → `mobile-dense-workbench` (many scenes/objects: also `mobile-dense-workbench-scale`)
4. Landscape games → `preferred-orientation` (+ safe-area and overlay)
5. System keyboard surface → `ime-keyboard-skeleton` → `ime-pad-fit` / `ime-pad-chrome` (+ `speech-ime` / `ime-pad-keys`)
6. WebGL / black screen → section 4 + `heavy-webgl-skeleton` → the specific `webgl-*-loop` / kits
