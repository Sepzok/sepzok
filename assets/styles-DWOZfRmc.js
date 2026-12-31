import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";var t;function n(){return(n=e((()=>{t=`/* Hallmark · pre-emit critique: P5 H5 E5 S4 R5 V5
 * theme: Pomodoro Paper · warm pulp + tomato wedge · genre: editorial / tool
 */
:root {
  --color-paper: oklch(96% 0.02 70);
  --color-paper-2: oklch(93% 0.03 55);
  --color-ink: oklch(27% 0.04 30);
  --color-muted: oklch(48% 0.03 40);
  --color-line: oklch(86% 0.03 70);
  --color-accent: oklch(52% 0.16 30);
  --color-accent-ink: oklch(99% 0.01 80);
  --color-rest: oklch(52% 0.08 160);
  --color-surface: oklch(99% 0.01 80);
  --color-shadow: oklch(27% 0.04 30 / 0.1);
  --font-display: "Iowan Old Style", "Palatino Linotype", "Songti SC", serif;
  --font-body: "PingFang SC", "Hiragino Sans GB", sans-serif;
  --touch: 44px; --vvh: 100dvh; --radius-md: 14px; --radius-lg: 24px;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0; min-height: 100%; overflow-x: clip; font-family: var(--font-body); color: var(--color-ink);
  background:
    radial-gradient(420px 220px at 0% 0%, oklch(90% 0.06 30), transparent 60%),
    linear-gradient(165deg, var(--color-paper), var(--color-paper-2));
  -webkit-tap-highlight-color: transparent;
}
button { font: inherit; color: inherit; appearance: none; -webkit-appearance: none; border: 0; background: none; cursor: pointer; padding: 0; }
.app {
  min-height: var(--vvh); max-width: 440px; margin: 0 auto;
  padding: calc(16px + var(--safe-t, env(safe-area-inset-top, 0px))) 16px calc(24px + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; gap: 16px;
}
.toast {
  position: fixed; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%); z-index: 40; min-height: var(--touch); padding: 12px 18px;
  border-radius: 999px; background: var(--color-ink); color: #fff; opacity: 0; pointer-events: none; transition: opacity .2s;
}
.toast.is-on { opacity: 1; }
.mast { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: start; }
.kicker { margin: 0; font-size: .75rem; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--color-accent); }
.brand { margin: 4px 0 0; font-family: var(--font-display); font-style: normal; font-weight: 700; font-size: clamp(1.6rem, 6vw, 2rem); }
.tagline { margin: 6px 0 0; color: var(--color-muted); font-size: .9rem; }
.stat {
  margin: 0; min-width: 88px; padding: 10px 12px; border-radius: var(--radius-md);
  background: var(--color-surface); border: 1px solid var(--color-line); font-weight: 750; text-align: center;
}
.dial {
  position: relative; padding: 28px 16px 20px; border-radius: var(--radius-lg);
  background: var(--color-surface); border: 1px solid var(--color-line); box-shadow: 0 16px 36px var(--color-shadow);
  text-align: center; overflow: hidden;
}
.dial[data-phase="break"] { box-shadow: 0 16px 36px oklch(52% 0.08 160 / 0.12); }
.phase { margin: 0; font-size: .85rem; font-weight: 800; letter-spacing: .12em; color: var(--color-accent); }
.dial[data-phase="break"] .phase { color: var(--color-rest); }
.clock {
  margin: 8px 0 0; font-family: var(--font-display); font-style: normal; font-weight: 700;
  font-size: clamp(3.2rem, 16vw, 4.4rem); letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums;
}
.ring { height: 8px; margin: 18px 8px 0; border-radius: 999px; background: var(--color-line); overflow: hidden; }
.ring-fill { height: 100%; width: 0%; background: var(--color-accent); transition: width .2s linear; }
.dial[data-phase="break"] .ring-fill { background: var(--color-rest); }
.hint { margin: 14px 0 0; color: var(--color-muted); font-size: .9rem; }
.actions { display: flex; flex-direction: column; gap: 10px; }
.panel { padding: 16px; border-radius: var(--radius-lg); background: var(--color-surface); border: 1px solid var(--color-line); }
.section-head { display: grid; grid-template-columns: 1fr auto; align-items: baseline; }
.section-label { margin: 0; font-size: .92rem; font-weight: 750; }
.len-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
.field-label { margin: 0 0 8px; font-size: .85rem; font-weight: 650; color: var(--color-muted); }
.stepper { display: grid; grid-template-columns: var(--touch) 1fr var(--touch); align-items: center; gap: 4px; }
.step-btn { width: var(--touch); height: var(--touch); border-radius: 12px; border: 1px solid var(--color-line); font-size: 1.3rem; background: var(--color-paper); }
.step-val { text-align: center; font-family: var(--font-display); font-size: 1.4rem; font-weight: 700; }
.btn {
  min-height: var(--touch); padding: 0 16px; border-radius: var(--radius-md); font-weight: 750;
  display: inline-flex; align-items: center; justify-content: center;
}
.btn:active { transform: scale(0.98); }
.btn-primary { background: var(--color-accent); color: var(--color-accent-ink); }
.btn-ghost { background: var(--color-surface); border: 1px solid var(--color-line); }
.btn-block { width: 100%; }
.colophon { margin: 0; text-align: center; color: var(--color-muted); font-size: .75rem; }
[hidden] { display: none !important; }
.sheet[hidden], .scrim[hidden], .toast[hidden], [hidden] { display: none !important; }
`})))()}n();export{t as default};