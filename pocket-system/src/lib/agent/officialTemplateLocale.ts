export const OFFICIAL_TEMPLATE_LOCALE_EN: Record<
  string,
  { name: string; description: string }
> = {
  'demo-remind': {
    name: 'Reminder demo',
    description:
      'sepzok.remind brief or persistent tray notifications; a real reminder is created only after you copy it.',
  },
  'demo-alert': {
    name: 'Fullscreen alert demo',
    description: 'sepzok.alert fullscreen call-back; preview refuses writes.',
  },
  'demo-home-info': {
    name: 'Home info-bar demo',
    description:
      'sepzok.home.info.say short tips on the top info bar.',
  },
  'demo-wait-pet': {
    name: 'Wait mini-game',
    description: 'Tap to jump over stones — the Studio wait runner as a sample light app.',
  },
  'demo-mascot-live-chat': {
    name: 'Mascot live chat',
    description:
      'Hold to talk, on-device short answers, speak the reply, optional home info bar. Not shipped in the APK — open the sample file to install.',
  },
  'mascot-live-chat': {
    name: 'Character live chat',
    description:
      'Self-drawn character stage: hold to talk, on-device short answers, speak the reply. Optional home info-bar tip. Not shipped in the APK.',
  },
  'demo-share-receive': {
    name: 'Receive share demo',
    description:
      'acceptShare + inbound sepzok.share; persists only after you copy it.',
  },
  'demo-share-send': {
    name: 'Send share demo',
    description: 'sepzok.share.send exports text or a package.',
  },
  'demo-clipboard': {
    name: 'Clipboard demo',
    description:
      'sepzok.clipboard reads and writes plain text; copy or paste only after a tap.',
  },
  'demo-capability': {
    name: 'Capability invoke demo',
    description:
      'sepzok.capability.invoke; fails honestly when no gateway is paired.',
  },
  'demo-session-data': {
    name: 'Session data demo',
    description:
      'sepzok.session: open a space on this device or another of yours that allows it; list or write notes.',
  },
  'demo-local-storage': {
    name: 'Local storage prefix demo',
    description: 'Prefixed localStorage; copies keep isolated storage.',
  },
  'demo-mobile-safe': {
    name: 'Safe area and keyboard',
    description: 'viewport-fit / safe-area / keyboard-lifted layout.',
  },
  'demo-orientation': {
    name: 'Preferred orientation',
    description: 'set_meta preferredOrientation (for example landscape).',
  },
  'demo-status-bar': {
    name: 'Status bar theme',
    description: 'themeColor / colorScheme with the host status bar.',
  },
  'demo-media-pick': {
    name: 'Photos and camera demo',
    description:
      'sepzok.media.pick: system camera/album; display use does not reject common photos at 4MB.',
  },
  'demo-camera-preview': {
    name: 'Live camera',
    description:
      'sepzok.camera: local preview; if this device has no camera, use another of your devices after they allow it.',
  },
  'demo-activity-steps': {
    name: 'Steps demo',
    description:
      'sepzok.activity.getSteps: today’s on-device steps. The web preview cannot see steps; use the installed app.',
  },
  'demo-device-wake': {
    name: 'Keep awake and haptic',
    description:
      'Keep the screen on for this session; a tap vibrates. Not visible on the web; open the installed app.',
  },
  'demo-overlay-modal': {
    name: 'Centered overlay',
    description: 'The start panel still shows its buttons on a short screen.',
  },
  'demo-app-theme': {
    name: 'In-app theme',
    description:
      'Light, dark, or follow the system; remembered after refresh.',
  },
  'demo-quick-actions': {
    name: 'Home quick actions',
    description:
      'After you add it to the library, the app list can run actions.',
  },
  'demo-action-provide': {
    name: 'Log a line',
    description:
      'After you add it to the library, other apps can send a line here.',
  },
  'demo-action-invoke': {
    name: 'Call Log a line',
    description:
      'Send a line to Log a line. Add that app to the library first.',
  },
  'demo-list-preview': {
    name: 'Home summary',
    description:
      'After you add it to the library, this app-list row shows current state and a home widget appears.',
  },
  'demo-home-widget': {
    name: 'Home widget',
    description:
      'After you add it to the library, a counter card appears on Home.',
  },
  'demo-scan-dispatch': {
    name: 'Scan to open',
    description:
      'Scan a demosc: code on Home to open this app with the payload.',
  },
  'demo-web-search': {
    name: 'Web search',
    description:
      'After sign-in, search what the web says. Explains itself when not signed in or not allowed.',
  },
  'demo-connections': {
    name: 'Paired connections',
    description:
      'Connections already scanned via Kouxin; this app keeps using them.',
  },
  'demo-canvas-2d': {
    name: '2D canvas game',
    description: 'Canvas 2D: tap left/right to catch coins.',
  },
  'demo-ports': {
    name: 'Scene ports emit',
    description: 'Minimal sepzok.ports.emit output port.',
  },
  'demo-harness': {
    name: 'Session archive demo',
    description: 'sepzok.harness.archiveSession mode notes.',
  },
  'demo-ai-chat': {
    name: 'AI one-shot demo',
    description: 'sepzok.ai.chat one-shot; no hardcoded keys.',
  },
  'demo-ai-chat-stream': {
    name: 'AI stream demo',
    description: 'sepzok.ai.chatStream + cancel; unavailable in preview.',
  },
  'demo-ai-chat-vision': {
    name: 'AI vision demo',
    description:
      'Album/camera + sepzok.ai.chat; needs an official model that can see images.',
  },
  'demo-translate': {
    name: 'Chinese–English translate demo',
    description:
      'sepzok.translate Chinese–English; fails honestly when not ready.',
  },
  'demo-decision': {
    name: 'On-device decision demo',
    description:
      'sepzok.decision.systemOne choice / score / yes-no; requires Multilingual decisions.',
  },
  'demo-reply-chat': {
    name: 'On-device short answer demo',
    description:
      'sepzok.reply.chat on-device short answers; requires a downloaded on-device model.',
  },
  'demo-reply-chat-stream': {
    name: 'On-device stream demo',
    description: 'sepzok.reply.chatStream; requires a downloaded on-device model.',
  },
  'demo-mine-host-chat': {
    name: 'Ask my devices',
    description:
      'sepzok.reply.chat; when this device is not enough, another of your Sepzok devices answers; pick a name when several are ready.',
  },
  'demo-mine-host-dictation': {
    name: 'Cross-device dictation',
    description:
      'Hold to talk; when this device is not enough, another of your devices recognizes; the transcript stays on this page.',
  },
  'demo-speech-asr': {
    name: 'Speech input demo',
    description:
      'Hold to talk and see words appear (sepzok.speech.listen / record.snapshot); switch recognition vendors in the app.',
  },
  'demo-speech-asr-webaudio': {
    name: 'Speech input',
    description:
      'Hold to talk, then the words appear. Same path as the speech demo.',
  },
  'demo-speech-tts': {
    name: 'Speech output demo',
    description:
      'sepzok.speech.speak synthesizes and plays; switch synthesis vendors and voices in the app.',
  },
  'speech-ime': {
    name: 'Sepzok dictation',
    description:
      'Hold to talk; words go into the field you are typing in.',
  },
  'hello-official': {
    name: 'Official sample: Hello',
    description: 'Cloud official-list pipeline sample package (no secrets).',
  },
  'openclaw-weixin': {
    name: 'Chat on computer',
    description: 'Chat with a computer assistant inside Sepzok.',
  },
  'weixin-desk': {
    name: 'Desk sign',
    description:
      'Set up a shop card and send the link; guest messages come back to Sepzok. Needs My Services. Does not take payments.',
  },
  'weixin-chat': {
    name: 'Kouxin',
    description:
      'Messaging in Sepzok: inbox, bubbles, invite codes. Can connect a computer assistant and invite others. Send a link so the other side can reply without installing Sepzok.',
  },
  'shensui-ban': {
    name: 'Companion',
    description:
      'A personal helper you can talk to. Reminders, search, notes, and speech go through the on-device gateway — no computer command line to install.',
  },
  'xiangqi-drill': {
    name: 'Xiangqi endgame drill',
    description: 'Local Xiangqi endgame practice with win/loss checks.',
  },
  'mahjong-score': {
    name: 'Mahjong scorekeeper',
    description: 'Four-player local scoring and a running ledger.',
  },
  'gomoku-local': {
    name: 'Local gomoku',
    description: '15×15 gomoku vs AI or two-player hotseat.',
  },
  'memory-flip': {
    name: 'Memory flip',
    description: 'Local memory match: moves, time, and best scores per difficulty.',
  },
  'moba-minimap': {
    name: 'Mini lane battle',
    description: 'Local bot lane-push mini-game; landscape preferred.',
  },
  'royale-circle': {
    name: 'Shrinking-zone survival',
    description: 'Local bot shrinking-zone mini-game; landscape preferred.',
  },
  'tile-2048': {
    name: '2048',
    description: 'Swipe to merge number tiles; local high score.',
  },
  'brick-break': {
    name: 'Brick break',
    description: 'Paddle and ball clear bricks; rising levels and local best level.',
  },
  'fitness-log': {
    name: 'Workout log',
    description:
      'Sets×reps, this-week heat, and rest between sets; stored locally.',
  },
  'news-clip': {
    name: 'Clipper',
    description: 'Local title-and-link clips; tags, pin, and search.',
  },
  'journal-sticker': {
    name: 'Sticker journal',
    description: 'Daily notes and mood stickers with optional AI editing.',
  },
  'req-board': {
    name: 'Requirements board',
    description: 'Three columns, priority, and a progress overview.',
  },
  'english-practice': {
    name: 'English practice',
    description: 'Save daily answers and ask AI for corrections when you want them.',
  },
  'tutor-quiz': {
    name: 'Parent quiz helper',
    description: 'Parent-made quizzes; instant explanations and best scores.',
  },
  'fraction-story': {
    name: 'Fraction story levels',
    description:
      'A fraction mini-game for a parent to explain; level progress saved locally.',
  },
  zhuanchang: {
    name: 'Come-back',
    description:
      'Set what to do when you return; a reminder brings you back to work.',
  },
  'today-workbench': {
    name: 'Today workbench',
    description: 'Local personal work panel; can receive system shares.',
  },
  'ai-rewrite': {
    name: 'Copy polish',
    description:
      'Stream-polish copy via sepzok-llm; fails honestly with no key.',
  },
  'ai-summarize': {
    name: 'Note summary',
    description:
      'Stream-summarize long notes via sepzok-llm; fails honestly with no key.',
  },
  'ai-translate': {
    name: 'Chinese–English translate',
    description: 'Chinese–English translation. Pick a direction, tap Translate.',
  },
  'sepzok-ledger': {
    name: 'Ledger',
    description:
      'Log income and spend, flip months, edit categories; keep editing after you copy it. Ask AI to review monthly totals.',
  },
  'water-sip': {
    name: 'Water sip',
    description:
      'Log drinks by the cup, today’s progress, and the last seven days; stored on this device only.',
  },
  'habit-dots': {
    name: 'Habit dots',
    description:
      'Light a habit cell each day, streaks and this month’s grid; stored on this device only.',
  },
  'countdown-board': {
    name: 'Countdown board',
    description:
      'Days until an important date, or days since; stored on this device only.',
  },
  'packing-kit': {
    name: 'Packing kit',
    description:
      'Trip lists by bag with reusable templates; stored on this device only.',
  },
  'recipe-box': {
    name: 'Recipe box',
    description:
      'Home-recipe cards: ingredients, steps, and favorites; stored on this device only.',
  },
  'tip-split': {
    name: 'Tip split',
    description:
      'Party size, tax, and tip; per person and rounding; stored on this device only.',
  },
  'focus-timer': {
    name: 'Focus tomato',
    description:
      'Focus/break rounds and today’s tomato count; stored on this device only.',
  },
  'plant-care': {
    name: 'Plant calendar',
    description:
      'Watering interval and the next water day; stored on this device only.',
  },
  'gift-notes': {
    name: 'Gift notes',
    description:
      'Who, when, and what you have in mind; stored on this device only.',
  },
  'cloud-todo-store': {
    name: 'Todo store',
    description:
      'Host a shared todo list on My Services for client light apps.',
  },
  'cloud-todo-client': {
    name: 'Todos',
    description:
      'Paste a todo-store share text to read and write the same cloud list. Needs the same My Services.',
  },
  'color-cards': {
    name: 'Color cards',
    description:
      'Four swatches for one asset; copy hex values; stored on this device only.',
  },
  'caption-strip': {
    name: 'Caption strip',
    description:
      'One caption line and a style preview for recordings; stored on this device only.',
  },
  'breath-box': {
    name: 'Breath box',
    description:
      'Box breathing timer: one inhale-hold-exhale-hold cycle; stored on this device only.',
  },
  'grocery-run': {
    name: 'Grocery list',
    description:
      'Check off shopping by stall, reusable templates; stored on this device only.',
  },
  'movie-pick': {
    name: "Tonight's pick",
    description: 'Draw one title from your own list; stored on this device only.',
  },
  'stretch-desk': {
    name: 'Desk stretches',
    description:
      'One seated stretch round and today’s finish count; stored on this device only.',
  },
  'snake-lane': {
    name: 'Snake',
    description:
      'Swipe to turn and eat dots; hitting a wall ends the run; local high score.',
  },
  'word-guess': {
    name: 'Idiom guess',
    description:
      'Four-character idiom, five tries, color feedback, and local records.',
  },
  'mines-grid': {
    name: 'Minesweeper',
    description: 'Reveal and flag mines; difficulty and local best time.',
  },
  'slide-fifteen': {
    name: 'Fifteen puzzle',
    description: 'Fifteen sliding tiles; move count and local best.',
  },
  'connect-four': {
    name: 'Connect four',
    description: 'Seven columns, four in a row; vs AI or two-player hotseat.',
  },
  'match-three': {
    name: 'Match three',
    description:
      'Swap neighbors to match three; levels and local high score.',
  },
  'piano-tap': {
    name: 'Rhythm tap',
    description: 'Tap falling beats; combo and high score.',
  },
  'solitaire-klondike': {
    name: 'Klondike solitaire',
    description: 'Classic Klondike; restart and move count.',
  },
  'tetris-drop': {
    name: 'Block drop',
    description: 'Seven pieces fall and clear lines; local high score.',
  },
  'idiom-chain': {
    name: 'Idiom chain',
    description:
      'Parent-led idiom chain by last character; local level progress.',
  },
  'sudoku-nine': {
    name: 'Sudoku',
    description: 'Fill a nine-grid; notes and local best time.',
  },
  'reversi-local': {
    name: 'Reversi',
    description: 'Eight-by-eight flips; vs AI or two-player hotseat.',
  },
  'ai-chat': {
    name: 'AI chat',
    description:
      'Multi-turn chat via gateway sepzok-llm; needs chat_completions grant.',
  },
  'story-local': {
    name: 'On-device novel',
    description:
      'Setting/outline, streamed chapters, a continue queue, and export.',
  },
  'demo-lan-room': {
    name: 'LAN room',
    description: 'sepzok.lan room demo; use it after you copy it.',
  },
  'webgl-lite': {
    name: '3D lite scene demo',
    description: 'Lite demo: skybox, lighting, and shadows (stereoscopic 3D).',
  },
  'webgl-full': {
    name: '3D full teaching scene',
    description:
      'Standard app: skybox, multi-object material contrast, and animation (stereoscopic 3D).',
  },
  'webgl-asset-showcase': {
    name: 'Asset Kit showcase',
    description:
      'One-page samples of textures, SFX, character animation, props, and UI art (stereoscopic 3D).',
  },
  'webgl-character': {
    name: '3D character + SFX',
    description:
      'Stylized hero six animations, SFX, and a grass sky (stereoscopic 3D).',
  },
  'webgl-avatar-studio': {
    name: 'Avatar studio',
    description:
      'Sculpt a stylized hero face and switch sky and ground (stereoscopic 3D).',
  },
  'webgl-model-studio': {
    name: 'Prop studio',
    description:
      'Block-build low-poly props and export them as 3D assets for other games (stereoscopic 3D).',
  },
  'webgl-game': {
    name: '3D Crystal Court',
    description:
      'Third-person collect: stick, look, collision, SFX, and high score (stereoscopic 3D).',
  },
  'webgl-royale': {
    name: 'Island Royale',
    description:
      'Battle royale: dusk island, zone, loot, and fire (stereoscopic 3D, landscape).',
  },
  'webgl-moba': {
    name: 'Prism Rift MOBA',
    description:
      'Three lanes, creeps, skills, armory, and bots (stereoscopic 3D, landscape).',
  },
  'webgl-wilds': {
    name: 'Dual Biome Wilds',
    description:
      'Open-world explore: jade highlands and neon ruins, landmarks, collect, and light quests (stereoscopic 3D, landscape, offline).',
  },
  'webgl-runner': {
    name: 'Solar Rail Runner',
    description:
      'Three-lane runner: switch, jump, obstacles, and coins (stereoscopic 3D, landscape).',
  },
  'webgl-defense': {
    name: 'Iron Lattice Defense',
    description:
      'Grid tower defense: path waves, build and upgrade towers, hold the core (stereoscopic 3D, landscape).',
  },
  'actor2d-player': {
    name: '2D actor player',
    description:
      'Drag and it looks over; tap and it reacts. Open a character or switch samples.',
  },
  'actor2d-studio': {
    name: '2D actor studio',
    description:
      'Import layered art, bind it to bones, play it in the studio. Rename, then export.',
  },
  'reference-skin': {
    name: 'Reference theme',
    description:
      'A copyable theme pack (color tokens); Studio must copy it before editing source.',
  },
  'skin-hum': {
    name: 'hum',
    description: 'Sepzok theme (light / dark).',
  },
  'skin-cobalt': {
    name: 'cobalt',
    description: 'Brand blue theme (product icon colors; light and dark).',
  },
  'skin-editorial': {
    name: 'editorial',
    description: 'Editorial theme (light only).',
  },
  'skin-bloom': {
    name: 'bloom',
    description: 'Warm night theme (dark only).',
  },
  'skin-terminal': {
    name: 'terminal',
    description: 'Workbench theme (light / dark).',
  },
}

export function officialTemplateCopy(
  id: string,
  locale: 'zh-CN' | 'en',
  fallback: { name: string; description: string },
): { name: string; description: string } {
  if (locale !== 'en') return fallback
  const en = OFFICIAL_TEMPLATE_LOCALE_EN[id]
  if (!en) throw new Error(`missing English official template copy: ${id}`)
  return en
}
