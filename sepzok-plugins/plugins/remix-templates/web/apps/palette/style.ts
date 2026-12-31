import { responsive } from './responsive.ts'
import type { T } from '../../base.ts'

export const style = (t: T) => String.raw`
:root {
  font:
    15px/1.4 -apple-system,
    BlinkMacSystemFont,
    'PingFang SC',
    'Microsoft YaHei',
    sans-serif;
  color: #1a1b22;
  background: #e8eaf0;
  --ink: #1a1b22;
  --muted: #656876;
  --border: #e4e5eb;
  --soft: #f3f4f7;
  --mono: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  --gap: clamp(10px, 1.85vh, 19px);
  --btn: clamp(46px, 6.5vh, 58px);
  --edge: clamp(14px, 4.4vw, 23px);
  -webkit-tap-highlight-color: transparent;
}
* {
  box-sizing: border-box;
}
body,
h1,
h2,
h3,
p {
  margin: 0;
}
button,
input,
textarea,
select {
  font: inherit;
  border: 0;
  color: inherit;
  background: none;
  min-width: 0;
  padding: 0;
}
button,
select,
summary {
  cursor: pointer;
  touch-action: manipulation;
}
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-weight: 550;
  border-radius: 12px;
  white-space: nowrap;
  line-height: 1.2;
}
button:active:not(:disabled) {
  transform: scale(0.975);
}
button:disabled {
  opacity: 0.34;
  cursor: default;
}
button:focus-visible,
select:focus-visible,
input:focus-visible,
textarea:focus-visible,
[tabindex]:focus-visible {
  outline: 3px solid #9684ff;
  outline-offset: 2px;
}
svg {
  flex: none;
  display: block;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
[hidden] {
  display: none !important;
}
.flex,
.between,
header,
nav,
footer,
.field,
.sheetHead {
  display: flex;
  align-items: center;
  min-width: 0;
}
.flex {
  gap: 8px;
}
.between,
.sheetHead,
header {
  justify-content: space-between;
  gap: 8px;
}
.soft,
.dark,
.outline {
  padding: 0 14px;
  min-height: 44px;
}
.soft {
  background: var(--soft);
}
.outline {
  border: 1px solid var(--border);
}
.dark {
  background: var(--ink);
  color: white;
}
.icon {
  width: 40px;
  height: 42px;
  flex: none;
}
small,
.muted {
  color: var(--muted);
  font-size: 13px;
}
main {
  margin: auto;
  padding: env(safe-area-inset-top) var(--edge) max(15px, env(safe-area-inset-bottom));
  background: #fff;
  display: flex;
  flex-direction: column;
  width: min(100%, 540px);
  height: 100vh;
  height: 100dvh;
  min-height: 510px;
}
header {
  flex: none;
  height: clamp(57px, 8.2vh, 79px);
}
h1 {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 21px;
  letter-spacing: 0.015em;
  font-weight: 680;
  white-space: nowrap;
}
h1 svg {
  width: 31px;
  height: 31px;
  stroke: none;
}
header .flex {
  gap: 1px;
}
#library {
  margin-left: 12px;
  font-size: 14px;
}
header .icon svg {
  width: 22px;
  height: 22px;
}
#strip,
#codes {
  display: grid;
  grid-template-columns: repeat(var(--n), minmax(0, 1fr));
  flex: none;
}
#strip {
  height: clamp(112px, 19.7vh, 198px);
  border-radius: 18px;
  overflow: hidden;
  position: relative;
  isolation: isolate;
}
#strip:after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  border: 1px solid #1923360d;
  pointer-events: none;
}
.swatch {
  position: relative;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.paint {
  flex: 1;
  width: 100%;
  border-radius: 0;
  display: grid;
  place-items: center;
  position: relative;
}
.paint[aria-pressed='true']:after {
  content: '';
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 3px solid currentColor;
  box-shadow:
    0 1px 5px #0004,
    0 0 0 1px #0002,
    inset 0 0 0 1px #0001;
}
.paint:focus-visible,
.lock:focus-visible {
  outline-offset: -3px;
}
.lock {
  width: 100%;
  height: 44px;
  padding-bottom: 6px;
  opacity: 0.76;
}
.lock[aria-pressed='true'] {
  opacity: 1;
}
.lock svg {
  width: 18px;
  height: 18px;
}
.lock[aria-pressed='true'] svg rect {
  fill: currentColor;
}
#codes {
  padding-bottom: clamp(4px, 1.1vh, 12px);
}
#codes button {
  height: clamp(34px, 4.6vh, 45px);
  font: 500 min(3.22vw, 14px) var(--mono);
  letter-spacing: -0.03em;
  color: #494d59;
}
#codes button[aria-current='true'] {
  color: var(--ink);
  font-weight: 700;
}
#codes[data-dense='true'] button {
  font-size: clamp(9px, calc(78vw / var(--n) / 4.2), 12px);
  letter-spacing: -0.06em;
}
nav {
  flex: none;
  gap: 3px;
  padding: 4px;
  border-radius: 14px;
  background: var(--soft);
  height: clamp(46px, 6vh, 54px);
}
nav button {
  height: 100%;
  flex: 1;
  border-radius: 10px;
  color: #616573;
  font-size: 14px;
  font-weight: 550;
  gap: 6px;
}
nav button svg {
  width: 18px;
  height: 18px;
}
nav button[aria-pressed='true'] {
  background: white;
  color: var(--ink);
  box-shadow:
    0 1px 5px #191c2b18,
    0 0 0 1px #00000006;
  font-weight: 650;
}
section {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  padding-block: clamp(14px, 2.35vh, 24px);
  justify-content: space-between;
}
.valueRow {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
#dot {
  width: 27px;
  height: 27px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px #0001;
  flex: none;
}
#hex {
  font: 650 23px var(--mono);
  width: 7.25ch;
  letter-spacing: -0.035em;
}
#hex[aria-invalid='true'] {
  color: #aa251a;
}
#copy {
  width: 36px;
  height: 37px;
  margin-left: -5px;
}
#copy svg {
  width: 19px;
  height: 19px;
}
#import {
  margin-left: auto;
  font-size: 14px;
  padding-inline: 10px;
  min-height: 36px;
  gap: 5px;
  border-radius: 10px;
}
#import svg {
  width: 17px;
  height: 17px;
}
#sv {
  flex: 1;
  min-height: 74px;
  border-radius: 15px;
  background: linear-gradient(transparent, #000), linear-gradient(90deg, white, transparent), var(--hue);
  touch-action: none;
  position: relative;
  cursor: crosshair;
  box-shadow: inset 0 0 0 1px #1014270f;
}
#knob,
#hueKnob {
  pointer-events: none;
  position: absolute;
  width: 27px;
  height: 27px;
  border: 3px solid white;
  border-radius: 50%;
  box-shadow:
    0 1px 5px #0005,
    0 0 0 1px #0002,
    inset 0 0 0 1px #0002;
  transform: translate(-50%, -50%);
}
#rail {
  height: 34px;
  position: relative;
  cursor: pointer;
  display: flex;
  align-items: center;
  touch-action: none;
  flex: none;
}
#hue {
  height: 18px;
  width: 100%;
  border-radius: 20px;
  position: relative;
  background: linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
}
#hueKnob {
  top: 50%;
}
#components {
  display: grid;
  grid-template-columns: 0.97fr repeat(3, 1fr);
  gap: 7px;
}
#mode,
.field,
.box {
  background: var(--soft);
  border-radius: 11px;
  min-height: clamp(42px, 5.5vh, 50px);
  font-size: 14px;
}
#mode {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  padding: 0 8px;
  font-weight: 650;
  cursor: pointer;
}
#components label:first-child {
  position: relative;
}
#components label svg {
  width: 15px;
  height: 15px;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  position: absolute;
  pointer-events: none;
}
.field {
  background: #fff;
  border: 1px solid var(--border);
  padding: 0 10px;
  gap: 3px;
  color: #727580;
  font: 500 14px var(--mono);
}
.field input {
  color: var(--ink);
  flex: 1;
  text-align: right;
  width: 3.4ch;
  font: 600 16px var(--mono);
  height: 100%;
}
.field:focus-within {
  box-shadow: 0 0 0 2px var(--ink);
}
.field input:focus {
  outline: none;
}
footer {
  gap: 9px;
  border-top: 1px solid #ededf1;
  padding-top: clamp(11px, 1.85vh, 21px);
  flex: none;
}
footer > button,
.split {
  height: var(--btn);
}
.split {
  flex: 1.8;
  display: flex;
  background: var(--ink);
  color: #fff;
  align-items: center;
  border-radius: 15px;
  min-width: 0;
}
.split > button:first-child {
  flex: 1;
  font-size: 16px;
  gap: 8px;
  height: 100%;
}
.split > button:last-child {
  width: 42px;
  height: 100%;
  position: relative;
}
.split > button:last-child:before {
  content: '';
  width: 1px;
  height: 45%;
  background: #fff4;
  position: absolute;
  left: 0;
}
.split b {
  font-weight: 600;
}
footer > button {
  flex: 1;
  background: var(--soft);
  font-size: 15px;
  border-radius: 15px;
  gap: 6px;
}
#save[aria-pressed='true'] svg {
  fill: #ed4761;
  stroke: #ed4761;
}
#rule svg {
  width: 17px;
}
h2 {
  font-size: 19px;
  font-weight: 650;
}
h3 {
  font-size: 15px;
  line-height: 1.3;
}
#veil {
  position: fixed;
  z-index: 6;
  inset: 0;
  background: #14182357;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
aside {
  max-height: 92%;
  overflow: auto;
  border-radius: 24px 24px 0 0;
  padding: 0 var(--edge) max(20px, env(safe-area-inset-bottom));
  background: #fff;
  width: min(100%, 540px);
  overscroll-behavior: contain;
}
.sheetHead {
  height: 64px;
  position: sticky;
  top: 0;
  background: #fff;
  z-index: 1;
}
#close {
  border-radius: 50%;
  background: var(--soft);
  width: 34px;
  height: 34px;
}
#close svg {
  width: 18px;
  height: 18px;
}
#body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
#body .dark {
  min-height: 49px;
  border-radius: 14px;
  font-size: 16px;
}
#body textarea,
#body input[type='text'] {
  display: block;
  background: var(--soft);
  border-radius: 12px;
  resize: vertical;
  font-size: 16px;
  width: 100%;
  padding: 12px;
}
#body textarea {
  font: 14px/1.65 var(--mono);
  min-height: 86px;
}
#body textarea[readonly] {
  font-size: 13px;
}
#toast {
  position: fixed;
  z-index: 10;
  top: max(14px, env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  max-width: 95%;
  width: max-content;
  background: #1a1b22f7;
  color: #fff;
  text-align: center;
  font-size: 14px;
  padding: 10px 19px;
  border-radius: 22px;
  pointer-events: none;
}
#toast:empty,
.error:empty {
  display: none;
}
.error {
  font-size: 14px;
  color: #b02338;
}
.bar {
  display: flex;
  border-radius: 9px;
  overflow: hidden;
  height: 49px;
  flex: auto;
  box-shadow: 0 0 0 1px #0001;
}
.bar i {
  flex: 1;
  min-width: 0;
}
.choices {
  display: flex;
  gap: 8px;
  align-items: center;
}
.choices button {
  flex: 1;
  border-radius: 10px;
  height: 42px;
  min-width: 0;
  box-shadow: inset 0 0 0 1px #0001;
}
.choices button[aria-pressed='true'] {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}
.choices svg {
  width: 17px;
  height: 17px;
}
.ruleItem {
  display: grid;
  grid-template-columns: 90px 1fr 20px;
  gap: 12px;
  text-align: left;
}
.ruleItem .bar {
  height: 37px;
}
.ruleItem span {
  justify-self: start;
}
#ruleText,
.hint {
  font-size: 13px;
  color: var(--muted);
}
#formats {
  display: flex;
  gap: 5px;
  background: var(--soft);
  padding: 4px;
  border-radius: 11px;
}
#formats button {
  height: 36px;
  flex: 1;
  border-radius: 8px;
  font-size: 14px;
}
#formats [aria-pressed='true'] {
  background: white;
  box-shadow: 0 1px 3px #1a1c2826;
}
.entry {
  display: flex;
  align-items: center;
  gap: 7px;
}
.entry button:first-child {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}
.entry .bar {
  height: 43px;
}
.entry button:last-child {
  width: 42px;
  height: 42px;
}
.manual {
  width: 100%;
  max-width: 100%;
  font: 14px var(--mono);
}
#blendView,
#sample {
  flex: 1;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 60px;
  box-shadow: inset 0 0 0 1px #0001;
}
#blend .between input {
  flex: 1;
  min-width: 70px;
  margin: 0 12px;
  accent-color: var(--ink);
}
#deg {
  font: 600 14px var(--mono);
  min-width: 44px;
  text-align: right;
}
.tools {
  display: flex;
  gap: 9px;
}
.tools button {
  flex: 1;
}
#sample {
  gap: 6px;
  padding: 9px;
}
#sample strong {
  font-size: clamp(20px, 3.6vh, 36px);
  font-weight: 680;
}
#sample small {
  color: inherit;
  font-size: 15px;
}
#ratio {
  font: bold 24px var(--mono);
  letter-spacing: -0.06em;
}
#rating {
  font-weight: 600;
  font-size: 14px;
}
#pair {
  display: grid;
  grid-template-columns: 1fr 40px 1fr;
  align-items: center;
  gap: 6px;
}
#pair button {
  height: 46px;
  background: var(--soft);
  gap: 7px;
  font-size: 14px;
}
#pair #flip {
  background: none;
}
#pair i {
  border-radius: 7px;
  width: 23px;
  height: 23px;
  box-shadow: 0 0 0 1px #0001;
}
#pair b {
  font: 550 13px var(--mono);
}
#contrast .soft {
  font-size: 14px;
}
#droparea {
  flex: 1;
  min-height: 90px;
  border: 1.5px dashed #c5c6d1;
  background: #f8f8fa;
  border-radius: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-direction: column;
  cursor: pointer;
}
#droparea > svg {
  width: 48px;
  height: 48px;
  stroke-width: 1.3;
}
#droparea b {
  font-size: 17px;
}
#droparea small {
  font-weight: 400;
}
#photoWrap {
  flex: 1;
  position: relative;
  min-height: 65px;
  background: var(--soft);
  border-radius: 13px;
  display: grid;
  place-items: center;
  touch-action: none;
  cursor: crosshair;
}
#photo {
  max-width: 100%;
  max-height: 100%;
  position: absolute;
  display: block;
  margin: auto;
  inset: 0;
  user-select: none;
  pointer-events: none;
}
#aim {
  position: absolute;
  width: 23px;
  height: 23px;
  transform: translate(-50%, -50%);
  box-shadow:
    0 0 0 2px white,
    0 0 0 3px #0005;
  border-radius: 50%;
  pointer-events: none;
}
#zoom {
  border: 3px solid white;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  position: absolute;
  box-shadow: 0 4px 20px #0003;
  pointer-events: none;
  z-index: 2;
}
#pixel {
  font: 600 16px var(--mono);
}
#pixel i {
  width: 22px;
  height: 22px;
  box-shadow: inset 0 0 0 1px #0001;
  border-radius: 6px;
}
#replace {
  font-size: 14px;
}
#file {
  display: none;
}
#photoPanel .choices button {
  height: 36px;
}
${responsive}
nav button {
  font-size: 14px;
  gap: 4px;
}
nav button[data-panel='contrast'] {
  flex: 1.2;
}
nav button svg {
  width: 17px;
  height: 17px;
}
@media (max-width: 375px) {
  nav button {
    font-size: 13px;
    gap: 3px;
  }
  nav button svg {
    width: 15px;
    height: 15px;
  }
}
@media (max-width: 335px) {
  nav button svg {
    display: none;
  }
}
.inPreview #strip {
  height: clamp(74px, 11.6vh, 119px);
  border-radius: 14px;
}
.inPreview .lock {
  height: 36px;
  padding-bottom: 6px;
}
.inPreview .paint[aria-pressed='true']:after {
  content: '${t('主色', 'Main')}';
  font-size: 13px;
  font-weight: 620;
  width: auto;
  height: auto;
  border: none;
  box-shadow: none;
}
.inPreview #codes {
  padding-bottom: 4px;
}
.inPreview #codes button {
  height: 36px;
}
#preview {
  gap: 12px;
  padding: 12px 0 16px;
}
#preview .between {
  gap: 4px;
  flex: none;
  height: 38px;
}
#overviewBtn {
  height: 100%;
  font-size: 16px;
  gap: 8px;
}
#overviewBtn svg {
  width: 17px;
  height: 17px;
}
#overviewBtn svg:first-child {
  width: 18px;
  height: 18px;
}
#sceneN {
  min-width: 46px;
  text-align: center;
  font: 500 13px var(--mono);
  color: var(--muted);
}
.sceneSteps {
  gap: 1px;
}
.sceneSteps button {
  border-radius: 50%;
  height: 36px;
  width: 36px;
}
.sceneSteps svg {
  width: 18px;
  height: 18px;
}
#big {
  flex: 1;
  min-height: 0;
  position: relative;
  display: block;
  width: 100%;
  background: #f2f3f6;
  overflow: hidden;
  border-radius: 14px;
  box-shadow: 0 0 0 1px #0001;
}
#big:active {
  transform: none;
}
#openFull {
  background: var(--soft);
  border-radius: 10px;
  margin-left: 8px;
}
#overviewBtn {
  gap: 6px;
}
#example,
.proof canvas,
#overview canvas {
  width: auto;
  height: auto;
  max-height: 100%;
  max-width: 100%;
  display: block;
  margin: auto;
  box-shadow: 0 2px 8px #15121e0c;
}
#big > span {
  display: grid;
  place-items: center;
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: #ffffffe8;
  box-shadow: 0 1px 5px #0002;
}
#big > span svg {
  width: 16px;
  height: 16px;
}
#sceneActions {
  gap: 8px;
}
#sceneActions button {
  background: white;
  border: 1px solid var(--border);
  height: 42px;
  font-size: 14px;
  font-weight: 550;
  gap: 5px;
  flex: 1;
}
#sceneActions button svg {
  width: 17px;
  height: 17px;
}
#sceneActions #editWords {
  flex: 0.95;
}
#overview {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 12px;
}
#overview button {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}
#overview button > div {
  height: clamp(123px, 19vh, 189px);
  display: flex;
  align-items: center;
  border-radius: 10px;
  overflow: hidden;
  background: #f3f4f8;
  border: 1px solid #0001;
}
#overview span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 20px;
  font-size: 14px;
}
#overview svg {
  width: 16px;
}
#detail {
  position: fixed;
  width: 100vw;
  max-width: none;
  height: 100vh;
  height: 100dvh;
  max-height: none;
  margin: 0;
  background: #efeff3;
  inset: 0;
  border: 0;
  padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
  color: var(--ink);
}
#detail[open] {
  display: flex;
  flex-direction: column;
}
#detail > .between {
  height: 60px;
  flex: none;
  background: white;
  padding: 0 14px;
}
#detail > .between button {
  min-height: 42px;
  font-size: 15px;
}
#detail .icon {
  background: var(--soft);
  border-radius: 50%;
}
#detailView {
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  position: relative;
  overflow: auto;
}
#detailCanvas {
  max-width: 100%;
  max-height: 100%;
  position: absolute;
  display: block;
  cursor: zoom-in;
  box-shadow: 0 4px 20px #0001;
}
#detailView.panned {
  display: block;
}
#detailView.panned canvas {
  width: max(190%, 900px);
  height: auto;
  max-width: none;
  max-height: none;
  position: static;
  cursor: zoom-out;
}
.proof {
  height: clamp(120px, 32vh, 360px);
  display: flex;
  align-items: center;
  background: var(--soft);
  border-radius: 12px;
  overflow: hidden;
}
#assignments {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}
#assignments button {
  height: 41px;
  font-size: 14px;
  border: 1px solid var(--border);
}
#assignments i {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px #0001;
}
#assignments button[aria-pressed='true'] {
  border: 2px solid var(--ink);
}
#pigments {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(37px, 1fr));
  gap: 6px;
}
#pigments button {
  box-shadow: inset 0 0 0 1px #0002;
  height: 41px;
  border-radius: 10px;
}
#autoRoles {
  font-size: 14px;
  min-height: 36px;
}
#headline,
#tagline {
  margin-top: 5px;
}
@media (max-height: 690px) {
  .inPreview #strip {
    height: 73px;
  }
  .inPreview #codes button {
    height: 30px;
  }
  .inPreview .lock {
    height: 32px;
    padding-bottom: 3px;
  }
  #preview {
    gap: 6px;
    padding-block: 6px 10px;
  }
  #preview .between {
    height: 34px;
  }
  #sceneActions button {
    height: 37px;
    font-size: 13px;
  }
  .proof {
    height: clamp(100px, 26vh, 180px);
  }
}
@media (max-width: 340px) {
  #sceneActions {
    gap: 4px;
  }
  #sceneActions button {
    font-size: 12px;
    gap: 3px;
  }
  #sceneActions button svg {
    width: 15px;
  }
  #overviewBtn {
    font-size: 14px;
  }
}
@media (max-width: 285px) {
  #sceneActions button svg,
  #overviewBtn svg:first-child {
    display: none;
  }
  #overviewBtn {
    gap: 4px;
  }
  #sceneN {
    font-size: 11px;
    min-width: 36px;
  }
  .sceneSteps button {
    width: 28px;
  }
  #sceneActions button {
    font-size: 11px;
  }
}

html:lang(en) nav button svg,
html:lang(en) #sceneActions button svg {
  display: none;
}
html:lang(en) #assignments button {
  font-size: 12px;
  gap: 4px;
}
html:lang(en) .entry button:last-child {
  min-width: 57px;
}
html:lang(en) #overviewBtn {
  font-size: 15px;
}
html:lang(en) .split > button:first-child {
  font-size: 14px;
}
@media (max-width: 375px) {
  html:lang(en) footer > button svg,
  html:lang(en) #shuffle svg,
  html:lang(en) #overviewBtn svg:first-child {
    display: none;
  }
  html:lang(en) nav button {
    font-size: 12px;
  }
  html:lang(en) #sceneActions button {
    font-size: 13px;
  }
}
@media (max-width: 310px) {
  html:lang(en) nav button,
  html:lang(en) #sceneActions button,
  html:lang(en) footer button,
  html:lang(en) .split > button:first-child {
    font-size: 10px;
  }
  html:lang(en) #library svg,
  html:lang(en) #overviewBtn svg,
  #sceneN {
    display: none;
  }
  html:lang(en) #overviewBtn {
    font-size: 12px;
  }
  html:lang(en) header h1 {
    font-size: 15px;
  }
  html:lang(en) #library {
    font-size: 11px;
  }
  html:lang(en) .inPreview .paint[aria-pressed='true']:after {
    font-size: 10px;
  }
}
@media (max-height: 509px) {
  main {
    min-height: 395px;
    padding-bottom: 5px;
  }
  header {
    height: 36px;
  }
  .inPreview #strip {
    height: 53px;
  }
  .inPreview #codes button {
    height: 21px;
  }
  .inPreview .lock {
    height: 23px;
  }
  .inPreview #codes {
    padding-bottom: 1px;
  }
  nav {
    height: 32px;
    padding: 1px;
  }
  #preview {
    gap: 3px;
    padding-block: 4px;
  }
  #preview .between,
  #sceneActions button {
    height: 28px;
  }
  footer {
    padding-top: 4px;
  }
  footer > button,
  .split {
    height: 35px;
  }
}

#droparea small {
  white-space: normal;
  max-width: 90%;
  line-height: 1.5;
}
@media (max-width: 310px) {
  html:lang(en) nav {
    padding: 1px;
    gap: 0;
  }
  html:lang(en) nav button {
    font-size: 9px;
  }
  html:lang(en) nav button:nth-child(3),
  html:lang(en) nav button:last-child {
    flex-grow: 1.35;
  }
}
`
