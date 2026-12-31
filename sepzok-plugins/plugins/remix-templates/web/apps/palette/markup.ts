import type { T } from '../../base.ts'

export const markup = (t: T) => String.raw`
<main class="inPreview">
<header>
<h1><svg viewBox="0 0 34 34" aria-hidden="true"><g transform="rotate(-12 17 17)"><rect x="4" y="4" width="12" height="27" rx="6" fill="#ff6338"/><rect x="4" y="4" width="12" height="27" rx="6" fill="#ffb854" transform="rotate(44 10 25)"/><rect x="4" y="4" width="12" height="27" rx="6" fill="#6356f7" transform="rotate(88 10 25)"/><circle cx="10" cy="25" r="2.15" fill="white"/></g></svg>${t('灵感配色', 'Palette')}</h1>
<div class="flex"><button id="undo" class="icon" aria-label="${t('撤销', 'Undo')}" data-ico="undo"></button><button id="redo" class="icon" aria-label="${t('重做', 'Redo')}" data-ico="redo"></button><button id="library" data-ico="folder" aria-label="${t('收藏夹', 'Library')}">${t('收藏夹', 'Library')}</button></div>
</header>
<div id="strip"></div><div id="codes"></div>
<nav aria-label="${t('配色工具', 'Palette tools')}">
<button data-panel="tune" data-ico="tune" aria-pressed="false">${t('调色', 'Edit')}</button>
<button data-panel="photoPanel" data-ico="photo">${t('取色', 'Pick')}</button>
<button data-panel="contrast" data-ico="contrast">${t('对比度', 'Contrast')}</button>
<button data-panel="blend" data-ico="blend">${t('渐变', 'Blend')}</button>
<button data-panel="preview" data-ico="layout" aria-pressed="true">${t('预览', 'Preview')}</button>
</nav>
<section id="tune" hidden>
<div class="valueRow"><span id="dot"></span><input id="hex" aria-label="${t('当前色值', 'Current color')}" maxlength="7" spellcheck="false"><button class="icon" id="copy" data-ico="copy" aria-label="${t('复制当前色值', 'Copy current color')}"></button><button id="import" data-ico="enter" class="soft">${t('导入色值', 'Import')}</button><button id="manage" data-ico="more" aria-label="${t('增减颜色和排序', 'Add, remove or reorder colors')}" title="${t('增减颜色和排序', 'Add, remove or reorder colors')}"></button></div>
<div id="sv" tabindex="0" aria-label="${t('左右调整饱和度，上下调整明度', 'Horizontal saturation, vertical brightness')}"><div id="knob"></div></div>
<div id="rail" tabindex="0" role="slider" aria-label="${t('色相', 'Hue')}" aria-valuemin="0" aria-valuemax="360"><div id="hue"><div id="hueKnob"></div></div></div>
<div id="components">
<label><select id="mode" aria-label="${t('颜色格式', 'Color space')}"><option>RGB</option><option>HSL</option><option>HSV</option></select><svg viewBox="0 0 20 20"><path d="m5 8 5 5 5-5"/></svg></label>
<label class="field"><span>R</span><input id="v0" inputmode="decimal" autocomplete="off"></label>
<label class="field"><span>G</span><input id="v1" inputmode="decimal" autocomplete="off"></label>
<label class="field"><span>B</span><input id="v2" inputmode="decimal" autocomplete="off"></label>
</div>
</section>
<section id="photoPanel" hidden>
<button id="droparea" data-ico="photo"><b>${t('从图片取色', 'Pick colors from a photo')}</b><small>${t('选择、拖入或粘贴图片，仅在本机处理', 'Choose, drop or paste a photo. It stays on your device.')}</small></button>
<input id="file" type="file" accept="image/*">
<div id="photoWrap" hidden><img id="photo" alt="${t('取色图片', 'Source image')}" draggable="false"><div id="aim"></div><canvas id="zoom" width="160" height="160" hidden></canvas></div>
<div class="between" id="sampling" hidden><button id="pixel" aria-label="${t('复制取样颜色', 'Copy sample')}"><i></i><span></span></button><button id="replace" data-ico="photo">${t('换图', 'Change')}</button></div>
<div class="choices" id="dominants" hidden></div>
<div class="tools" id="photoActions" hidden><button class="outline" id="pick">${t('替换选中色', 'Use sample')}</button><button class="dark" id="adopt">${t('整组取色', 'Use palette')}</button></div>
</section>
<section id="contrast" hidden>
<div id="pair"><button id="fg"><i></i>${t('文字', 'Text')}<b></b></button><button id="flip" data-ico="swap" aria-label="${t('交换前景色与背景色', 'Swap colors')}"></button><button id="bg"><i></i>${t('背景', 'Base')}<b></b></button></div>
<div id="sample"><strong>${t('Aa 字样预览', 'Aa Preview')}</strong><input id="previewText" aria-label="${t('输入试读文字', 'Sample text')}" maxlength="28" placeholder="${t('点这里试试你的文字', 'Try your own text')}"></div>
<div class="between"><span id="ratio"></span><span id="rating"></span></div>
<div class="between"><div id="hintGrade"><span class="hint">${t('正文 AA ≥ 4.5:1　AAA ≥ 7:1', 'AA ≥ 4.5:1 · AAA ≥ 7:1')}</span><span class="hint">${t('大字 AA ≥ 3:1', 'Large AA ≥ 3:1')}</span></div><button class="soft" id="fix">${t('调整文字色', 'Adjust text')}</button></div>
</section>
<section id="blend" hidden>
<div id="blendView"></div>
<div id="splitHead"><small>${t('点色块选择渐变色', 'Tap colors to add stops')}</small><button id="reverse" data-ico="swap">${t('反转方向', 'Reverse')}</button></div>
<div class="between"><label for="angle">${t('角度', 'Angle')}</label><input id="angle" type="range" min="0" max="360" value="120"><span id="deg"></span></div>
<div class="tools"><button class="outline" id="gradientPNG" data-ico="download">${t('保存图片', 'Save PNG')}</button><button class="dark" id="gradientCSS" data-ico="copy">${t('复制 CSS', 'Copy CSS')}</button></div>
</section>
<section id="preview">
<div class="between">
<button id="overviewBtn" aria-label="${t('查看全部场景', 'All layouts')}" data-ico="grid"><span id="sceneName"></span><svg viewBox="0 0 24 24"><path d="m5 9 7 7 7-7"/></svg></button>
<div class="flex sceneSteps"><button id="prevScene" data-ico="left" aria-label="${t('上一场景', 'Previous layout')}"></button><span id="sceneN"></span><button id="nextScene" data-ico="right" aria-label="${t('下一场景', 'Next layout')}"></button><button id="openFull" aria-label="${t('放大', 'Zoom')}" data-ico="expand"></button></div>
</div>
<button id="big"><canvas id="example"></canvas></button>
<div class="flex" id="sceneActions"><button data-ico="tune" id="assign">${t('分配颜色', 'Roles')}</button><button id="editWords" data-ico="pen">${t('改文案', 'Edit text')}</button><button id="saveScene" data-ico="download">${t('存图片', 'Save PNG')}</button></div>
</section>
<footer>
<div class="split"><button id="shuffle" data-ico="shuffle"><b>${t('换一组', 'Shuffle')}</b></button><button id="rule" aria-label="${t('配色规则', 'Harmony')}" data-ico="down"></button></div>
<button id="save" data-ico="heart"><span>${t('收藏', 'Save')}</span></button><button id="export" data-ico="export">${t('导出', 'Export')}</button>
</footer>
</main>
<dialog id="detail" aria-labelledby="detailName">
<div class="between"><button data-ico="close" class="icon" id="bigClose" aria-label="${t('关闭大图', 'Close preview')}"></button><h3 id="detailName"></h3><button class="icon" id="bigSave" data-ico="download" aria-label="${t('保存图片', 'Save PNG')}"></button></div>
<div id="detailView"><canvas id="detailCanvas"></canvas></div>
<div class="between"><button data-ico="left" id="bigPrev">${t('上一张', 'Previous')}</button><button id="magnify">${t('放大', 'Zoom')}</button><button id="bigNext">${t('下一张', 'Next')}<svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div>
</dialog>
<div id="veil" hidden><aside role="dialog" aria-modal="true" aria-labelledby="heading"><div class="sheetHead"><h2 id="heading"></h2><button id="close" class="icon" data-ico="close" aria-label="${t('关闭', 'Close')}"></button></div><div id="body"></div></aside></div>
<div id="toast" role="status"></div>
`
