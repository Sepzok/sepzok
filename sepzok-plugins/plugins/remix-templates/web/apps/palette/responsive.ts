export const responsive = String.raw`@media (min-width: 650px) {
  body {
    display: grid;
    place-items: center;
    min-height: 100vh;
  }
  main {
    height: min(95vh, 915px);
    width: 455px;
    border-radius: 26px;
    box-shadow: 0 23px 80px #10133618;
  }
  #veil {
    align-items: center;
  }
  aside {
    max-width: 455px;
    border-radius: 24px;
  }
}
@media (max-height: 730px), (max-width: 350px) {
  :root {
    --gap: 10px;
    --btn: 45px;
    --edge: 12px;
  }
  main {
    padding-bottom: max(10px, env(safe-area-inset-bottom));
  }
  header {
    height: 50px;
  }
  h1 {
    font-size: 18px;
    gap: 6px;
  }
  h1 svg {
    width: 26px;
    height: 26px;
  }
  #library {
    margin-left: 6px;
    font-size: 13px;
  }
  #strip {
    height: clamp(88px, 17vh, 124px);
    border-radius: 14px;
  }
  .lock {
    height: 36px;
    padding: 0 0 5px;
  }
  #codes {
    padding-bottom: 4px;
  }
  #codes button {
    height: 30px;
  }
  nav {
    height: 43px;
    gap: 2px;
    padding: 3px;
  }
  nav button {
    font-size: 13px;
    gap: 4px;
  }
  nav button svg {
    width: 16px;
  }
  section {
    padding: 12px 0;
  }
  #hex {
    font-size: 20px;
  }
  #dot {
    width: 23px;
    height: 23px;
  }
  .field {
    padding-inline: 6px;
    font-size: 13px;
  }
  .field input {
    font-size: 14px;
  }
  #mode {
    font-size: 13px;
    padding-left: 6px;
  }
  #components label svg {
    right: 5px;
  }
  #components {
    gap: 5px;
  }
  #rail {
    height: 26px;
  }
  #hue {
    height: 15px;
  }
  #knob,
  #hueKnob {
    width: 23px;
    height: 23px;
  }
  footer {
    gap: 6px;
    padding-top: 10px;
  }
  footer > button,
  .split > button:first-child {
    font-size: 14px;
    gap: 4px;
  }
  .split > button:last-child {
    width: 36px;
  }
  .hint {
    font-size: 12px;
  }
  #pair b {
    font-size: 11px;
  }
  #pair button {
    height: 40px;
    font-size: 12px;
    gap: 4px;
  }
  #ratio {
    font-size: 20px;
  }
  #rating {
    font-size: 12px;
  }
  #sample {
    gap: 1px;
  }
  #sample small {
    font-size: 12px;
  }
  .soft,
  .dark,
  .outline {
    min-height: 39px;
    font-size: 14px;
  }
  #photoPanel .choices button {
    height: 32px;
  }
}
@media (max-width: 310px) {
  :root {
    --edge: 8px;
    --gap: 7px;
  }
  h1 {
    font-size: 15px;
  }
  h1 svg {
    width: 20px;
    height: 20px;
  }
  header .icon {
    width: 28px;
  }
  #library {
    font-size: 0;
    gap: 0;
  }
  #codes button {
    font-size: 3vw;
  }
  #codes[data-dense='true'] button {
    font-size: 2.4vw;
  }
  nav button svg,
  .split svg:first-child,
  footer > button svg,
  #import svg,
  #dot {
    display: none;
  }
  .split > button:last-child svg {
    display: block;
  }
  .split > button:last-child {
    width: 25px;
  }
  nav button,
  footer > button,
  .split > button:first-child {
    font-size: 12px;
  }
  #hex {
    font-size: 16px;
  }
  #copy {
    width: 27px;
  }
  #import {
    font-size: 12px;
    padding-inline: 5px;
  }
  #components .field {
    font-size: 0;
    padding: 3px;
  }
  #components input {
    text-align: center;
  }
  #components {
    grid-template-columns: 56px repeat(3, 1fr);
  }
  #pair {
    grid-template-columns: 1fr 28px 1fr;
  }
  #pair b {
    display: none;
  }
  .tools button,
  #contrast .soft {
    font-size: 12px;
    padding-inline: 4px;
  }
  #rating {
    font-size: 10px;
  }
  #ratio {
    font-size: 16px;
  }
  #droparea small {
    text-align: center;
    white-space: normal;
  }
}

#manage {
  width: 33px;
  height: 36px;
  background: var(--soft);
  border-radius: 10px;
}
#manage svg {
  width: 19px;
}
#editList {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
#editList > div {
  display: flex;
  align-items: center;
  gap: 6px;
}
#editList i {
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 10px;
  box-shadow: 0 0 0 1px #0001;
}
#editList span {
  font: 600 15px var(--mono);
  margin-right: auto;
}
#editList button {
  background: var(--soft);
  height: 40px;
  width: 40px;
}
#editList svg {
  width: 17px;
}
#editList .up {
  transform: rotate(180deg);
}
#addColor {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  cursor: pointer;
}
#addColor input {
  width: 44px;
  height: 44px;
  cursor: pointer;
  padding: 0;
}
#blend .choices button[aria-pressed='true'] {
  outline: none;
}
#blend .choices button:not([aria-pressed='true']) {
  opacity: 0.4;
}
#blend .choices button {
  height: 36px;
}
#blend .choices {
  gap: 5px;
}
#pair button {
  background: #f5f5f8;
}
#pair #fg {
  border: 1px solid var(--border);
}
#splitHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
#splitHead button {
  font-size: 14px;
  font-weight: 520;
  gap: 5px;
}
#splitHead button svg {
  width: 16px;
  height: 16px;
}
#sample strong {
  max-width: 100%;
  overflow-wrap: anywhere;
}
#hintGrade {
  display: flex;
  gap: 4px;
  flex-direction: column;
  justify-content: center;
}
#reverse {
  min-height: 34px;
}
#sample small {
  font-weight: 400;
}
#previewText {
  width: 100%;
  background: transparent;
  color: inherit;
  text-align: center;
  max-width: 100%;
  font-size: 16px;
  line-height: 1.6;
}
#previewText::placeholder {
  color: inherit;
  opacity: 1;
}
#stops button {
  flex: 1;
}
#output {
  min-height: 188px !important;
}
#bw button {
  flex: 1;
}
#bw i {
  width: 19px;
  height: 19px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px #0002;
}
button:focus-visible {
  outline-offset: -2px;
}
#codes[data-dense='true'] button {
  letter-spacing: -0.04em;
}
#codes[data-count='8'] button {
  font-size: clamp(8px, 2.38vw, 12px);
}
#codes[data-count='7'] button {
  font-size: clamp(9px, 2.67vw, 12px);
}
@media (max-height: 650px) {
  #blend {
    gap: 7px;
  }
  #blendView {
    min-height: 56px;
  }
  #angle {
    height: 21px;
  }
  #blend .choices button {
    height: 30px;
  }
  #reverse {
    min-height: 26px;
  }
  #splitHead button {
    font-size: 13px;
  }
  #sample {
    padding: 5px;
  }
  #previewText {
    font-size: 13px;
  }
  #hintGrade .hint {
    font-size: 11px;
  }
  #contrast .soft {
    min-height: 34px;
  }
}
@media (max-width: 345px) {
  .valueRow {
    gap: 6px;
  }
  #import {
    padding: 0 8px;
  }
  #import svg {
    display: none;
  }
  #manage {
    width: 30px;
  }
}
@media (max-width: 310px) {
  #import {
    padding: 0 5px;
  }
  #manage {
    width: 25px;
  }
  .valueRow {
    gap: 3px;
  }
  #sample small {
    font-size: 12px;
  }
  #editList span {
    font-size: 11px;
  }
  #editList button {
    width: 26px;
  }
  #editList i {
    width: 27px;
  }
  #editList > div {
    gap: 3px;
  }
  #codes button {
    overflow: hidden;
  }
}`
