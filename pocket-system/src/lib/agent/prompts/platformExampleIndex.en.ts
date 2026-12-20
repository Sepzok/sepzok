import { webSearchCapabilityOn } from '../../webSearch/shipped.ts'

const PLATFORM_EXAMPLE_INDEX_EN_BODY = `Common ids:
- remind-schedule：timed / due-at system notifications (installed app uses the system alarm, does not depend on the Sepzok process; mode: brief auto-dismisses / persist stays in the notification shade)
- alert-call：fullscreen incoming-call style interrupt (accept/dismiss; separate from remind)
- keep-alive-session：keep-alive while in progress (sepzok.keepAlive; try not to freeze the process when switching away; due-at wake still uses remind/alert; preview fails honestly)
- home-info：home info-bar tip (sepzok.home.info.say/clear; source must mention sepzok.home.info)
- share-receive：inbound system share (must pair with set_meta acceptShare)
- share-send：outbound system share (sepzok.share.send as the single exit)
- capability-invoke：on-device gateway HTTP named routes / phone MCP dialect (docs: read_provider_docs; schema: invoke; unknown: web_search then register_http_routes; host heals official connections in place; no hardcoded business keys)
- web-search：web search / news (sepzok-web; the Pro-tier model of a preset with your own key searches direct through the model provider; others use Sepzok Cloud; news stays on the cloud; no bridge in preview; no hardcoded keys)
- speech-tts：speech playback (sepzok.speech.speak({ speaker, emotion, style, speed }); prepare known phrases; cloud needs sign-in + sepzok-speech authorization, or an on-device model already downloaded in the installed app/browser, or in-device speech opened on a cast guest page; same sepzok.speech entry; demos may getProviders/selectProvider to switch vendor, getSpeakers/selectSpeaker for voice, getEmotions/selectEmotion for emotion (do not pass emotion when the list is empty); cloud may pass style tone notes, do not pass style for on-device Xiaoya; speed is optional; host splits long text; do not write TTS into assets/; no hardcoded keys)
- speech-tts-cache：button prepare + customer input speak; host caches by text+voice; do not build audio cache in the iframe; do not bake mp3
- speech-asr：hold to talk with live partials, release to stop (prefer sepzok.speech.listen, which returns { stop } immediately — copy bindHoldToTalk; or record.snapshot → recognize; cloud and on-device share sepzok.speech; installed app, browser with a downloaded on-device model, or a cast guest page with in-device speech can use on-device recognition; demos may getProviders/selectProvider to switch; do not getUserMedia in the light-app iframe; do not auto-open the mic by default; do not leave the mic on)
- speech-mic-level：noise meter / rough dB / level bar (poll sepzok.speech.record().level for RMS; installed app uses the host native mic; do not iframe getUserMedia / MediaRecorder for metering; place dictation still uses speech-asr; do not leave the mic on)
- speech-mic-probe：multi-grade mic data (probe rms/bars/samples; subscribe pushes PCM chunks; compute spectrum/pitch from samples yourself; do not iframe getUserMedia; always unsubscribe the stream)
- speech-ime：system input method (after set_meta acceptKeyboard it appears in Settings → Keyboard; picking it occupies the slot; or sepzok.ime.claim; default is still built-in dictation; keyboard face showPicker cycles Sepzok keyboards, long-press the native switch key to change system IMEs; commit/deleteBackward/setComposing/surrounding/sendKey; keyboard face must be self-drawn; dictation is one approach; check status().available first; desktop preview unavailable; do not write into password/PIN fields)
- ime-pad-keys：custom keyboard multi-touch keys (one hit on press; button / data-ime-key; hold-to-talk marks data-ime-hold; do not rely on click-on-release only)
- ime-pad-fit：custom keyboard fits the system keyboard slot (default 280, cap 640; html/body use height:100%, not 100vh/100dvh; setHeight matches the drawn bar; hide the settings page on the keyboard face)
- ime-pad-chrome：key-keyboard bottom row (space/enter/delete/switch share the letter-row height, use .key not .btn; only copy Sepzok dictation for dictation)
- ime-pinyin：host plugin ime-pinyin (space ime.pinyin; depends on speech-ime); custom keyboards use sepzok.ime.pinyin.type/delete/pick/finish, same composition as built-in QWERTY (word connect, neighbor-key tolerance); do not ship your own lexicon or composition state; draw the candidate bar yourself; do not write into password fields
- ime-reply-polish：optional on-device IME polish (only if sepzok.reply exists: surrounding + chat + commit, otherwise skip; keyboard face uses chat not chatStream)
- ai-chat-oneshot：host short reply (sepzok.ai.chat; needs sepzok-llm; do not mix with sepzok.reply; no hardcoded keys)
- ai-chat-stream：host streaming (sepzok.ai.chatStream; can cancel; needs sepzok-llm; do not mix with sepzok.reply)
- reply-chat-oneshot：on-device short reply (sepzok.reply.chat({ tier }); tiers fast/standard/high, do not pass a model id; needs sepzok-reply; missing pack is healed in place, do not call sepzok.ai)
- reply-chat-stream：on-device streaming (sepzok.reply.chatStream({ tier }); same tiers, do not pass a model id; needs sepzok-reply; missing pack is healed in place)
- model-slot-invoke：user slots (sepzok.models.list / invoke; set_meta connectionId sepzok-models; do not pass a path, URL, or engine name; if the slot is missing, ask the user to add it in Settings → Speech and models; do not fall back to the cloud)
- ocr-recognize：on-device text recognition (sepzok.ocr.recognize; needs sepzok-ocr; album or system-camera shutter; do not iframe getUserMedia / do not send pixels / dataUrl; find-face/objects use detect)
- video-edit：on-device video edit (sepzok.video.edit; needs sepzok-video; host album picker; sideBySide / trim / concat; cancel is not a failure; do not send pixels/bytes / no FFmpeg / no Canvas+MediaRecorder; preview fails honestly)
- camera-preview：live camera (sepzok.camera.start/subscribe/stop; needs sepzok-camera; transferred ImageBitmap; close() when done; local first, or another of your devices after consent; do not iframe getUserMedia / JPEG; palm/custom vision uses this)
- decision-system-one：on-device decisions (sepzok.decision.systemOne; needs sepzok-decision; choice/score/yes-no; missing pack → Settings → Speech and models)
- detect-still：on-device find-face and objects still (sepzok.detect.detect; needs sepzok-detect; album or shutter; do not send pixels / dataUrl; missing pack is healed in place)
- detect-watch：on-device find-face and objects live boxes (sepzok.detect.watch; onFrame boxes only; no preview → do not fall back to still; do not invent face detection in the iframe)
- ondevice-image-generate：on-device image generation (sepzok.image.generate; needs sepzok-image; do not use cloud image generation)
- translate-oneshot：Chinese–English translation (sepzok.translate; needs sepzok-translate; do not use sepzok.ai / sepzok.reply for translation; preview fails honestly)
- ai-chat-with-image：chat with an image (album/camera/paste → multimodal; host captions via visual slot or omits when the chat model cannot see; do not mix with sepzok.reply)
- story-local-shape：on-device fiction-app module split + IDB + local continue-write queue skeleton
- lan-room：LAN room play (sepzok.lan; isAvailable first; installed apps on the same Wi‑Fi or local dev relay)
- mine-host-mesh：Mine-device host capability mesh (sepzok.reply.chat; local when truly ready; else authorized mine peer; never invent origins)
- mine-host-speech：Mine-device dictation mesh (sepzok.speech.record/recognize; this device by default; switchable; result stays in-app)
- mine-host-camera：Mine-device camera (sepzok.camera.start; this device by default; the person on the capture device taps the shutter)
- phone-photo：Take a photo with the phone (sepzok.camera.start; switch to the phone; the person taps the shutter; the picture stays on this page)
- phone-workspace：Phone controls the project workspace (files stay in the node directory; the phone reads the same snapshot; the node only posts a material todo)
- session-data：session data (sepzok.session.open/search/read; needs sepzok-session + session_data; add session_data_write to modify; never type URL/space id/user headers) · model / ifRevision
- openclaw-weixin-channel：chat in Sepzok with the assistant on the computer; prefer sepzok.media.scanQr (recognize while aiming); album/camera fallback sepzok.media.pick; online root via login code or sepzok.cloud.getApiBase, do not type an address; send images as local bubbles, the channel still sends text; after pairing sepzok.connections.publish kind=openclaw
- connections-reuse：reuse a paired connection across light apps (sepzok.connections publish/list/get); the host records the publishing app and that app’s get returns the payload; another app’s get asks the user first and a refusal fails; list stays public; Kouxin keeps chatting with kind=openclaw
- weixin-desk-cloud：shop desk lives on a claimed peer; sepzok.cloud.getApiBase for the online root, do not type an address; when official shop open returns shop_selfhost_only, ask the user to sign in to the online service; shop owner fetch /v1/weixin-desk; guest opens cloud-function HTML; share via sepzok.share.send; do not collect payments
- companion-act：light-app private-assistant action loop; fixed system prefix; act skill tags call remind/alert/note/search/speak; do not run the computer assistant process in the iframe; fail honestly if the bridge is missing
- weixin-chat-cloud：CloudBase Kouxin (instant messaging); sepzok.cloud.getApiBase for the online root, do not type an address; fetch /v1/weixin-chat; guest opens /v1/weixin-chat/g/:code; can scan or reuse sepzok.connections to open a computer-assistant room and invite others; the original computer session still uses /v1/openclaw-weixin; do not mix with shop desk
- cloud_api_base：sepzok.cloud.getApiBase; host cloud.api facade routes between official cloud functions and self-hosted online service by the signed-in backend; if missing, ask the user to sign in in Settings, do not ask them to paste an address
- peer-shop-guest：Shop guest page as a light app on a peer (not cloud-cap)
- peer-staff-login：Multi-staff PIN login inside a peer app (app-owned storage)
- peer-fn-room：In-app room posts on a peer (not host /v1/fn)
- mine-connect：My service connect is retired (cloud_library_retired); use a claimed peer for the library; online root is still sepzok.cloud.getApiBase
- cloud-todo-store：todo store publish rpc + KV (signed-in backend / peer); share sepzok-cloud-todo:v1 with fnId only; ownerInvoke:false
- cloud-todo-client：parse todo-store share; invoke/kv on the same backend — no address field
- cloud-fn-rpc：declarative short RPC (sepzok.cloud.fn.invoke); only pick a signed-in backendId
- cloud-fn-pair：service/customer inbox needs a self-hosted cloud-selfhost backend (heartbeat/enqueue/pull/putState); official pair is unavailable; closed hours may queue, full/rate-limit rejects; host may remind; do not type an address
- cloud-fn-room：declarative room (createRoom/joinRoom/send/poll); polling, not WebSocket; do not type an address
- local-storage-prefix：local storage key prefix and failure copy (small state; use sepzok-store for record lists; files use files-save, do not store a data URL)
- data-schema-migrate：inspect live records, then write data-schema.json and up/down migrations; run_data_migration; missing down does not wipe
- sepzok-store：object store db-schema.json + sepzok-store caps (store_read/write/blob); run_db_migration; blobs via putBlob · model / ifRevision
- list-preview：manage-list / home-grid long-press one-line summary (sepzok.listPreview.set; on-device field, do not write into description / set_meta)
- list-preview：manage list / home grid long-press one-line summary (sepzok.listPreview.set; local fields, do not write into description / set_meta)
- home-quick-actions：home grid long-press and manage-list quick actions (set_meta quickActions; sepzok.quickAction.consume once yields { id, arguments? })
- app-as-capability：when opened by Studio with content, consume arguments.text
- light-app-action-provide：this app exposes actions others can invoke (set_meta quickActions / input ports; plan items + update_create_plan provideActions); an input port with a handler can also answer queries
- light-app-action-invoke：invoke an installed light-app action (sepzok.capability.invoke on pkg:/light:; optional: true rows and handle not_installed so the app works without the peer; plan items + invokeActions; set_meta alone is not enough); a returnsResult route returns result, use it to ask another app for data
- home-widget：widget API still exists (read_agent_workflow home-widget-skeleton first; then write_file widget.html, then set_meta homeWidget { entry, size:s|m|l }); host home is a grid desktop, do not replace the desktop with a widget; no 100vh inside the cell; overflow-x:hidden
- home-host-bridge：skin/home iframe only; host desktop is grid + five dock items, do not replace the desktop
- scan-dispatch：home scan (set_meta acceptScan.prefixes; sepzok.scan.consume once yields { rawValue, kind }; display/transfer/sepzap-lan are claimed by the host first, the rest by installed-app prefixes)
- mobile-dense-workbench：dense creative tools (fixed command bar + persistent workspace + fixed mode dock; low-frequency controls live in an overlay sheet; no vertical card stream or clipping features with overflow)
- mobile-dense-workbench-scale：multi-scene, multi-object, many-action extension (read mobile-dense-workbench first; resolve tools from scene + selection + mode; at most five fixed modes; rare commands go under More)
- mobile-safe-layout：system status-bar safe-area + soft keyboard (runtime already injects assist; CSS must use --vvh/--keyboard-inset; do not hang a 100% bubble on a small anchor; required when there are inputs or fixed top/bottom bars)
- overlay-modal-center：start/end fullscreen overlay centered on a short stage (no flex+overflow:auto; symmetric safe-area; do not change host #root)
- preferred-orientation：landscape/portrait games (set_meta preferredOrientation; standalone landscape layer forces it; workbench gate + open landscape; Studio edit UI stays portrait; do not change system rotation)
- device-wake-haptic：keep-awake and haptics for games (sepzok.device.keepAwake / vibrate / getCapabilities; call after a gesture)
- activity-steps：on-device steps (sepzok.activity.getSteps; needs sepzok-activity; installed-app step sensor; no pedometer { ok:false, reason:'unsupported' }; do not fake a count)
- motion-tilt：on-device tilt (sepzok.motion.start / subscribe / getReading; needs sepzok-motion; installed-app accelerometer, else host DeviceMotionEvent; no sensor { ok:false, reason:'unsupported' }; subscribe reads ax/ay, do not require ok; portrait left-side-down ax>0, negate for screen-right steer; do not fake 9.8; do not iframe DeviceMotionEvent)
- gamepad-input：standard-layout gamepad (sepzok.gamepad.start / subscribe / getState; needs sepzok-gamepad; host polls Gamepad API; missing API or non-standard pads fail honestly; do not iframe getGamepads)
- motion-shake：on-device shake (sepzok.shake.start / subscribe; host-computed { t, strength }; needs sepzok-shake; same IMU / DeviceMotionEvent path as motion; no sensor { ok:false, reason:'unsupported' }; do not compute shake from accelerometer)
- canvas-2d-game：Canvas 2D loop (pick by need; do not jump to Three.js / 3D without judging)
- actor2d-starter：PocketActor2D evaluate/play (role gaze, expression, viseme setViseme/applySpeech, evaluate; not Cubism)
- actor2d-studio：2D character workshop (layered PNG rig, motion/params/expression/physics/viseme/deform, export .p2a.json; mesh / weight brush align with cutout)
- actor2d-look-nod：gaze follow / nod four corners (stable chin line, forehead travels; default 4×4; nod drives nod only; pass: chin does not fly, not a whole-layer slide)
- clipboard-write：copy to the system clipboard (sepzok.clipboard.write; installed app uses the host, not iframe navigator.clipboard)
- clipboard-read：read the system clipboard (sepzok.clipboard.read; the host asks first and a refusal fails; call from a paste button, do not read when the page opens; password field / no bridge fails; installed app uses the host)
- media-pick：camera or album pick (sepzok.media.pick); default purpose display, typical 4MB photos can be used directly; use llm only when sending to a model; paste/drop via FileReader → sepzok.media.ingest (same purpose limits as pick); live frames use sepzok.camera; host find-face/objects use sepzok.detect; live QR sepzok.media.scanQr (installed host viewfinder+jsQR; if no viewfinder, camera/album decode; do not depend on BarcodeDetector / iframe getUserMedia); album must not request media_images; web host uses a same-gesture file input; do not invent a picker in the iframe
- files-save：app-private document readPrivate/writePrivate/removePrivate, save to this device (sepzok.files.save; one image / video / file; host picks album or downloads from MIME; do not pass dest; sharing to another app is share-send)
- status-bar-theme：system status bar follows the app theme (set_meta themeColor/colorScheme; tools default light; host RunView lifecycle sync)
- app-theme-switch：in-app light / dark / follow-system switch (prefers-color-scheme + remember locally; tools default light)
- ports-emit：domain-pack bidirectional ports (sepzok.ports.emit / publish / pull / request / subscribe; input may declare handler; needs set_meta packageKey + ports)
- harness-archive：archive a conversation (sepzok.harness.archiveSession; do not silently clear history). Studio pulls rules on demand with search/read tools; AI chat is injected nearby by the host by relevance
- voxel-runtime：Voxel current world (current / list* / placeStamp / lookAt; defineMaterial if missing; no raw cubes)
- voxel-scene：palace / house (parts when present; custom pavilion otherwise; do not switch to webgl-game-loop)
- voxel-speech：speech bubble (.wz-speech or custom overlay; lookAt a marker)
- voxel-play：collect / combat (bed / .wz-bar or wool bed + custom stock bar)
- summarize-code：cross-app code reference (Studio-only list_installed_apps / summarize_installed_app; no light-app bridge)
- art-media-ensure：Ops loose art library (list_art_media → ensure_art_media → assets/* data URL; not asset-kit)
- draw-sprite-load：drawing single PNG (install_generated_sprite → Canvas data URL; no relative paths)
- draw-sheet-load：drawing spritesheet (kind=sheet, frame rects)
- draw-actor-parts：drawing character layers (kind=actor-parts, transparent PNG)
- light-app-files：default light-app split index.html + styles.css + main.js (host inlines; do not dump one HTML)
- light-app-tests：light-app run_tests finish gate (tests/ui.js·unit.js·capability stubs; interact_preview only diagnoses, not a substitute; screenshots for the model to look at, no baseline)`

export function platformExampleIndexTextEn(): string {
  if (webSearchCapabilityOn()) return PLATFORM_EXAMPLE_INDEX_EN_BODY
  return PLATFORM_EXAMPLE_INDEX_EN_BODY.split('\n')
    .filter((line) => !line.startsWith('- web-search：'))
    .join('\n')
}

export const PLATFORM_EXAMPLE_INDEX_EN = platformExampleIndexTextEn()
