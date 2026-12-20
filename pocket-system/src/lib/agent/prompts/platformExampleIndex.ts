import { webSearchCapabilityOn } from '../../webSearch/shipped.ts'

const PLATFORM_EXAMPLE_INDEX_BODY = `常用 id：
- remind-schedule：定时/到点系统通知（安装版走系统闹钟，不依赖随造进程；mode: brief 自动关掉 / persist 留在通知栏）
- alert-call：全屏来电式打断（接听/忽略；与 remind 分开）
- keep-alive-session：进行中保活（sepzok.keepAlive；切走别的应用时尽量不冻进程；到点叫醒仍用 remind/alert；预览诚实失败）
- home-info：首页信息栏短提示（sepzok.home.info.say/clear；源码含 sepzok.home.info）
- share-receive：系统分享接收（须配合 set_meta acceptShare）
- share-send：系统分享出站（sepzok.share.send 统一出口）
- capability-invoke：设备内网关 HTTP 命名路由 / 手机端 MCP 方言（有说明书 read_provider_docs；无说明书有 schema 直接 invoke；未知则 web_search → register_http_routes；官方连接由宿主当场补齐；禁硬编码业务 Key）
- websearch：联网搜索 / 新闻（sepzok-web；预设里的 Pro 档模型且自带 Key 时，由模型提供方直连搜索；其它走随造云；新闻只走随造云；预览无桥；禁硬编码 Key）
- speech-tts：语音播放（sepzok.speech.speak({ speaker, emotion, style, speed })；已知短语 prepare；云端须登录 + 授权 sepzok-speech，或安装版/浏览器已下载本机模型，或投屏客人页打开设备内语音；同一 sepzok.speech 入口；演示可 getProviders/selectProvider 切换供应商，getSpeakers/selectSpeaker 切音色，getEmotions/selectEmotion 切情感（空列表不传 emotion）；云端可传 style 语气说明，本机小雅不要传；speed 可省略；长文本由宿主分段合成；勿把 TTS 写入 assets/；禁硬编码 Key）
- speech-tts-cache：按钮 prepare + 客户输入 speak；宿主按文本+音色缓存；勿 iframe 自建音频缓存、勿烘焙 mp3
- speech-asr：按住说话边说边出字、松手停止（推荐 sepzok.speech.listen，立刻返回 { stop }，复制 bindHoldToTalk；或 record.snapshot → recognize；云端与本机同一 sepzok.speech；安装版、浏览器已下载本机模型、或投屏客人页打开设备内语音后可走本机识别；演示可 getProviders/selectProvider 切换；勿在轻应用 iframe getUserMedia；默认勿自动开麦；非常开麦）
- speech-mic-level：噪音计 / 分贝估值 / 电平条（sepzok.speech.record().level 轮询 RMS；安装版走宿主原生麦；勿 iframe getUserMedia / MediaRecorder 当测量；听写填地点仍用 speech-asr；非常开麦）
- speech-mic-probe：多档麦数据（probe rms/bars/samples；subscribe 推送 PCM 块；频谱/音高用 samples 自算；勿 iframe getUserMedia；流须退订）
- speech-ime：系统输入法（set_meta acceptKeyboard 后出现在设置 → 键盘，点选即占用；也可 sepzok.ime.claim；默认仍用内置听写；键盘面 showPicker 轮换随造键盘，长按原生切换键才换系统输入法；commit/deleteBackward/setComposing/surrounding/sendKey；键盘面须自绘；听写是一种做法；先 status().available；桌面预览不可用；密码/PIN 不写入）
- ime-pad-keys：自制键盘多指按键（键盘面按下即一击；button / data-ime-key；按住说话标 data-ime-hold；勿只靠抬起 click）
- ime-pad-fit：自制键盘贴合系统键盘槽（默认 280、上限 640；html/body 用 height:100%，勿 100vh/100dvh；setHeight 对齐画出的条；设置页在键盘面藏掉）
- ime-pad-chrome：按键键盘底栏（空格/回车/删除/切换与字母行同一行高，用 .key 不要 .btn；听写才抄随造听写）
- ime-pinyin：宿主插件 ime-pinyin（space ime.pinyin；依赖 speech-ime）；自制键盘用 sepzok.ime.pinyin.type/delete/pick/finish，与内置 QWERTY 同一套组字（连词、邻键容错）；勿自带词库或组字状态；候选条自绘；密码框不写
- ime-reply-polish：输入法可选本机润色（有 sepzok.reply 才 surrounding + chat + commit，否则跳过；键盘面用 chat 不用 chatStream）
- ai-chat-oneshot：宿主短答（sepzok.ai.chat；须 sepzok-llm；勿混用 sepzok.reply；禁硬编码 Key）
- ai-chat-stream：宿主流式（sepzok.ai.chatStream；可 cancel；须 sepzok-llm；勿混用 sepzok.reply）
- reply-chat-oneshot：本机短答（sepzok.reply.chat({ tier })；档位 fast/standard/high，勿传模型 id；须 sepzok-reply；缺包由宿主当场下载并启用，勿改走 sepzok.ai）
- reply-chat-stream：本机流式（sepzok.reply.chatStream({ tier })；档位同上，勿传模型 id；须 sepzok-reply；缺包由宿主当场补齐）
- model-slot-invoke：用户槽位（sepzok.models.list / invoke；须 set_meta connectionId sepzok-models；不传路径、网址或引擎名；缺槽位请用户到设置 → 语音与模型添加；勿改走云端）
- ocr-recognize：本机识字（sepzok.ocr.recognize；须 sepzok-ocr；相册 album 或系统相机 camera 点快门；勿 iframe getUserMedia / 勿传像素 / dataUrl；找脸/物体用 detect）
- video-edit：本机视频剪辑（sepzok.video.edit；须 sepzok-video；宿主相册选片；sideBySide / trim / concat；取消不当失败；勿传像素/字节 / 勿 FFmpeg / 勿 Canvas+MediaRecorder；预览诚实失败）
- camera-preview：实时开镜（sepzok.camera.start/subscribe/stop；须 sepzok-camera；过户 ImageBitmap；用完 close()；本机优先，可经我的设备同意后拉对端画面；勿 iframe getUserMedia / JPEG；手掌/自定义视觉走这条）
- decision-system-one：本机决策（sepzok.decision.systemOne；须 sepzok-decision；选择题/打分/是否；缺包去设置 → 语音与模型）
- detect-still：本机找脸与物体静图（sepzok.detect.detect；须 sepzok-detect；相册或快门；勿传像素 / dataUrl；缺包由宿主当场下载并启用）
- detect-watch：本机找脸与物体实时出框（sepzok.detect.watch；onFrame 只有框；无预览勿改走静图；勿 iframe 自造人脸）
- ondevice-image-generate：本机出图（sepzok.image.generate；须 sepzok-image；勿走云端出图）
- translate-oneshot：中英互译（sepzok.translate；须 sepzok-translate；勿用 sepzok.ai / sepzok.reply 做翻译；预览诚实失败）
- ai-chat-with-image：带图对话（相册/拍照/粘贴 → multimodal；无识图时宿主走视觉槽说明或省略附图）
- story-local-shape：本机小说类应用模块划分 + IDB + 本地续写队列骨架
- lan-room：局域网房间联机（sepzok.lan；先 isAvailable；安装版同 Wi‑Fi 或本机开发中继）
- mine-host-mesh：我的设备宿主能力网（sepzok.reply.chat；本机真 ready 优先；否则已授权 mine 对端；勿手填 origin）
- mine-host-speech：我的设备听写（sepzok.speech.record/recognize；默认本机；可换一台；结果留在应用）
- mine-host-camera：我的设备相机（sepzok.camera.start；默认本机；采集端人手按快门）
- phone-photo：用手机拍照（sepzok.camera.start；换到手机后由人手按快门；照片留在当前页）
- phone-workspace：手机控制项目空间（文件留在节点目录；手机看同一份快照；节点只发素材待办）
- session-data：会话数据（sepzok.session.open/search/read；须 sepzok-session + session_data；修改另加 session_data_write；勿填地址/空间 id/用户头） · model / ifRevision
- openclaw-weixin-channel：在随造里跟电脑上的助手聊天；扫码优先 sepzok.media.scanQr（边对准边识别）；相册/拍照兜底 sepzok.media.pick；线上根走登录码或 sepzok.cloud.getApiBase，勿填地址；发图走本机气泡，通道仍发文字；配对后 sepzok.connections.publish kind=openclaw
- connections-reuse：跨轻应用复用已配对连接（sepzok.connections publish/list/get）；宿主记下写入的应用，该应用 get 返回配对信息；其它应用读取前由宿主确认，拒绝则失败；list 只有公开字段；口信用 kind=openclaw 接着聊
- weixin-desk-cloud：店招在已认领的 peer 上；sepzok.cloud.getApiBase 取线上根，勿填地址；官方开店回 shop_selfhost_only 时请用户登录线上服务；店主 fetch /v1/weixin-desk；客人打开云函数 HTML；分享走 sepzok.share.send；不代收付款
- companion-act：轻应用私人助手动作环；固定 system 前缀；act skill 标签调 remind/alert/note/search/speak；勿在 iframe 跑电脑上的助手进程；缺桥诚实失败
- weixin-chat-cloud：CloudBase 口信（即时通讯）；sepzok.cloud.getApiBase 取线上根，勿填地址；fetch /v1/weixin-chat；客人打开 /v1/weixin-chat/g/:code；可扫码或复用 sepzok.connections 开电脑助手房间并邀请别人一起聊；原电脑会话仍走 /v1/openclaw-weixin；勿与店招混用
- cloud_api_base：sepzok.cloud.getApiBase；宿主 cloud.api facade 在官方云函数与自建线上服务之间按已登录后端路由；缺则请用户去设置登录，勿让用户粘贴地址
- peer-shop-guest：装在 peer 上的店招客人页；非 cloud-cap 供应商
- peer-staff-login：peer 轻应用内多店员口令（应用自有存储）
- peer-fn-room：peer 应用内声明式房间；非宿主通用 /v1/fn
- mine-connect：我的服务连接已退役（cloud_library_retired）；应用库用已认领 peer；线上根仍 sepzok.cloud.getApiBase
- cloud-todo-store：待办库 publish rpc + KV（须已认领 peer 或已登录可用 backend）；分享 sepzok-cloud-todo:v1 只含 fnId；ownerInvoke:false
- cloud-todo-client：解析待办库分享串；同一 peer / backend 上 invoke/kv；勿出现地址栏
- cloud-fn-rpc：声明式短 RPC（sepzok.cloud.fn.invoke）；只选已登录 backendId
- cloud-fn-pair：服务/客户收件箱须自建 backend（heartbeat/enqueue/pull/putState）；打烊可暂存，满员/过频拒绝；宿主可提醒；勿填地址
- cloud-fn-room：声明式房间（createRoom/joinRoom/send/poll）；轮询不走 WebSocket；勿填地址
- local-storage-prefix：本地存储键前缀与失败提示（少量状态；多条记录用 sepzok-store；文件用 files-save，不要写入 data URL）
- data-schema-migrate：改存储结构时先看记录再写 data-schema.json 与 migrations；run_data_migration；缺 down 不清空
- sepzok-store：对象库 db-schema.json + sepzok-store 能力（store_read/write/blob）；run_db_migration；附件走 putBlob · model / ifRevision
- list-preview：管理列表 / 主屏宫格长按一行摘要（sepzok.listPreview.set；本机字段，勿写进 description / set_meta）
- home-quick-actions：主屏宫格长按与管理列表快捷操作（set_meta quickActions；sepzok.quickAction.consume 一次取 { id, arguments? }）
- app-as-capability：被 Studio 打开并带上内容时 consume arguments.text
- light-app-action-provide：本应用可供其它应用调用（set_meta quickActions / 接收口；计划项 + update_create_plan provideActions）；也可带 handler 的输入口回答对方的查询
- light-app-action-invoke：调用已装轻应用动作（sepzok.capability.invoke 打 pkg:/light:；行写 optional: true、处理 not_installed，对方没装也能独立使用；计划项 + invokeActions；只 set_meta 不够）；returnsResult 的路线会返回 result，向对方要数据用它
- home-widget：小组件 API 仍在（先 read_agent_workflow home-widget-skeleton；再 write_file widget.html，然后 set_meta homeWidget { entry, size:s|m|l }）；宿主主屏是宫格桌面，不要用 widget 替换桌面；格子内禁 100vh；overflow-x:hidden
- home-host-bridge：仅皮肤/首页 iframe；宿主桌面是宫格+五项底栏，不要替换桌面
- scan-dispatch：首页扫码（set_meta acceptScan.prefixes；sepzok.scan.consume 一次取 { rawValue, kind }；大屏/互传/sepzap-lan 由宿主先认，其余由已装应用 prefixes 认）
- mobile-dense-workbench：信息量大、操作多的创作页（固定顶栏 + 主工作区 + 固定模式栏；低频操作进覆盖式工具面板；禁止纵向卡片流或只 hidden 后裁功能）
- mobile-dense-workbench-scale：多场景、多对象、多操作的扩展工作台（先读 mobile-dense-workbench；按场景 + 选中对象 + 模式解析工具；固定模式最多五项；低频命令进更多操作）
- mobile-safe-layout：系统状态栏 safe-area + 软键盘（运行时已注入 assist；CSS 须用 --vvh/--keyboard-inset；气泡勿 100% 挂小锚点；有输入框/固定顶底栏时必读）
- overlay-modal-center：开局/结算全屏遮罩短舞台居中（禁 flex+overflow:auto；对称 safe-area；勿改宿主 #root）
- preferred-orientation：横屏/竖屏游戏（set_meta preferredOrientation；standalone 横屏层强制；工作台门闸+打开横屏；Studio 编辑界面保持竖屏；勿改系统旋转）
- device-wake-haptic：游戏常亮与震动（sepzok.device.keepAwake / vibrate / getCapabilities；手势后调用）
- activity-steps：本机步数（sepzok.activity.getSteps；须 sepzok-activity；安装版计步传感器；无计步器 { ok:false, reason:'unsupported' }；勿伪造步数）
- motion-tilt：本机体感倾斜（sepzok.motion.start / subscribe / getReading；须 sepzok-motion；安装版加速度计，否则宿主 DeviceMotionEvent；无传感器 { ok:false, reason:'unsupported' }；subscribe 认 ax/ay，勿只认 ok；竖屏左侧朝下 ax>0，正转向取反；勿伪造 9.8；勿 iframe DeviceMotionEvent）
- gamepad-input：标准布局手柄（sepzok.gamepad.start / subscribe / getState；须 sepzok-gamepad；宿主轮询 Gamepad API；无 API 或非标手柄诚实失败；勿 iframe getGamepads）
- motion-shake：本机摇动（sepzok.shake.start / subscribe；宿主已算好事件 { t, strength }；须 sepzok-shake；与 motion 同一套 IMU / DeviceMotionEvent；无传感器 { ok:false, reason:'unsupported' }；勿自己用加速度算摇动）
- canvas-2d-game：Canvas 2D 循环（按需求选用；勿未加判断就上 Three.js / 3D）
- actor2d-starter：PocketActor2D 求值/播放（role 视线、表情、口型 setViseme/applySpeech、evaluate；非 Cubism）
- actor2d-studio：2D 角色工坊（分层 PNG 绑骨、动作/参数/表情/物理/口型/变形、导出 .p2a.json；mesh 网格/刷权重跟 cutout 对齐）
- actor2d-look-nod：视线跟随 / 点头四角（下沿稳、额头走；默认 4×4；点头只驱动 nod；过：下巴不飞、不是整层滑）
- clipboard-write：复制到系统剪贴板（sepzok.clipboard.write；安装版走宿主，勿 iframe navigator.clipboard）
- clipboard-read：读取系统剪贴板（sepzok.clipboard.read；宿主先确认，拒绝则失败；从粘贴按钮调用，打开页面时不要读；密码框/无桥失败；安装版走宿主）
- media-pick：拍照或相册选图（sepzok.media.pick）；默认 purpose display，常见 4MB 照片可直接用；发给模型才用 llm；粘贴/拖入走 FileReader → sepzok.media.ingest（与 pick 同一套 purpose 限额）；实时画面用 sepzok.camera；宿主找脸/物体用 sepzok.detect；实时扫码 sepzok.media.scanQr（安装版宿主取景+jsQR，无取景则拍照/相册解码；勿依赖 BarcodeDetector / iframe getUserMedia）；相册勿要 media_images；网页宿主用同手势 file input，勿 iframe 自造选图
- files-save：应用私有资料 readPrivate/writePrivate/removePrivate，保存到这台设备（sepzok.files.save；一张图/一段视频/一个文件；宿主按 MIME 落到相册或下载；勿传 dest；分享到别的应用用 share-send）
- status-bar-theme：系统状态栏跟应用主题（set_meta themeColor/colorScheme；工具类默认浅色 light；宿主 RunView 生命周期同步）
- app-theme-switch：应用内浅色 / 深色 / 跟随系统切换（prefers-color-scheme + 本机记住；工具类默认浅色）
- ports-emit：领域包端口双向传数据（sepzok.ports.emit / publish / pull / request / subscribe；input 可带 handler；须 set_meta packageKey + ports）
- harness-archive：归档对话（sepzok.harness.archiveSession；勿静默清空历史）。规则由 Studio 用 search/read 工具按需拉取；AI 对话由宿主按相关性近端注入
- voxel-runtime：方块世界当前世界（current / list* / placeStamp / lookAt；目录没有就 defineMaterial 自制；禁 raw 立方）
- voxel-scene：宫殿 / 房子（有则零件；没有则自制亭；不要改走 webgl-game-loop）
- voxel-speech：对话气泡（.wz-speech 或自写 overlay；lookAt 锚点）
- voxel-play：收集 / 对抗（bed / .wz-bar 或羊毛拼床 + 自写存量条）
- summarize-code：跨应用代码参考（Studio 专用 list_installed_apps / summarize_installed_app；无轻应用桥）
- art-media-ensure：Ops 散美术库（list_art_media → ensure_art_media → assets/* data URL；非 asset-kit）
- draw-sprite-load：画素材单张 PNG（install_generated_sprite → Canvas data URL；禁相对路径）
- draw-sheet-load：画素材图集（kind=sheet，帧矩形）
- draw-actor-parts：画素材角色分层（kind=actor-parts，透明 PNG）
- light-app-files：轻应用默认拆 index.html + styles.css + main.js（宿主内联；勿整页塞进一份 HTML）
- light-app-tests：轻应用 run_tests 验收闸门（tests/ui.js·unit.js·capability stub；interact_preview 只排查不能代替；截图给模型目视，无基线）`

export function platformExampleIndexText(): string {
  if (webSearchCapabilityOn()) return PLATFORM_EXAMPLE_INDEX_BODY
  return PLATFORM_EXAMPLE_INDEX_BODY.split('\n')
    .filter((line) => !line.startsWith('- websearch：'))
    .join('\n')
}

export const PLATFORM_EXAMPLE_INDEX = platformExampleIndexText()
