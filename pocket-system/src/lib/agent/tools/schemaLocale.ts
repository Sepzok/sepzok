import type { AgentLocale } from '../agentLocale.ts'
import { FINISH_NEXT_STEP_ASK_EN } from './finishNextSteps.ts'

const PATH_REL = 'Relative path'
const PATH_REL_EX = 'Relative path, such as index.html, styles.css, main.js'
const FILE_BODY =
  'File body; when append=true this is the appended fragment. Must be real file text, not a compressed history marker'
const OLD_TEXT =
  'Original text to replace (real file slice, not a compressed history marker)'
const NEW_TEXT = 'Replacement text'
const OVERWRITE_EXISTING = 'When true, overwrite an existing workspace file'
export const AGENT_TOOL_DESCRIPTIONS_EN: Record<string, string> = {
  list_files:
    'List all file paths and byte sizes in the current light-app workspace. For large files, locate with grep_file, or read_file with offset for a precise slice.',
  read_file:
    'Read a workspace file. Returns numbered lines. To find a symbol or copy, grep_file first. About 12000 characters per call; overlong results are truncated with an offset to continue. For large files, grep first then read with offset — do not page through the whole file. Always read before editing.',
  grep_file:
    'Search workspace files (literal by default). Returns path:line plus 2 lines of context above and below. When locating a symbol or copy you must prefer this tool, then read_file to confirm the slice — do not blindly read large files.',
  explore_readonly:
    'Read-only workspace explore. Returns a job id immediately; the summary is injected on the next turn. At most 2 at once. Do not use this to write files.',
  write_file:
    'Create or fully overwrite a single file. Always read_file before overwriting an existing file. Use edit_file for small changes. If the previous turn was truncated, continue with append=true — do not rewrite what already landed. Each body must be able to land in one complete write; split large features into modules. .js and classic HTML scripts are syntax-checked; illegal writes are rejected (an unfinished append may land first, then continue). Overwriting HTML must not drop ids that JS/tests still reference as string literals (byId/getElementById/#id); to remove a control, update JS/tests first, then HTML. A successful result includes the full numbered landed body (not truncated); do not immediately re-read what you just wrote. Official art packs written by ensure_asset_module (lib/starterAssets*.js, lib/cc0*.js, lib/vfxKit.js, lib/portraitKit.js, and similar) must not be write/edit/delete — use only ensure_asset_module. Older write_file results in history may be compressed to path plus a marker; that is not contents — do not copy it.',
  edit_file:
    'Exact string replace. The original must be unique unless replace_all=true. Always read_file before editing. If index.html / styles.css / main.js is still the blank starter, do not edit_file — use write_file to overwrite the full file. After replace, illegal .js / classic HTML script syntax is rejected. Editing HTML must not drop ids that JS/tests still reference as string literals; to remove a control, update JS/tests first. Official art-pack paths must not be edited — use only ensure_asset_module. Prior edit_file calls in history may be compressed to path plus a marker; that is not old_string — do not copy it.',
  delete_file:
    'Delete a file in the workspace. Cannot delete the last HTML entry. Official art-pack paths must not be deleted.',
  set_meta:
    'Update entry, capabilities, and landscape. Name, summary, and icon belong on the plan — use update_create_plan; do not pass name or description. Light apps may set acceptShare, acceptScan (Home scan opens this app by prefixes, {prefixes:["mynote:"]}; null clears), acceptKeyboard (true lists it under Settings → Keyboard; it occupies the slot only after a tap; null clears), quickActions (dropdown under the library action button, {id,label,description?}[], at most 6; description is optional for the model; null clears), homeWidget (Home dashboard widget {entry,size:s|m|l}; entry must already exist, prefer widget.html; null clears), requestedCapabilities, packageKey / packageVersion / ports (domain ports; other apps push via host emit or pull a snapshot), preferredOrientation (landscape games use landscape; the host forces it on the standalone layer; the workbench stays a portrait gate — do not tell the user to change system rotation), category (short category name in the user-visible language; null clears), themeColor (#hex) and colorScheme (light|dark) to sync the system status bar. Tools/forms/lists default to light; do not pick a dark ground unless asked. Skin mode also uses colorScheme/themeColor.',
  list_icons:
    'List built-in seed icon ids (line icons, not emoji). Put the chosen id plus color and background on update_create_plan.icon.',
  search_icons:
    'Search bundled Lucide icon ids by keyword. Then pass the id, color, and background to update_create_plan.icon.',
  set_icon:
    'Disabled. Put the launcher icon on the plan with update_create_plan.',
  list_platform_examples:
    'List currently available platform-capability code-sample ids (includes constraint-pack upgrades; webgl-* when this turn needs 3D). If system index or this list already has the id, read_platform_example directly — do not list first. Call this when you do not know what exists, or after a constraint-pack upgrade. Art modules use list_asset_kits / ensure_asset_module; do not invent paths.',
  read_platform_example:
    'Read a minimal copyable platform-capability snippet (may come from an online constraint pack). id is from the system index or list_platform_examples (.js optional). If the index already has the id, use this tool directly — do not list first. When host APIs are involved, read before writing; do not invent them.',
  list_asset_kits:
    'List sepzap-asset-kit art module ids and whether they need network. If the 3D-game index or this list already has the id, ensure_asset_module directly; list only when you do not know what exists. Writes lib/*.js and hangs it on the entry HTML (before main.js). Do not invent ./tex.png; do not stuff large assets into the constraint pack. The core trio textures-core / sfx-core / character-kit uses the on-device pack in the installed app; preview needs network; the rest need network.',
  ensure_asset_module:
    'Write the given asset-kit module as a short stub in the workspace (for example lib/starterAssets.js) and insert <script src> in the entry HTML before main.js. Preview loads the body from the hosted URL — do not read_file the whole pack. id comes from list_asset_kits. Errors if there is no HTML or it cannot insert. The core trio uses the on-device pack in the installed app; preview needs network; the rest need network. After write, do not write_file / edit_file / delete_file that file.',
  list_art_media:
    'List Ops/Admin-curated loose art assets (image/audio/model, not asset-kit UMD). Needs the cloud API. If you already have the id, ensure_art_media directly; otherwise list first. Writes assets/{id}.{ext} (data URL; srcdoc forbids relative ./assets/*.png). See example art-media-ensure.',
  ensure_art_media:
    'Download an Ops art asset and write assets/{id}.{ext} as a data URL (does not change HTML script order). id comes from list_art_media. In srcdoc, read_file then assign the data URL to img.src / TextureLoader / GLTFLoader — do not use a relative path.',
  sprite_build:
    'Make an icon/texture in Draw from natural language. Default level=shape (geometry + shortcut prompts; oil/impasto/still life also take this path — first read_agent_workflow id=draw-painterly-subject). level=paint needs an image-generation model in Settings — do not fall back to shape, and do not use it for still life. kind defaults to icon, edge defaults to 128, hard cap 2048. Atlas kind=sheet; layered character kind=actor-parts. After one grant, later calls are automatic. Returns a summary (png is staged); then install_generated_sprite({ name }) — do not send base64 back.',
  sprite_edit:
    'Edit an existing drawing from natural language. Defaults to the last staged document; do not send doc back.',
  install_generated_sprite:
    'Write the staged drawing png as assets/{name}.png (data URL). Defaults to the staged file; do not pass pngBase64. Light apps load that data URL with Canvas; first read_platform_example id=draw-sprite-load.',
  list_agent_workflows:
    'List multi-step workflow pack ids (app-preview gates, 3D games, key IME, layout pitfalls, and more). If system or this list already names the id, read_agent_workflow directly; list only when you do not know what exists.',
  read_agent_workflow:
    'Read a workflow pack body. id is from the system index or list_agent_workflows (for example app-mutate-preview-finish, heavy-webgl-skeleton, ime-keyboard-skeleton, host-capability-fit). If the id is already named, use this tool directly — do not list first.',
  list_official_templates:
    'List built-in example packs (Studio reference; no cloud shelf / GitHub samples). Filter by kind/tier/domain. When a builtin templateId is already named, read_official_template_file directly; otherwise list first. Short APIs still use read_platform_example.',
  read_official_template_file:
    'Read one file inside a built-in example pack (Studio whole-pack reference). templateId must be builtin, for example demo-remind. Cloud shelf / pocket-samples are not in this directory; short APIs use read_platform_example.',
  search_harness_rules:
    'Search on-device Harness learned rules (Studio + shared domains; not AI-chat-only). When you need cross-task preferences or prior agreements, search then read_harness_rule; do not assume rules are already injected into the system prompt. Platform hard constraints win on conflict.',
  read_harness_rule:
    'Read a Harness rule body by id (Studio + shared domains). Returns a clear error when it is out of domain, disabled, or missing.',
  list_direction_nodes:
    'List one layer of the direction-word catalog. L0 is sibling App | Game (game is not under app). Omit parentId for L0; drill by id. Use catalog labels as idea seeds — never six-kind feeling/occasion parts.',
  expand_direction_node:
    'Expand one lower layer under a direction node. Without labels, list existing children; with labels, register session-only L5+ seeds (not written to the fixed catalog). Do not invent six-kind feeling parts.',
  search_app_history:
    'Search this app’s chat history (live transcript + archived sessions). Use when the conversation summary is not enough. Current app only; do not read other apps.',
  read_app_history:
    'Read a slice of this app’s chat. sessionId omitted or live = current chat; ids come from search_app_history. Do not dump the whole archive.',
  list_installed_apps:
    'List metadata of on-device installed light apps (id/name/description/icon and other AppSummary). No source or local data. Before referring to another app, list first, then summarize_installed_app (needs the user grant summarize_code).',
  summarize_installed_app:
    'After user grant, the host summarizes/redacts another app’s code and returns a structured summary (never returns original files or storage). Needs: on-device AppAccessGrant(summarize_code) + the Agent’s sepzok-llm chat_completions. For the app currently being edited, read_file directly. The summary is marked untrusted third-party content.',
  list_app_storage:
    'List this light app’s on-device record keys and byte sizes (no values). Inspect keys before changing the storage shape. After writing migrations, call run_data_migration.',
  read_app_storage:
    'Read one on-device record key for this light app. About 8000 characters per call; longer values are truncated. Call list_app_storage first.',
  run_data_migration:
    'Upgrade or roll back this light app’s on-device records using workspace data-schema.json and migrations/<n>.js. Omit to to reach the workspace expected format. Both up and down are required. Missing down refuses rollback and does not wipe records. Inspect with list_app_storage / read_app_storage before writing scripts.',
  run_db_migration:
    'Preview an upgrade without modifying this light app’s object store using workspace db-schema.json and db-migrations/<n>.js (APP_DB_MIGRATIONS). Omit to to reach the workspace expected format. The target must match the manifest. Do not use run_data_migration for the object store.',
  list_app_versions:
    'List previous on-device editions of this light app (no file bodies). Restore with restore_app_version.',
  restore_app_version:
    'Switch this light app back to an edition from list_app_versions (pages and records). Uses a record snapshot when present; otherwise runs migration down/up. Missing down fails without wiping.',
  commit_app_version:
    'Record the current workspace and records as an edition so it can be restored later. label is an optional short name.',
  fetch_web_page:
    'Read the body of a public http(s) page or JSON/YAML API (via Sepzok Cloud; must be signed in). When the user gave a link or a public API, use this first, then write the light app. Do not wrap the original page as a shell. Cannot read intranet/localhost. Do not put secrets in the URL. Do not send method/headers/body.',
  update_task_brief:
    'Merge into the user-visible plan (same as update_create_plan). Do not keep a second task plan. Pass an empty string to clear.',
  update_create_plan:
    'Update the user-visible plan. Write groups as UI regions (meta uses name / icon / description) with feature items and needs. Tick each item done as you finish it, or skipped with skipReason. Example {"items":[{"id":"i1","status":"done"}]}; skipped needs {"status":"dropped","skipReason":"…"}. After writing files, tick as you go; finish is blocked while items are still todo/doing. Every app needs a catalog icon with color and background. Do not set name/icon again if already complete. When changing an existing app, do not change the launcher icon unless the user asked. Do not use set_meta or set_icon. When the host asks for a full checklist first, send plan with the complete list for this round (keep, change, drop). Status ticks alone do not unlock app-file writes.',
  update_app_spec:
    'Fill purpose / usage / data (optional features). Only the points needed to remake the app — no source, paths, or tool names. The checklist for each edition lives in plans/<n>.md.',
  check_preview:
    'Smoke-run the current workspace in the sandbox. Collects JS runtime errors, relative references in HTML that have not landed (missing files, relative page links), and ids that JS/tests still reference but the page no longer has. After changing the app you must pass once before finish; check again after a fix. Do not call after every edit/write. Do not spin on the same error. External/online still depends on grants and a real environment. When the current model cannot read images, the host omits screenshots — trust the text; do not call again just to look.',
  interact_preview:
    'Ad-hoc diagnosis of the light-app page in a hidden sandbox (not the user-visible preview). Snapshot first for controls/refs; then click / fill by that ref (or a unique CSS selector); wait / screenshot optional. Use only when check_preview or run_tests leave the live page unclear; a few steps then stop. Does not land tests, does not block finish, and does not replace run_tests. If this model cannot see, do not keep screenshot-ing. Do not spin empty probes.',
  run_tests:
    'Run landed light-app tests (finish gate): tests/ui.js must walk the main path with click / fill / expectText (not only expectVisible), plus tests/unit.js. A failing run may be fixed and re-run as many times as needed; the same failure repeating 6 times in a row stops the turn. Screenshots go to the model as multimodal vision (no baseline); when the model cannot see, the host omits images — trust the text and do not call again just to look. capability defaults to stub (tests/capability.fixtures.json); live needs a paired gateway. First version may omit tests; after the app is already usable, changing the main path requires this tool to pass before finish. Do not treat interact_preview as a substitute. See read_platform_example id=light-app-tests.',
  suggest_idea:
    'Invent one idea you can start immediately and pin an idea card in the chat. Call when the user asks for an idea / another idea, or adds a topic or tone. Do not only say the idea out loud. After the card, do not restate the title and goal in chat.',
  update_idea:
    'Update the current idea card in place (title + goal). Call while the user is still revising the idea and has not said to build. Do not post another card. Do not write files.',
  adopt_idea:
    'Call when the user clearly said they want to build the current idea. On an empty app still wait for a making request — this does not unlock writes. Skip if they already sent one.',
  ask_user:
    'Ask the user a question. The question is shown on the create page. With options, pause for a choice (change the main path, whether to wire something). Without options the question still shows and this turn pauses for a free-text answer. purpose is optional. purpose=plan does not pause but still shows; assumption is optional (use the question itself). When asking to start or change the app, pass then (same length as options; a tap or typing the exact option label emits). When proposing chat/dictation/speech, pass options + rows (at most 3 rows, only what it does for a person). question/options/rows must be everyday language.',
  finish:
    `Wrap up this turn and stop the loop. summary is for a non-technical user: what you did / how to use it — do not pile tool names and paths. After writing files: tick items done or skipped with skipReason; finish is blocked while items are still todo/doing. Empty starter / empty voxel world still cannot finish. The host ticks Preview after a real check_preview pass. Discussion with no file writes may finish directly. summary is results only — do not tell the user which button to tap. When the user must choose, use ask_user (with options). When this turn changed the app, fill next_steps by default (2–3 sentences, each at most ${FINISH_NEXT_STEP_ASK_EN} characters, that the user can tap to send to you verbatim; may be omitted for pure Q&A).`,
}

export const PAGE_TOOL_DESCRIPTIONS_EN: Record<string, string> = {
  list_files: 'List workspace files.',
  read_file: 'Read a file. Large files use offset/limit.',
  write_file: 'Write or overwrite. Read first before overwriting. Overlong: append=true. Success returns the landed body.',
  edit_file: 'Small replace. Read first before editing.',
  set_meta: 'name/description/themeColor/colorScheme. Default light.',
  check_preview: 'Preview check. Required after changes.',
  ask_user: 'Ask a question and show it. After preview use feedback; preferences use plan without pausing but still show. Start/change asks pass then; a tap or typing the exact option label emits.',
  finish: 'End. summary is a short spoken sentence.',
}

export const GATEWAY_TOOL_DESCRIPTIONS_EN: Record<string, string> = {
  list_capabilities:
    'List external capabilities already granted to this Agent (on-device gateway / phone MCP) plus installed light-app quick actions and receive ports. Light-app items have type light-app and connectionId pkg: or light:. Returns a note when there are none.',
  call_capability:
    'Call a granted external capability or an installed light-app surface. arguments is a JSON object string, for example {"query":{"q":"1"}} or {"text":"buy milk"}. When type is light-app it opens the app and hands over content; it does not wait for the app to finish. Writes may need user confirm.',
  read_provider_docs:
    'Read provider docs already declared on a granted HTTP connection (llms.txt or docs[]). If none, return a note and use the list_capabilities schema; do not treat the connection as failed. Do not fetch yourself.',
  register_http_routes:
    'Register same-origin relative paths onto a granted HTTP connection’s routes[]. For unknown connections: list_capabilities first; if there is no usable business route, call_capability(sepzok-web, web_search) then register. Reject off-origin URLs, a url parameter, and invoke before register. Writes need user confirm.',
  request_http_gateway:
    'When the user needs a custom HTTP JSON connection: open the host setup dialog (user confirms save and Agent grant). Optional suggestedId / suggestedLabel / suggestedBaseUrl / hint. Never pass tokens or headers. Do not tell the user to go to Settings.',
}

export const AGENT_TOOL_PARAM_DESCRIPTIONS_EN: Record<string, Record<string, string>> = {
  read_file: {
    path: PATH_REL_EX,
    offset: 'Start line (1-based, inclusive). Omit to start at line 1',
    limit:
      'Max lines to return. Omit to read as much as possible (still capped by the character limit)',
  },
  grep_file: {
    query: 'Search term or regex',
    path: 'Optional; limit to one file; omit to search all files',
    regex: 'When true, interpret query as regex; default false (literal)',
  },
  write_file: {
    path: PATH_REL,
    contents: FILE_BODY,
    append:
      'When true, append to the end of an existing file (create if missing). For truncated follow-up writes; do not mix with a full overwrite.',
  },
  edit_file: {
    path: PATH_REL,
    old_string: OLD_TEXT,
    new_string: NEW_TEXT,
    replace_all: 'When true, replace every match; default false (must be unique)',
  },
  delete_file: {
    path: PATH_REL,
  },
  set_meta: {
    colorScheme:
      'Host color-scheme / status-bar icon contrast: light|dark. Light apps and skins may set it; null clears (follow the skin).',
    themeColor:
      'System status bar / meta theme-color (#hex). Light apps and skins may set it; null clears (follow the skin).',
    category:
      'Short library category (for example Tools or Games); follow the user-visible language. Set when the user asks or the genre is obvious. null clears.',
    preferredOrientation:
      'Runtime host-forced orientation: landscape (landscape games; forced on the standalone layer; the workbench stays a portrait gate) | portrait | any (follow the device). null clears. Do not tell the user to change system auto-rotate.',
    homeWidget:
      'Home dashboard widget. For example { entry: "widget.html", size: "s" }; entry must already exist in app files; size is s (half width) | m (full-width short card) | l (full-width tall card). null clears. Cell height is clamped by the host; do not use 100vh.',
    quickActions:
      'Library quick actions. For example [{ id: "new-note", label: "Write a note", description: "Write one note" }]; id is a lowercase slug, label is short plain text; description is optional for the model; at most 6. null or [] clears. After a tap or open, sepzok.quickAction.consume() once returns { id, arguments? }.',
    acceptScan:
      'Declare Home-scan prefixes, for example { prefixes: ["mynote:"] }; after this app opens, sepzok.scan.consume() once returns { rawValue, kind }. null clears. Display codes / Kouxin invites and other host-known codes take priority.',
    acceptKeyboard:
      'Declare as a keyboard app. true lists it under Settings → Keyboard; the user must tap to write the IME slot. null clears eligibility (an occupied slot must be removed in Settings).',
    acceptShare:
      'Declare receivable system-share types, for example { mimeTypes: ["text/plain","text/*","image/*"] }; null clears. */* is forbidden',
    requestedCapabilities:
      'Declare every host and gateway capability the light app uses. The host grants and injects only what is declared; it never infers from code, and finish is blocked when code calls a sepzok.* host API that is not declared. For example [{ connectionId, capabilities: ["list_notes"] }] or [{ provider: "mcp", capabilities: ["list_notes"] }]. Needed at open: omit optional, the app asks for grant when opened. Used only after the user turns on a switch or feature: optional: true, asked at the first real call, no grant sheet on open. Always pass the full list; it replaces the previous one. null clears.',
    packageKey:
      'Stable domain-pack id, for example notes.inbox. Together with ports, other apps can emit into the host inbox or pull a snapshot. null clears.',
    packageVersion: 'Package semver, for example 1.0.0. Defaults to 1.0.0 when setting packageKey. null clears.',
    ports:
      'Input/output ports, for example [{ id: "fromMaterial", direction: "input", payloadType: "data", mimeType: "application/vnd.pocket.material+json", handler: "ports/fromMaterial.js" }]. handler is a short classic script the host runs when the peer is not open. hostNotice offer-open|none (default offer-open). Requires packageKey. null or [] clears.',
  },
  search_icons: {
    query: 'Search term, for example alarm, shopping, hospital',
  },
  set_icon: {
    id: 'Icon id, for example calendar, checklist, alarm-clock (list_icons or search_icons first)',
    icon: 'Same as id (list_icons / search_icons id, not the display name)',
    iconId: 'Same as id',
    color: 'Foreground #hex or currentColor',
    background: 'Rounded background #hex',
    clear: 'When true, clear the icon',
  },
  read_platform_example: {
    id: 'Example id (.js optional), for example canvas-2d-game, remind-schedule, webgl-bgm-kit, webgl-scene-lite',
  },
  ensure_asset_module: {
    id: 'Module id, for example textures-core, sfx-core, character-kit, cc0-pbr. Full list: list_asset_kits',
    overwrite: OVERWRITE_EXISTING,
  },
  ensure_art_media: {
    id: 'Asset id (set when Ops uploaded it)',
    overwrite: OVERWRITE_EXISTING,
  },
  sprite_build: {
    prompt: 'High-level prompt, for example “round red icon”',
    level: 'shape geometry (default); paint image-gen',
    size: 'Edge length, default 128, max 2048',
  },
  sprite_edit: {
    doc: 'Previous-turn DrawDoc JSON',
  },
  install_generated_sprite: {
    pngBase64: 'Optional; omit to use the last staged file',
    name: 'File name, default generated-sprite',
  },
  read_agent_workflow: {
    id: 'workflow id',
  },
  list_official_templates: {
    kind: 'app|home|skin|scene|domain (optional)',
    tier: 'simple|standard|complex (optional)',
    domain: 'For example platform, tools, games (optional)',
    query: 'Name/description keywords (optional)',
  },
  read_official_template_file: {
    templateId: 'Official template id',
    path: 'Path inside the pack, for example index.html, main.js, styles.css',
  },
  search_harness_rules: {
    query: 'Keyword or phrase matching title/body',
    limit: 'Max results, default 5',
  },
  read_harness_rule: {
    id: 'Rule id (from search_harness_rules)',
  },
  list_direction_nodes: {
    parentId: 'Parent node id; omit for L0 (app | game)',
    tree: 'Optional: app or game only',
    limit: 'Max rows, default 80',
  },
  expand_direction_node: {
    parentId: 'Node id from list_direction_nodes',
    labels: 'Optional session-only lower-layer labels',
    limit: 'Max rows, default 24',
  },
  search_app_history: {
    query: 'Keyword. Omit to list this app’s sessions plus recent live user lines',
    limit: 'Max hits, default 8',
  },
  read_app_history: {
    sessionId: 'Session id from search_app_history; omit for the live chat',
    offset: 'Start index, default 0',
    limit: 'Messages in this slice, default 12',
  },
  summarize_installed_app: {
    targetAppId: 'Target app id (from list_installed_apps)',
  },
  read_app_storage: {
    key: 'Storage key',
  },
  run_data_migration: {
    to: 'Target format integer. Omit to use workspace data-schema.json',
  },
  run_db_migration: {
    to: 'Target object-store format integer. Omit to use workspace db-schema.json',
  },
  restore_app_version: {
    versionId: 'Version id from list_app_versions',
  },
  commit_app_version: {
    label: 'Optional short name',
  },
  fetch_web_page: {
    url: 'http or https URL',
  },
  update_task_brief: {
    brief: 'Concise plan body (overwrite write)',
  },
  update_create_plan: {
    plan: 'Short sentences the user can understand; one distinct action each, not the app description restated. Example: ["Log an entry","Flip months","This month’s balance"]',
    groups:
      'UI regions. On an empty app write groups (region + features + needs); after a making request write files in the same turn.',
    items:
      'Tick by id or the same label: [{"id":"i1","status":"done"}] or [{"label":"Log an entry","status":"dropped","skipReason":"Not this version"}]. Skipped rows need skipReason.',
    name: 'Short launcher name, for example Expenses. Do not set again if already set.',
    description: 'Optional launcher summary',
    icon:
      'Catalog icon with id, color (#rrggbb), and background (#rrggbb). Call list_icons for paintPresets; vary hue per app. Do not skip.',
    previewStatus: 'dropped if this turn skips preview. Do not mark done.',
    provideActions:
      'true when this app should be callable by others. Also write checkable plan items and set_meta quickActions. The host checks Callable.',
    invokeActions:
      'Installed light-app routes to invoke (connectionId pkg:/light: + name). Write checkable plan items and call sepzok.capability.invoke in app JS. set_meta requestedCapabilities alone is not done.',
  },
  update_app_spec: {
    purpose: 'What the app is for',
    usage: 'How to use it',
    data: 'What it stores',
    features: 'Remake-able feature points',
    outOfScope: 'Out of this version',
  },
  check_preview: {
    waitMs:
      'Milliseconds to wait for async errors (default 500, max 2000). Sync errors return early.',
  },
  interact_preview: {
    action: 'snapshot reads the page; click / fill / wait / screenshot',
    ref: 'ref from the latest snapshot (for example e1)',
    selector: 'CSS selector (must be unique); prefer ref',
    value: 'Value written by fill',
    text: 'wait until this text is contained',
    timeoutMs: 'wait timeout in ms (default 1500, max 4000)',
  },
  run_tests: {
    suite: 'Default all',
    waitMs: 'Milliseconds to wait for tests to finish (default 5000, max 8000)',
    capabilityMode: 'Default stub; live does not fall back to stub',
  },
  suggest_idea: {
    note: 'User-added topic or tone, for example a bit lighter, log spending',
  },
  update_idea: {
    title: 'Updated short title',
    goal: 'Updated one-sentence goal',
  },
  ask_user: {
    question:
      'One-sentence question for a non-technical user, for example “Should the list show the customer name or the company short name?”',
    rows: 'Optional confirm table, at most 3 rows. Everyday results only; no model/API/grant wording. Do not pass an empty table if nothing is worth adding.',
    label: 'Short name, for example “Auto tidy” or “Hold to talk”',
    detail: 'What it does for a person, for example “Turns the draft into one note”',
    options: 'With options, pause for a choice; without options the question still shows and pauses',
    then: 'Optional. Same length as options. Host action id emitted when that option is tapped or the user types the exact option label (for example studio.app.make). Other free text does not emit.',
    purpose: 'Optional. choice / omitted purpose pauses and shows. plan does not pause but still shows.',
    assumption:
      'When purpose=plan, what to assume if unanswered; omit to use the question itself.',
  },
  finish: {
    summary:
      'Short summary for the user (what changed, or the Q&A conclusion; follow the user-visible language; non-technical spoken wording)',
    next_steps:
      `Optional. Up to 3 follow-ups, each at most ${FINISH_NEXT_STEP_ASK_EN} characters: one sentence the user might say next. Do not repeat summary; no tool names or paths. Omit when there is no natural follow-up.`,
  },
  call_capability: {
    connectionId: 'Connection id',
    name: 'Capability/route name',
    arguments: 'JSON object string, default "{}"',
  },
  read_provider_docs: {
    connectionId: 'Connection id',
  },
  register_http_routes: {
    connectionId: 'Connection id',
    routes: 'HTTP routes to register; path must be relative or same-origin as baseUrl',
  },
  request_http_gateway: {
    hint: 'One short reason for the user',
    suggestedId: 'Suggested connection id',
    suggestedLabel: 'Suggested display name',
    suggestedBaseUrl: 'Suggested http(s) base URL; may be empty',
  },
}

export function localizeToolDescription(
  name: string,
  zh: string,
  locale: AgentLocale,
  pageLike?: boolean,
): string {
  if (locale !== 'en') return zh
  if (pageLike) {
    const page = PAGE_TOOL_DESCRIPTIONS_EN[name]
    if (page) return page
  }
  const en = AGENT_TOOL_DESCRIPTIONS_EN[name] ?? GATEWAY_TOOL_DESCRIPTIONS_EN[name]
  if (!en) throw new Error(`missing English tool description: ${name}`)
  return en
}

export function localizeToolList<
  T extends { function: { name: string; description: string } },
>(tools: readonly T[], pageLike?: boolean, locale: AgentLocale = 'zh-CN'): T[] {
  return tools.map((t) => {
    const description = localizeToolDescription(
      t.function.name,
      t.function.description,
      locale,
      pageLike,
    )
    if (description === t.function.description) return t
    return {
      ...t,
      function: {
        ...t.function,
        description,
      },
    }
  })
}
