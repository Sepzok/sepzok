import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";var t;function n(){return(n=e((()=>{t=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="color-scheme" content="light" />
  <meta name="theme-color" content="#f6efe8" />
  <title>一颗番茄</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <header class="mast">
      <div>
        <p class="kicker">Pomodoro Paper</p>
        <h1 class="brand">一颗番茄</h1>
        <p class="tagline">专注一轮 · 休息一轮 · 今日颗数</p>
      </div>
      <p class="stat" id="today-stat">今日 0 颗</p>
    </header>

    <section class="dial" aria-labelledby="phase-label">
      <p class="phase" id="phase-label">专注</p>
      <p class="clock" id="clock">25:00</p>
      <div class="ring" aria-hidden="true">
        <div class="ring-fill" id="ring-fill"></div>
      </div>
      <p class="hint" id="hint">按下开始，这一轮只做一件事。</p>
    </section>

    <div class="actions">
      <button type="button" class="btn btn-primary btn-block" id="btn-toggle">开始</button>
      <button type="button" class="btn btn-ghost btn-block" id="btn-reset">这一轮重来</button>
    </div>

    <section class="panel">
      <div class="section-head">
        <h2 class="section-label">时长</h2>
        <p class="hint">分钟</p>
      </div>
      <div class="len-row">
        <div class="len">
          <p class="field-label" id="focus-label">专注</p>
          <div class="stepper" role="group" aria-labelledby="focus-label">
            <button type="button" class="step-btn" id="focus-minus" aria-label="减少专注">−</button>
            <span class="step-val" id="focus-val">25</span>
            <button type="button" class="step-btn" id="focus-plus" aria-label="增加专注">+</button>
          </div>
        </div>
        <div class="len">
          <p class="field-label" id="break-label">休息</p>
          <div class="stepper" role="group" aria-labelledby="break-label">
            <button type="button" class="step-btn" id="break-minus" aria-label="减少休息">−</button>
            <span class="step-val" id="break-val">5</span>
            <button type="button" class="step-btn" id="break-plus" aria-label="增加休息">+</button>
          </div>
        </div>
      </div>
    </section>
    <footer class="colophon">一颗番茄 · pocket-focus-timer-* · 离线可用</footer>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`})))()}n();export{t as default};