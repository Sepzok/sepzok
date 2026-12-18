/**
 * Sepzok platform example: multi-finger keys on a claimed keyboard
 * Source of truth for Agent tool read_platform_example id=ime-pad-keys
 * Runtime: src/lib/runtime/imePadPointers.ts (imeBridge + IME WebView shim)
 *
 * Keyboard surface turns each finger-down into one click. Draw keys as
 * <button>, [data-ime-key], or .key / .ime-key, then handle click.
 * Two thumbs both register. Hold-to-talk: data-ime-hold.
 * If window.__sepzokImePadPointers: click only. Else bind pointerId on down.
 * Slot height: read_platform_example id=ime-pad-fit (never 100vh / 100dvh).
 * Password/PIN: field().secret — refuse. Do not probe SepzokAndroid.
 */
function bindPadKeys(root) {
  root.addEventListener('click', function (ev) {
    var key = ev.target && ev.target.closest('[data-ime-key], .ime-key, .key, button')
    if (!key) return
    var letter = key.getAttribute('data-ime-key') || key.getAttribute('data-key') || ''
    if (!letter || !sepzok.ime) return
    void sepzok.ime.pinyin.type({ letter: letter })
  })
}

function markHoldToTalk(btn) {
  btn.setAttribute('data-ime-hold', '')
  btn.addEventListener('pointerdown', function (e) {
    e.preventDefault()
    btn.setPointerCapture(e.pointerId)
  })
}

/** Only when the host pad helper is missing (desktop preview). */
function bindPadKeysByPointer(root, onKey) {
  if (typeof window !== 'undefined' && window.__sepzokImePadPointers) return
  var pointers = Object.create(null)
  root.addEventListener('pointerdown', function (ev) {
    var key = ev.target && ev.target.closest('[data-ime-key], .ime-key, .key, button')
    if (!key || pointers[ev.pointerId]) return
    pointers[ev.pointerId] = key
    onKey(key.getAttribute('data-ime-key') || key.getAttribute('data-key') || '')
  })
  function up(ev) {
    delete pointers[ev.pointerId]
  }
  root.addEventListener('pointerup', up)
  root.addEventListener('pointercancel', up)
}

void bindPadKeys
void markHoldToTalk
void bindPadKeysByPointer
