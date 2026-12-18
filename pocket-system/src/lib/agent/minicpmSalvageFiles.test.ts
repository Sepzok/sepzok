import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { OFFICIAL_HARNESS_IDS } from './harnessPacks/types.ts'
import {
  applyMinicpm2bChatSalvage,
  extractMinicpmSalvageFiles,
  planMinicpmSalvageApply,
  shouldSalvageMinicpmChat,
} from './minicpmSalvageFiles.ts'
import { getOfficialHarnessPack } from './harnessPacks/official.ts'
import { createWorkspace } from './tools/workspace.ts'
import { EMPTY_STARTER_ATTR } from '../studio/emptyStarter.ts'

const FEEDBACK_DUMP = `首先更新 index.html：
\`\`\`html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>无感倒数</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <h1>无感倒数</h1>
  <button id="startBtn">开始倒数</button>
  <button id="resetBtn">重置</button>
  <p id="countdown">00:00</p>
  <script type="module" src="./main.js"></script>
</body>
</html>
\`\`\`

然后创建 styles.css：
\`\`\`css
:root { --primary: #4caf50; --bg: #fff; }
body { font-family: sans-serif; background: var(--bg); }
button { background: var(--primary); color: #fff; }
\`\`\`

接下来创建 main.js：
\`\`\`javascript
function startCountdown() {
  const el = document.getElementById('countdown')
  let left = 60
  const tick = () => {
    const m = String(Math.floor(left / 60)).padStart(2, '0')
    const s = String(left % 60).padStart(2, '0')
    if (el) el.textContent = m + ':' + s
    if (left <= 0) return
    left -= 1
    setTimeout(tick, 1000)
  }
  tick()
}
document.getElementById('startBtn')?.addEventListener('click', startCountdown)
\`\`\`
`

describe('minicpmSalvageFiles', () => {
  it('uses the nearest filename label when an earlier fence name is still in the window', () => {
    const files = extractMinicpmSalvageFiles(FEEDBACK_DUMP)
    assert.match(files['index.html'] || '', /无感倒数/)
    assert.match(files['styles.css'] || '', /--primary/)
    assert.doesNotMatch(files['styles.css'] || '', /startCountdown/)
    assert.match(files['main.js'] || '', /startCountdown/)
  })

  it('extracts the three named files from the online dump', () => {
    const files = extractMinicpmSalvageFiles(FEEDBACK_DUMP)
    assert.match(files['index.html'] || '', /无感倒数/)
    assert.match(files['styles.css'] || '', /--primary/)
    assert.match(files['main.js'] || '', /startCountdown/)
  })

  it('prefers fence language over sibling names left in the previous HTML', () => {
    const dump = `\`\`\`html
<!doctype html>
<link rel="stylesheet" href="./styles.css" />
<script src="./main.js"></script>
\`\`\`
\`\`\`css
#startBtn{background:#16a34a}
\`\`\`
\`\`\`javascript
void 0
\`\`\`
`
    const files = extractMinicpmSalvageFiles(dump)
    assert.match(files['styles.css'] || '', /#16a34a/)
    assert.equal(files['main.js'], 'void 0')
    const planned = planMinicpmSalvageApply(files, {})
    assert.ok(planned?.['styles.css'])
    assert.ok(planned?.['main.js'])
  })

  it('applies all three when HTML links siblings', () => {
    const planned = planMinicpmSalvageApply(
      extractMinicpmSalvageFiles(FEEDBACK_DUMP),
      {},
    )
    assert.ok(planned)
    assert.equal(Object.keys(planned!).sort().join(','), 'index.html,main.js,styles.css')
  })

  it('applies nothing when HTML links siblings but CSS/JS fences are missing', () => {
    const dump = `先写 index.html：
\`\`\`html
<link rel="stylesheet" href="./styles.css" />
<script src="./main.js"></script>
\`\`\`
`
    assert.equal(
      planMinicpmSalvageApply(extractMinicpmSalvageFiles(dump), {}),
      null,
    )
  })

  it('skips an unclosed CSS fence', () => {
    const dump = `${FEEDBACK_DUMP.split('然后创建 styles.css')[0]}然后创建 styles.css：
\`\`\`css
:root { --primary: #4caf50;
`
    const files = extractMinicpmSalvageFiles(dump)
    assert.equal(files['styles.css'], undefined)
    assert.equal(
      planMinicpmSalvageApply(files, {}),
      null,
    )
  })

  it('applies sibling CSS/JS onto existing non-starter HTML', () => {
    const html = `<!doctype html><link rel="stylesheet" href="./styles.css" /><h1>无感倒数</h1><script src="./main.js"></script>`
    const dump = `然后创建 styles.css：
\`\`\`css
:root { --primary: #4caf50; }
\`\`\`
接下来创建 main.js：
\`\`\`javascript
function startCountdown() {}
\`\`\`
`
    const planned = planMinicpmSalvageApply(
      extractMinicpmSalvageFiles(dump),
      { 'index.html': html },
    )
    assert.ok(planned)
    assert.equal(planned!['index.html'], undefined)
    assert.match(planned!['styles.css'] || '', /--primary/)
    assert.match(planned!['main.js'] || '', /startCountdown/)
  })

  it('does not apply siblings onto an empty starter', () => {
    const starter = `<main id="app" ${EMPTY_STARTER_ATTR}><h1>未命名应用</h1><p>开始写吧</p></main>`
    const dump = `\`\`\`css
body { color: red; }
\`\`\`
\`\`\`javascript
console.log(1)
\`\`\`
`
    assert.equal(
      planMinicpmSalvageApply(extractMinicpmSalvageFiles(dump), {
        'index.html': starter,
        'main.js': "console.log('Sepzok app ready')",
      }),
      null,
    )
  })

  it('extracts the live 2B tag-stripped write_file dump', () => {
    const dump = ` name="write_file"> name="path">index.html name="content"><![CDATA[<!doctype html>
<html lang="zh-CN"><body><button>开始</button></body></html>
]]>
 name="write_file"> name="path">styles.css name="content"><![CDATA[#startBtn{background:#16a34a}
]]>
 name="write_file"> name="path">main.js name="content"><![CDATA[void 0
]]>`
    const files = extractMinicpmSalvageFiles(dump)
    assert.match(files['index.html'] || '', /开始/)
    assert.match(files['styles.css'] || '', /#16a34a/)
    assert.match(files['main.js'] || '', /void 0/)
  })

  it('extracts a labeled CSS follow-up without fences', () => {
    const planned = planMinicpmSalvageApply(
      extractMinicpmSalvageFiles('styles.css：\n#startBtn{background:#16a34a}\n'),
      {
        'index.html':
          '<!doctype html><link rel="stylesheet" href="./styles.css"><button id="startBtn">开始</button><script src="./main.js"></script>',
        'styles.css': '#startBtn{background:#2563eb}',
        'main.js': 'void 0',
      },
    )
    assert.equal(planned?.['index.html'], undefined)
    assert.match(planned?.['styles.css'] || '', /#16a34a/)
  })

  it('does not take unlabeled HTML examples', () => {
    const files = extractMinicpmSalvageFiles(
      '比如可以写成 <!doctype html><html><body><p>举例</p></body></html>',
    )
    assert.equal(files['index.html'], undefined)
  })

  it('salvages a suite pack only when that pack asks for it', () => {
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.suite), undefined)
    assert.equal(
      getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.standalone),
      undefined,
    )
    assert.equal(
      shouldSalvageMinicpmChat({
        id: OFFICIAL_HARNESS_IDS.suite,
        loop: { salvageChatFiles: true },
      }),
      true,
    )
    assert.equal(
      shouldSalvageMinicpmChat({
        id: OFFICIAL_HARNESS_IDS.suite,
        loop: { salvageChatFiles: false },
      }),
      false,
    )
    assert.equal(
      shouldSalvageMinicpmChat({
        id: OFFICIAL_HARNESS_IDS.app,
        loop: { salvageChatFiles: true },
      }),
      false,
    )
  })

  it('writes files onto a workspace', () => {
    const workspace = createWorkspace(
      { 'index.html': '<p></p>' },
      { name: '未命名应用', description: '', entry: 'index.html' },
      { harnessPackId: OFFICIAL_HARNESS_IDS.suite },
    )
    const applied = applyMinicpm2bChatSalvage(FEEDBACK_DUMP, workspace)
    assert.deepEqual(applied?.paths.slice().sort(), [
      'index.html',
      'main.js',
      'styles.css',
    ])
    assert.match(workspace.files['styles.css'] || '', /--primary/)
    assert.equal(workspace.mutatedThisRun, true)
    assert.equal(workspace.lastPreviewCheckOk, false)
  })
})
