/**
 * Sepzok platform example: IME action keys match letter-key chrome
 * Source of truth for Agent tool read_platform_example id=ime-pad-chrome
 *
 * Space / enter / delete / switch sit on the last row, same height and
 * radius as letter keys — not oversized page buttons.
 * Do not copy Sepzok Dictation hold + ghost buttons for a key pad.
 * Slot: ime-pad-fit. Taps: ime-pad-keys. Bridge: speech-ime.
 * Workflow: read_agent_workflow id=ime-keyboard-skeleton.
 */
function padChromeCss() {
  return [
    '.keys{display:flex;flex-direction:column;flex:1;gap:6px;padding:6px;min-height:0}',
    '.row{display:flex;flex:1;gap:6px;min-height:0}',
    '.key{flex:1;height:100%;min-height:0;margin:0;padding:0;border:0;border-radius:8px;font:600 15px/1 system-ui;background:#ece6dc;color:#3a342c}',
    '.key-special{background:#ddd6cb}',
    '.key-enter{background:#c96a3c;color:#fff8f2}',
    '.key-wide{flex:3.2}',
  ].join('')
}

function letterRowHtml(letters) {
  return (
    '<div class="row">' +
    String(letters || '')
      .split('')
      .map(function (ch) {
        return '<button type="button" class="key" data-ime-key="' + ch + '">' + ch + '</button>'
      })
      .join('') +
    '</div>'
  )
}

function actionRowHtml() {
  return [
    '<div class="row">',
    '<button type="button" class="key key-special" data-ime-key="switch">Switch</button>',
    '<button type="button" class="key key-special" data-ime-key="delete">Delete</button>',
    '<button type="button" class="key key-wide" data-ime-key="space">Space</button>',
    '<button type="button" class="key key-enter" data-ime-key="enter">Enter</button>',
    '</div>',
  ].join('')
}

void padChromeCss
void letterRowHtml
void actionRowHtml
