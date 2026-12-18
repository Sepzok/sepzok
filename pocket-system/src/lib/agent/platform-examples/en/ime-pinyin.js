/**
 * Sepzok platform example: host pinyin for a claimed keyboard
 * Source of truth for Agent tool read_platform_example id=ime-pinyin
 * Runtime bridge: src/lib/runtime/imeBridge.ts → sepzok.ime.pinyin
 *
 * Host plugin ime-pinyin provides ime.pinyin (requires speech-ime).
 * Same compose as the built-in QWERTY: joins words (woaini → 我爱你) and
 * tolerates one adjacent-key typo. Do not bundle a word list, pinyin table,
 * fuzzy matcher, or local compose state. Draw keys + the returned row.
 * Key taps: read_platform_example id=ime-pad-keys (one click per finger on down).
 * Password/PIN: field().secret — refuse. Desktop / preview: status().available === false.
 * On the web you only type inside Sepzok — it cannot be the phone keyboard.
 * Do not probe the native host object.
 */
function requirePinyin() {
  if (!sepzok || !sepzok.ime || !sepzok.ime.pinyin) {
    throw new Error('sepzok.ime.pinyin is not available here')
  }
}

async function typePinyinLetter(letter) {
  requirePinyin()
  var field = await sepzok.ime.field()
  if (field.secret) throw new Error('Password fields are not available to light apps')
  return sepzok.ime.pinyin.type({ letter: String(letter || '') })
}

async function deletePinyinOrField() {
  requirePinyin()
  return sepzok.ime.pinyin.delete()
}

async function pickPinyinCandidate(index) {
  requirePinyin()
  return sepzok.ime.pinyin.pick({ index: index || 0 })
}

/** Space / confirm while composing: first candidate or raw pinyin. */
async function finishPinyin() {
  requirePinyin()
  return sepzok.ime.pinyin.finish()
}

function renderPinyinBar(state, mount) {
  var list = (state && state.candidates) || []
  mount.textContent = ''
  for (var i = 0; i < list.length; i++) {
    var btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = list[i].word
    btn.setAttribute('data-index', String(i))
    btn.addEventListener('click', function () {
      void pickPinyinCandidate(Number(this.getAttribute('data-index')))
    })
    mount.appendChild(btn)
  }
}

void typePinyinLetter
void deletePinyinOrField
void pickPinyinCandidate
void finishPinyin
void renderPinyinBar
