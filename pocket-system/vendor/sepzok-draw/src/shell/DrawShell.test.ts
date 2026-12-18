import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const src = readFileSync(new URL('./DrawShell.tsx', import.meta.url), 'utf8')
const aiBar = readFileSync(new URL('./AiBar.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../styles/app.css', import.meta.url), 'utf8')
const loop = readFileSync(new URL('../agent/loop.ts', import.meta.url), 'utf8')
const presets = readFileSync(new URL('../doc/presets.ts', import.meta.url), 'utf8')

describe('DrawShell chrome', () => {
  it('keeps the work top bar to library, title, more, and deliver', () => {
    assert.match(src, /className="draw-top"/)
    assert.match(src, /className="draw-top-end"/)
    assert.match(src, />\s*更多\s*</)
    assert.match(src, /className="export-btn"/)
    assert.match(src, /host\.onDeliver \? '交回' : '导出'/)
    const top = src.slice(src.lastIndexOf('<header className="draw-top">'), src.lastIndexOf('</header>'))
    assert.match(top, /画素材/)
    assert.match(top, />画稿</)
    assert.match(top, />\s*分享\s*</)
    assert.match(top, />\s*保存\s*</)
    assert.doesNotMatch(top, /aria-label="关闭"/)
    assert.doesNotMatch(top, />\s*离开\s*</)
    assert.doesNotMatch(top, />\s*返回\s*</)
  })

  it('does not persist a host-opened doc onto the last library work', () => {
    assert.match(src, /const \[workId, setWorkId\]/)
    assert.match(src, /surface !== 'work' \|\| !workId/)
    assert.match(src, /workId \|\| \(host\.initialDoc \? importHostDoc/)
    assert.doesNotMatch(src, /const id = loadWorksIndex\(\)\.activeId/)
  })

  it('opens a draft library instead of a 3+1 tab bar', () => {
    const lib = readFileSync(new URL('./LibraryPage.tsx', import.meta.url), 'utf8')
    assert.match(lib, />画稿</)
    assert.match(lib, /新建画稿/)
    assert.match(src, /leaveWork/)
    assert.doesNotMatch(lib, /bottom-nav/)
    assert.doesNotMatch(lib, /游戏库/)
    assert.doesNotMatch(lib, /版本/)
    assert.match(css, /\.works-body/)
    assert.match(
      css,
      /\.works-back\s*\{[^}]*min-height:\s*44px[^}]*border:\s*1px solid var\(--draw-line\)[^}]*background:\s*var\(--draw-panel\)/s,
    )
    assert.doesNotMatch(css, /\.works-back\s*\{[^}]*border:\s*0/s)
    assert.doesNotMatch(css, /\.nav-plus/)
  })

  it('splits preview, object chrome, object stack, and action bar', () => {
    assert.match(src, /className="draw-stage"/)
    assert.match(src, /className="draw-objbar"/)
    assert.match(src, /className="draw-object"/)
    assert.match(src, /className="draw-clips"/)
    assert.match(src, /<ActionBar/)
    assert.match(css, /grid-template-rows:\s*auto minmax\(0,\s*1fr\) auto minmax\(0,\s*1\.15fr\) auto/)
    assert.match(css, /\.act\s*\{[^}]*flex:\s*0 0 52px/s)
    assert.match(css, /\.actbar-back/)
  })

  it('opens short tools as an overlay and medium tools in the lower object pane', () => {
    assert.match(src, /function objectDepth/)
    assert.match(src, /drawer === 'shape'/)
    assert.match(src, /drawer === 'brush'/)
    assert.match(src, /label="流量"/)
    assert.match(src, /label="间距"/)
    assert.match(src, /label="湿混"/)
    assert.match(src, /applyPreset/)
    assert.match(src, /BRUSH_PRESETS/)
    assert.match(presets, /硬圆/)
    assert.match(presets, /像素/)
    assert.match(presets, /油画/)
    assert.match(src, /drawer === 'layers'/)
    assert.match(src, /label="对话"/)
    assert.match(src, /label="画笔"/)
    assert.match(src, /label="橡皮擦"/)
    assert.match(src, /label="填充"/)
    assert.match(src, /label="选择"/)
    assert.match(src, /label="形状"/)
    assert.doesNotMatch(src, /label="笔"/)
    assert.doesNotMatch(src, /label="擦"/)
    assert.doesNotMatch(src, /label="填"/)
    assert.doesNotMatch(src, /label="选"/)
    assert.doesNotMatch(src, /label="形"/)
    assert.match(src, /backToL1/)
    assert.doesNotMatch(src, />\s*离开\s*</)
    assert.doesNotMatch(src, /draw-swatch-tool/)
    assert.match(css, /\.draw-clips[\s\S]*overflow-y:\s*auto/)
    assert.match(css, /\.draw-stage[\s\S]*#3a3a3a/)
    assert.doesNotMatch(css, /\.actbar[\s\S]{0,180}--ime-bottom/)
  })

  it('selects a clip without jumping into L2', () => {
    assert.match(src, /openDrawer\('layers'\)/)
    assert.match(src, /setSelection\(doc, \{ layerId: layer.id \}\)/)
    assert.doesNotMatch(
      src,
      /setDoc\(setSelection\(doc, \{ layerId: layer.id \}\)\)\s*;\s*setDrawer\('layers'\)/,
    )
  })
})

describe('Draw AI compose', () => {
  it('uses one input and no 快捷 / 问 AI chips', () => {
    assert.doesNotMatch(aiBar, /快捷/)
    assert.doesNotMatch(aiBar, /问 AI/)
    assert.match(aiBar, /mode: 'auto'/)
    assert.match(aiBar, /说说要改什么/)
    assert.match(aiBar, /再试一次/)
    assert.match(aiBar, /继续/)
    assert.match(aiBar, /lastUserText/)
    assert.match(aiBar, /resumeUserText/)
    assert.match(aiBar, /附图/)
    assert.match(aiBar, /助手/)
    assert.match(aiBar, /正在改…/)
    assert.match(aiBar, /bubble-meta/)
    assert.match(aiBar, /row\.at \?/)
    assert.match(aiBar, /PREVIEW_MAX = 280/)
    assert.doesNotMatch(aiBar, /e\.kind === 'tool'/)
    assert.doesNotMatch(aiBar, /参考模式/)
    assert.match(src, /sheetOpen/)
    assert.match(src, /drawer === 'chat'\) return 'full'/)
    assert.match(css, /\.draw-shell\[data-depth='full'\] \.draw-clips\s*\{\s*display:\s*none/)
  })

  it('sends visible history into runAgent', () => {
    assert.match(aiBar, /visibleHistory/)
    assert.match(loop, /history\?: AgentHistoryTurn/)
    assert.match(loop, /historyMessages/)
    assert.match(loop, /resolveMode/)
  })
})
