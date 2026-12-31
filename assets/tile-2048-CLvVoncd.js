import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";var t;function n(){return(n=e((()=>{t=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="color-scheme" content="light" />
  <meta name="theme-color" content="#f3ead8" />
  <title>2048</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <header class="mast">
      <div>
        <p class="kicker">Sandstone</p>
        <h1 class="brand">2048</h1>
        <p class="tagline">滑动合成 · 本地最高分</p>
      </div>
      <div class="scores">
        <p class="score-box">分 <strong id="score">0</strong></p>
        <p class="score-box">最高 <strong id="best">0</strong></p>
      </div>
    </header>
    <div class="board" id="board" aria-label="棋盘" role="grid"></div>
    <p class="hint" id="status">滑动或用方向键</p>
    <div class="toolbar">
      <button type="button" class="btn btn-primary" id="btn-new">新局</button>
    </div>
    <footer class="colophon">2048 · pocket-tile-2048-* · 离线</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`})))()}n();export{t as default};