/**
 * English titles/descriptions for platform examples.
 * Ids must match catalog EXAMPLES. Do not edit catalog.ts from this pack.
 */
export const PLATFORM_EXAMPLE_LOCALE_EN: Record<string, { title: string; description: string }> = {
  'remind-schedule': {
    title: 'sepzok.remind scheduled reminder',
    description: 'Permission → schedule/cancel; installed-app system alarm; mode brief|persist; no sandbox Notification',
  },
  'alert-call': {
    title: 'sepzok.alert fullscreen call-style alert',
    description: 'present/schedule fullscreen interrupt; keep separate from remind tray notifications',
  },
  'keep-alive-session': {
    title: 'sepzok.keepAlive in-progress keep-alive',
    description: 'Try not to freeze the process when switching apps; wake-later still uses remind/alert',
  },
  'home-info': {
    title: 'sepzok.home.info home info-bar tip',
    description:
      'say/clear short tips on the top info bar',
  },
  'share-receive': {
    title: 'sepzok.share receive system share',
    description: 'Requires set_meta(acceptShare); RunView consume once',
  },
  'share-send': {
    title: 'sepzok.share send to other apps',
    description: 'Unified send exit; text/link/one file; needs a user gesture',
  },
  'capability-invoke': {
    title: 'sepzok.capability gateway / on-phone MCP',
    description: 'listCapabilities→invoke (including MCP arguments); needs paired gateway + grant; no hardcoded keys',
  },
  'web-search': {
    title: 'Web search / news sepzok-web',
    description: 'sepzok.web / capability; needs online sign-in + paired grant; no bridge when unpaired',
  },
  'speech-tts': {
    title: 'Speech synthesis sepzok.speech.speak',
    description: 'TTS; cloud or on-device; prepare pins known phrases; no hardcoded keys / do not bake audio',
  },
  'speech-tts-cache': {
    title: 'Host-cached speech for buttons and customer lines',
    description: 'prepare + speak; host caches by text+voice; do not write assets/',
  },
  'speech-asr': {
    title: 'Host capture + live captions sepzok.speech.listen',
    description: 'Hold to talk → listen / record.snapshot → recognize; cloud or on-device',
  },
  'speech-mic-level': {
    title: 'Ambient level / rough dB via sepzok.speech.record().level',
    description: 'Host capture + poll level (RMS); noise meters must not iframe getUserMedia',
  },
  'speech-mic-probe': {
    title: 'Multi-grade mic data probe / subscribe',
    description: 'rms/bars/samples; push stream; DIY spectrum; do not iframe getUserMedia',
  },
  'speech-asr-webaudio': {
    title: 'WebView self-capture (retired)',
    description: 'Do not copy; use speech-asr, speech-mic-level, or speech-mic-probe',
  },
  'speech-ime': {
    title: 'sepzok.ime system keyboard',
    description: 'set_meta acceptKeyboard; claim + commit/setComposing/surrounding/sendKey; dictation optional; installed app only as phone keyboard',
  },
  'ime-pad-keys': {
    title: 'Custom keyboard multi-finger keys',
    description: 'Keyboard surface: one click per finger-down; button / data-ime-key; hold-to-talk data-ime-hold',
  },
  'ime-pad-fit': {
    title: 'Custom keyboard fits the system IME slot',
    description: 'Slot default 280, max 640; height:100%, never 100vh; setHeight matches the drawn strip; action keys in ime-pad-chrome',
  },
  'ime-pad-chrome': {
    title: 'Custom keyboard bottom action keys',
    description: 'Space/enter/delete/switch match letter-row height; use .key, not page buttons',
  },
  'ime-pinyin': {
    title: 'sepzok.ime.pinyin host pinyin',
    description: 'Host plugin ime-pinyin (ime.pinyin); same word-join and adjacent-key tolerance as built-in; do not ship a lexicon',
  },
  'ime-reply-polish': {
    title: 'Optional on-device IME polish',
    description: 'Only if sepzok.reply: surrounding + chat + commit; otherwise skip; keyboard surface does not use chatStream',
  },
  'ai-chat-oneshot': {
    title: 'sepzok.ai.chat short answer',
    description: 'One-shot chat; error states; no hardcoded keys; needs requestedCapabilities',
  },
  'ai-chat-stream': {
    title: 'sepzok.ai.chatStream streaming chat',
    description: 'chatStream + cancel; needs paired gateway + grant; no hardcoded keys',
  },
  'ai-chat-with-image': {
    title: 'sepzok.ai chat with images',
    description: 'Album/camera/paste → multimodal; needs sepzok-llm vision model',
  },
  'reply-chat-oneshot': {
    title: 'sepzok.reply.chat on-device short answer',
    description: 'On-device short reply one-shot; needs sepzok-reply; no hardcoded keys',
  },
  'ocr-recognize': {
    title: 'sepzok.ocr.recognize on-device text',
    description: 'On-device text; needs sepzok-ocr; album or system-camera shutter; do not send pixels; find-face uses detect',
  },
  'video-edit': {
    title: 'sepzok.video.edit on-device video',
    description: 'On-device video edit; needs sepzok-video; host picks clips; do not send pixels/bytes; no FFmpeg',
  },
  'camera-preview': {
    title: 'sepzok.camera live frames',
    description: 'Host transfers ImageBitmap; needs sepzok-camera; do not iframe getUserMedia / JPEG',
  },
  'session-data': {
    title: 'sepzok.session session data',
    description:
      'Host-mediated session data; needs sepzok-session; never type URL/space id/user headers',
  },
  'detect-still': {
    title: 'sepzok.detect still find-face and objects',
    description: 'On-device boxes; needs sepzok-detect; album or shutter; do not send pixels',
  },
  'detect-watch': {
    title: 'sepzok.detect.watch live boxes',
    description: 'Live boxes only; needs watch; no preview must not fall back to still',
  },
  'decision-system-one': {
    title: 'sepzok.decision.systemOne on-device decisions',
    description: 'Choice / score / yes-no on device; needs sepzok-decision',
  },

  'model-slot-invoke': {
    title: 'sepzok.models user slots',
    description:
      'List and invoke user slots; needs sepzok-models; no file paths; missing slot → Settings',
  },
  'ondevice-image-generate': {
    title: 'sepzok.image.generate on-device image',
    description: 'On-device image gen; needs sepzok-image; do not use the cloud image API',
  },
  'reply-chat-stream': {
    title: 'sepzok.reply.chatStream on-device stream',
    description: 'On-device short reply stream; needs sepzok-reply; no hardcoded keys',
  },
  'translate-oneshot': {
    title: 'sepzok.translate Chinese–English',
    description: 'Oneshot Chinese–English; needs sepzok-translate; do not use sepzok.ai / sepzok.reply',
  },
  'story-local-shape': {
    title: 'On-device novel module skeleton',
    description: 'store/ai/queue split + prefixed storage + queue + share',
  },
  'local-storage-prefix': {
    title: 'localStorage key prefix',
    description: 'App-prefixed keys and empty/fail copy (depends on host storage bridge)',
  },
  'data-schema-migrate': {
    title: 'On-device record format and upgrade scripts',
    description:
      'Inspect storage, then write data-schema.json with up/down; run_data_migration; missing down does not wipe',
  },
  'sepzok-store': {
    title: 'Object store sepzok.store',
    description:
      'Read-only tasks with db-schema.json, store_read and ifRevision',
  },
  'list-preview': {
    title: 'App-list one-line summary sepzok.listPreview',
    description: 'set/clear local subtitle; do not write into description / set_meta',
  },
  'home-quick-actions': {
    title: 'App-list quick actions set_meta quickActions',
    description: 'App-list action dropdown; consume once { id, arguments? }; max 6 items',
  },
  'app-as-capability': {
    title: 'Open as a system capability and hand off',
    description: 'consume with arguments.text; Studio takes it once after open',
  },
  'light-app-action-provide': {
    title: 'Expose actions other apps can invoke',
    description: 'set_meta quickActions; plan item + update_create_plan provideActions; an input port with a handler answers queries',
  },
  'light-app-action-invoke': {
    title: 'Invoke an installed light-app action',
    description: 'sepzok.capability.invoke pkg:/light:; optional: true rows + handle error.code not_installed so the app works without the peer; plan + invokeActions; set_meta alone is not enough; a returnsResult route returns result',
  },
  'home-widget': {
    title: 'Home dashboard widget set_meta homeWidget',
    description: 'widget.html + size s|m|l; never 100vh inside the cell; overflow-x hidden',
  },
  'scan-dispatch': {
    title: 'Home scan set_meta acceptScan',
    description: 'prefixes open this app; sepzok.scan.consume once { rawValue }',
  },
  'mobile-dense-workbench': {
    title: 'Dense mobile workbench',
    description:
      'Fixed command bar + persistent workspace + mode dock; low-frequency tools in an overlay sheet; not forms/articles/settings',
  },
  'mobile-dense-workbench-scale': {
    title: 'Multi-scene dense workbench',
    description:
      'Read mobile-dense-workbench first; scene + selection + mode; at most five fixed modes; rare commands under More',
  },
  'mobile-safe-layout': {
    title: 'Mobile safe area and keyboard',
    description: 'viewport-fit, safe-area, --vvh/--keyboard-inset; runtime already injects assist',
  },
  'overlay-modal-center': {
    title: 'Fullscreen overlay and centered panel',
    description: 'inset:0 + --vvh; landscape must not hard-code 100vh centering; symmetric safe-area; buttons in a fixed footer',
  },
  'preferred-orientation': {
    title: 'preferredOrientation force landscape',
    description: 'set_meta landscape; do not change host #root; overlays in overlay-modal-center',
  },
  'device-wake-haptic': {
    title: 'sepzok.device keep-awake and vibrate',
    description: 'keepAwake / vibrate / getCapabilities; game gesture unlock',
  },
  'activity-steps': {
    title: 'sepzok.activity steps',
    description: 'getSteps today/session/boot; needs sepzok-activity; no pedometer fails honestly',
  },
  'motion-tilt': {
    title: 'sepzok.motion tilt',
    description: 'start/subscribe/getReading; needs sepzok-motion; no sensor fails honestly',
  },
  'motion-shake': {
    title: 'sepzok.shake host-computed shake',
    description: 'start/subscribe; host shake event; needs sepzok-shake; no sensor fails honestly',
  },
  'gamepad-input': {
    title: 'sepzok.gamepad input',
    description: 'start/subscribe/getState; needs sepzok-gamepad; non-standard pads rejected',
  },
  'canvas-2d-game': {
    title: 'Canvas 2D mini-game',
    description: 'Canvas 2D loop; use when needed — do not jump to Three.js / 3D without a reason',
  },
  'clipboard-write': {
    title: 'sepzok.clipboard write',
    description: 'write({ text }); installed app writes the system clipboard; no iframe clipboard',
  },
  'clipboard-read': {
    title: 'sepzok.clipboard read',
    description: 'read() system clipboard plain text; password field / missing bridge fails honestly',
  },
  'media-pick': {
    title: 'sepzok.media camera and album',
    description: 'Host image pick; needs sepzok-media; live frames use sepzok.camera; find-face uses sepzok.detect',
  },
  'files-save': {
    title: 'sepzok.files save to this device',
    description: 'One save for image / video / file; host picks album or downloads from MIME',
  },
  'status-bar-theme': {
    title: 'Status bar themeColor / colorScheme',
    description: 'set_meta themeColor+colorScheme; host RunView syncs; do not call the native bridge',
  },
  'app-theme-switch': {
    title: 'In-app light / dark / follow system',
    description: 'prefers-color-scheme + remember locally; tools default to light',
  },
  'openclaw-weixin-channel': {
    title: 'CloudBase desktop-session channel',
    description: 'Light-app fetch talks to the desktop assistant; after pairing, write sepzok.connections',
  },
  'weixin-desk-cloud': {
    title: 'CloudBase shop sign',
    description: 'Cloud-function shop card / incoming notes; guest page opens in the browser',
  },
  'companion-act': {
    title: 'Light-app companion action loop',
    description: 'Parse act tags from chatStream then call remind/search; do not run the desktop assistant in the iframe',
  },
  'connections-reuse': {
    title: 'sepzok.connections reuse a paired connection',
    description: 'publish/list/get; after pairing, Kouxin and others can continue without scanning again',
  },
  'weixin-chat-cloud': {
    title: 'CloudBase Kouxin',
    description: 'Cloud-function messaging; can open a desktop-assistant room and invite; guest page opens in the browser',
  },
  'cloud-api-base': {
    title: 'sepzok.cloud online root',
    description: 'getApiBase uses the host-resolved online root; never ask the user to type a URL',
  },
  'peer-shop-guest': {
    title: 'Peer shop guest page',
    description: 'Guest message page as a light app on a peer; not cloud-cap',
  },
  'peer-staff-login': {
    title: 'Peer multi-staff login',
    description: 'Staff PINs stored in the peer light app',
  },
  'peer-fn-room': {
    title: 'Peer declarative room',
    description: 'In-app room posts on a peer; not host /v1/fn',
  },
  'mine-connect': {
    title: 'My service connect (retired)',
    description: 'Retired; use a claimed peer for the library; online root is still getApiBase',
  },
  'mine-host-mesh': {
    title: 'Mine host capability mesh',
    description:
      'sepzok.reply.chat; prefer local when ready; otherwise a mine peer; never invent peer origins',
  },
  'mine-host-speech': {
    title: 'Mine host dictation mesh',
    description:
      'sepzok.speech.record/recognize; this device by default; switch to a mine device; result stays in-app',
  },
  'mine-host-camera': {
    title: 'Mine host camera',
    description:
      'sepzok.camera.start; this device by default; the person on the capture device taps the shutter',
  },
  'phone-photo': {
    title: 'Take a photo with the phone',
    description:
      'sepzok.camera.start; switch to the phone; the person taps the shutter; the picture stays on this page',
  },
  'phone-workspace': {
    title: 'Phone controls the project workspace',
    description:
      'files stay in the node directory; the phone reads the same snapshot; the node only posts a material todo',
  },
  'cloud-todo-store': {
    title: 'Cloud todo store',
    description: 'publish rpc + KV on a claimed peer; share fnId only',
  },
  'cloud-todo-client': {
    title: 'Cloud todo client',
    description: 'parse share string; invoke/kv on a claimed peer',
  },
  'cloud-cap-store': {
    title: 'Cloud live library (retired)',
    description: 'Retired: official live library off; read peer-shop-guest / peer-fn-room',
  },
  'cloud-cap-thin-backend': {
    title: 'Cloud thin_backend (retired)',
    description: 'Retired: official process surface off; backends on peer (peer-fn-room)',
  },
  'cloud-cap-match-admit': {
    title: 'Global match (not offered)',
    description: 'No official lobby; private rooms use peer-fn-room',
  },
  'cloud-fn-rpc': {
    title: 'Declarative cloud-function short call',
    description: 'sepzok.cloud.fn.invoke / publish; never type a URL',
  },
  'cloud-fn-pair': {
    title: 'Declarative pair inbox',
    description: 'heartbeat/enqueue/pull; closed store queues; full/rate-limit rejects; never type a URL',
  },
  'cloud-fn-room': {
    title: 'Declarative cloud-function room',
    description: 'sepzok.cloud.fn create/join/send/poll; never type a URL',
  },
  'lan-room': {
    title: 'sepzok.lan LAN room',
    description: 'createRoom/joinRoom/send; isAvailable first; installed app or local-dev relay',
  },
  'home-host-bridge': {
    title: 'Home host bridge',
    description: 'createSepzokHostClient + capability matrix (skin/home only)',
  },
  'ports-emit': {
    title: 'sepzok.ports mailbox',
    description: 'emit/request/subscribe/publish/pull; handler; set_meta packageKey+ports',
  },
  'light-app-files': {
    title: 'Light-app file split',
    description: 'Default index.html + styles.css + main.js; do not dump one HTML',
  },
  'light-app-tests': {
    title: 'Light-app run_tests',
    description:
      'Land tests then pass run_tests (finish gate); interact_preview only diagnoses',
  },
  'harness-archive': {
    title: 'sepzok.harness archive session',
    description: 'Archive the chat and incrementally distill rules (never silently clear)',
  },
  'art-media-ensure': {
    title: 'Ops art library ensure',
    description: 'list_art_media → ensure_art_media; write data URLs into assets/',
  },
  'actor2d-starter': {
    title: '2D actor runtime engine',
    description: 'PocketActor2D evaluate/play; role look, expression, lipsync; not Cubism',
  },
  'actor2d-studio': {
    title: '2D actor workshop',
    description: 'Layered PNG bind, motion/params/expression/physics/lipsync/deform, export .p2a.json',
  },
  'actor2d-look-nod': {
    title: '2D actor look-at and nod',
    description: 'Four-corner deform: bottom edge steady, forehead travels; nod only drives nod',
  },
  'draw-sprite-load': {
    title: 'Draw-assets single sprite',
    description: 'sprite_build → install_generated_sprite → Canvas data URL',
  },
  'draw-sheet-load': {
    title: 'Draw-assets sprite sheet',
    description: 'kind=sheet PNG + frame rects',
  },
  'draw-actor-parts': {
    title: 'Draw-assets actor layers',
    description: 'kind=actor-parts transparent PNG per layer',
  },
  'voxel-runtime': {
    title: 'Voxel current world',
    description: 'current / list* / placeStamp / lookAt; defineMaterial if the catalog has no match',
  },
  'voxel-scene': {
    title: 'Voxel palace and house',
    description: 'palace stamps when present; otherwise a custom pavilion',
  },
  'voxel-speech': {
    title: 'Voxel speech bubble',
    description: '.wz-speech first; otherwise custom bubble DOM and lookAt',
  },
  'voxel-play': {
    title: 'Voxel play HUD',
    description: 'bed + .wz-bar when present; otherwise wool bed and a custom bar',
  },
  'summarize-code': {
    title: 'Cross-app code summary (Studio)',
    description: 'list_installed_apps / summarize_installed_app; no light-app bridge',
  },
  'webgl-avatar-face': {
    title: 'Three.js face sculpt and env (3D)',
    description: 'createHero({face,skin}) + setFace; applySkyAndEnv switches env; needs 3D games on',
  },
  'webgl-character-kit': {
    title: 'Three.js skinned character (3D)',
    description: 'PocketWebGLCharacter six anims + five looks + three bodies; needs 3D games on',
  },
  'webgl-sfx-kit': {
    title: 'Three.js WAV SFX pack (3D)',
    description: 'PocketWebGLSfx WAV pack (reload/dash and more); needs 3D games on',
  },
  'webgl-starter-assets': {
    title: 'Three.js common game assets (3D)',
    description: 'PocketWebGLAssets sky/terrain/buildings/VFX data URLs; needs 3D games on',
  },
  'webgl-bgm-kit': {
    title: 'Three.js BGM theme pack (3D)',
    description: 'PocketWebGLBgm four procedural loops; needs 3D games on',
  },
  'webgl-props-kit': {
    title: 'Three.js props pack (3D)',
    description: 'PocketWebGLProps.spawn; needs 3D games on',
  },
  'webgl-vfx-kit': {
    title: 'Three.js VFX pack (3D)',
    description: 'PocketWebGLVfx textures + spawnBurst; needs 3D games on',
  },
  'webgl-enemy-kit': {
    title: 'Three.js enemy pack (3D)',
    description: 'PocketWebGLEnemy.createEnemy; needs 3D games on',
  },
  'webgl-env-kit': {
    title: 'Three.js environment pieces (3D)',
    description: 'PocketWebGLEnv.spawn; needs 3D games on',
  },
  'webgl-portrait-kit': {
    title: 'Three.js portrait pack (3D)',
    description: 'PocketWebGLPortrait.url; needs 3D games on',
  },
  'webgl-cc0-pbr': {
    title: 'Poly Haven CC0 PBR (3D · cloud)',
    description: 'PocketWebGLCc0Pbr.apply; check list_asset_kits before ensure cc0-pbr',
  },
  'webgl-cc0-hdri': {
    title: 'Poly Haven CC0 HDRI (3D · cloud)',
    description: 'PocketWebGLCc0Hdri.applySky; check list_asset_kits before ensure cc0-hdri',
  },
  'webgl-cc0-pbr-world': {
    title: 'Poly Haven category PBR (3D · cloud)',
    description: 'PocketWebGLCc0PbrNature and others apply; check list_asset_kits before ensure cc0-pbr-*',
  },
  'webgl-cc0-hdri-world': {
    title: 'Poly Haven world HDRI (3D · cloud)',
    description: 'PocketWebGLCc0HdriWorld.applySky; check list_asset_kits before ensure cc0-hdri-world',
  },
  'webgl-scene-lite': {
    title: 'Three.js lite scene (3D)',
    description: 'Skybox/IBL + PBR assets + shadows; needs 3D games on',
  },
  'webgl-scene-full': {
    title: 'Three.js full teaching scene (3D)',
    description: 'Skybox assets + IBL + UV glTF PBR + Mixer; needs 3D games on',
  },
  'webgl-game-loop': {
    title: 'Three.js playable loop (3D)',
    description: 'Stick/look + AABB + WebAudio + pause + high score; needs 3D games on',
  },
  'webgl-royale-loop': {
    title: 'Three.js battle-royale loop (3D)',
    description: 'Zone + bots + loot + fire; needs 3D games on',
  },
  'webgl-moba-loop': {
    title: 'Three.js MOBA loop (3D)',
    description: 'Three-lane push + waves + QWER; needs 3D games on',
  },
  'webgl-defense-loop': {
    title: 'Three.js tower-defense wave loop (3D)',
    description: 'Grid build + path spawn + core HP; needs 3D games on',
  },
  'webgl-runner-loop': {
    title: 'Three.js endless runner loop (3D)',
    description: 'Three-lane switch + jump + obstacles/coins; needs 3D games on',
  },
  'webgl-wilds-loop': {
    title: 'Three.js open-world roam (3D)',
    description: 'Two-biome explore + landmark collect + light combat; needs 3D games on',
  },
}
