import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";var t;function n(){return(n=e((()=>{t=`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Voice Ledger</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
<main>
  <header>
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <rect width="32" height="32" rx="10" fill="#124c41"/>
      <path d="M7 15v3m4-7v10m5-15v20m5-14v8m4-5v2" fill="none" stroke="#d9fa87" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
    <h1 id="name"></h1><button id="language"></button>
  </header>
  <section class="summary">
    <div class="bar"><span id="today"></span><time id="date"></time></div>
    <strong id="total"></strong>
    <svg class="wave" viewBox="0 0 110 76" aria-hidden="true">
      <path d="M5 33v10m10-15v20m10-27v34m10-41v48m10-36v24m10-17v10m10-25v40M75 6v64m10-44v24m10-20v16m10-12v8" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>
    </svg>
  </section>
  <section class="entry">
    <div class="bar"><label for="line" id="prompt"></label><button id="sample"></button></div>
    <textarea id="line" rows="2" autocomplete="off" spellcheck="false"></textarea>
    <button id="speak" hidden>
      <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" aria-hidden="true">
        <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 0v4m-3 0h6"/>
      </svg>
      <span id="voice"></span>
    </button>
    <button id="cancelInput" hidden></button>
    <p role="status" id="status"></p>
    <div id="review" hidden>
      <div class="bar" id="reviewHead">
        <h2 id="check"></h2>
        <button id="read" hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 9h4l5-4v14l-5-4H3zM16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>
          </svg>
          <span id="readLabel"></span>
        </button>
      </div>
      <p id="readStatus" role="status"></p>
      <div id="draft"></div>
      <button id="save"></button>
    </div>
  </section>
  <section>
    <div class="bar"><h2 id="history"></h2><button id="undo" hidden></button></div>
    <div id="savedRead"></div>
    <ul id="items"></ul>
    <button id="more" hidden></button>
  </section>
</main>
<script src="./main.js"><\/script>
</body>
</html>
`})))()}n();export{t as default};