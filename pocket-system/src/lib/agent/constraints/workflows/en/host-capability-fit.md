# Host intelligence: propose only when it helps, confirm with a list first

Judge yourself — do not add this to every app. After wiring, will the user **clearly skip a step, type less, or think less about how to phrase something**? If you are not sure, do not propose it.

## Default to official chat; on-device short reply only for offline or tiny edits

- Organize, rewrite, Q&A, explain, continue writing: `sepzok.ai` (`ai-chat-stream` for long text, `ai-chat-oneshot` for short answers, images with `ai-chat-with-image`)
- User wants offline or a one-line edit: `sepzok.reply` (`reply-chat-oneshot` / `reply-chat-stream`)
- Chinese–English translation: `sepzok.translate` (`translate-oneshot`) — do not fake it with chat
- Speak to type: `speech-asr`; read aloud: `speech-tts` / `speech-tts-cache`
- Noise meter / rough dB / level bar: `speech-mic-level` (`record().level`); envelope / time window / DIY spectrum: `speech-mic-probe` (`probe` / `subscribe`); do not iframe `getUserMedia`
- User explicitly wants side-by-side, trim, or concatenate video: `sepzok.video.edit` (`video-edit`). Do not treat this as default intelligence, and do not use Canvas / MediaRecorder / FFmpeg
- Missing bridge fails honestly — ask the user to sign in in Settings or download an on-device model; never hardcode keys

## Often worth it (still must make sense for this app)

Journals / diary cleanup, coach-style Q&A, rewrite and polish, explain a photo, continue a story, companionship that needs speak-to-type or read-aloud.

## Usually not worth it (do not propose, do not ask)

Converters, scoring, plain lists, rule-complete board games (local logic for human vs computer). Do not wire it just to look smart.

## Timing

1. Before wiring: only read the matching `read_platform_example` when it is worth it. Do not draw unconfirmed entries like “hold to talk”.
2. **Ask, then wire**: `ask_user` with options as a table. At most 3 `rows`, each `label` + `detail`, only the benefit to a person. Options: “do these”, “not now”, “I’ll change it” (in the user’s visible language). The table must not mention models, APIs, auth, or gateways.
3. “Do these” → `set_meta` and wire; “not now” → finish the base features; “I’ll change it” → wait for the user.
4. If nothing makes sense: no `ask_user`, no empty table.

## Forbidden

- Adding chat / dictation / speak-aloud to every app by default
- Asking “want to add AI?”
- Writing implementation requirements on the UI
- Wiring before asking
