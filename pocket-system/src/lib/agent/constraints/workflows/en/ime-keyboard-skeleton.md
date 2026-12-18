# Key-pad IME: declare first, then draw the strip

1. Confirm the user wants an **optional system keyboard** (it appears in Settings → Keyboard), not an in-app “take over the keyboard” button, and not dictation.
2. **Dictation** (hold to talk, then commit text) may copy official Sepzok Dictation: `speech-ime` + `speech-asr`. **A key pad must not copy Sepzok Dictation’s large hold-to-talk / `.btn` / `.btn-ghost`.**
3. Immediately `set_meta({ acceptKeyboard: true })`, then write files. Gesture `claim()` can still take over, but an optional keyboard must be declared.
4. Ids named here: `read_platform_example` directly (no list first):
   - Bridge and declare: `speech-ime`
   - Half-height slot: `ime-pad-fit` (`height:100%`; never `100vh` / `100dvh` / `mobile-safe-layout`)
   - Keycaps and bottom row: `ime-pad-chrome` (space / enter / delete / switch match letter-row height — not page buttons)
   - Multi-finger: `ime-pad-keys`
   - Chinese compose: `ime-pinyin` (do not ship a word list)
5. The skeleton is the keyboard strip: `html,body,#pad { height:100%; overflow:hidden }` + letter rows + bottom action keys; `setHeight` matches the drawn strip (typically 220–320). Hide the settings page when `status().surface === 'keyboard'`.
6. Collect feedback only after `check_preview` passes.
