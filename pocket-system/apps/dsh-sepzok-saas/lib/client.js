window.__ModuleLoader__.load({
	id: "sepzok-dsh-saas",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  NODE_HOME_VIEW_ID: () => NODE_HOME_VIEW_ID,
  PAIR_OVERLAY_ID: () => PAIR_OVERLAY_ID,
  SAAS_PROJECT_ID: () => SAAS_PROJECT_ID,
  SAAS_VIEW_ID: () => SAAS_VIEW_ID,
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);
var import_react7 = require("react");

// src/client/SaasView.tsx
var import_react3 = require("react");

// ../shared/HostStartPanel.tsx
var import_react = require("react");

// ../shared/sepzokHostGate.mjs
var HOST_TASK_ID = "sepzok-vite-host";
var HOST_TASK_SPACE_ID = "sepzok:light-apps";
var HOST_DOWN_CODE = "host_down";
var HOST_START_UNREACHABLE = "host_start_unreachable";
var HOST_START_FAILED = "host_start_failed";
var DATA_BASE_KEY = "dsh-session-view.dataBase";
var DEFAULT_DATA_BASE = "http://127.0.0.1:4531";
function hostDownError() {
  const err = new Error(HOST_DOWN_CODE);
  err.code = HOST_DOWN_CODE;
  err.name = "HostDownError";
  return err;
}
function isHostDown(err) {
  return Boolean(err && typeof err === "object" && err.code === HOST_DOWN_CODE);
}
function sessionDataBase() {
  try {
    const raw = globalThis.localStorage?.getItem(DATA_BASE_KEY);
    if (typeof raw === "string" && raw.trim()) return raw.trim().replace(/\/$/, "");
  } catch {
  }
  return DEFAULT_DATA_BASE;
}
async function probeSepzokHost(base, opts = {}) {
  const fetchImpl = opts.fetchImpl || globalThis.fetch.bind(globalThis);
  const root = String(base || "").replace(/\/$/, "");
  const ctrl = new AbortController();
  const timer2 = setTimeout(() => ctrl.abort(), opts.timeoutMs || 700);
  try {
    const res = await fetchImpl(`${root}/__sepzok_dsh/ok`, { signal: ctrl.signal });
    return res.ok ? "up" : "down";
  } catch {
    return "down";
  } finally {
    clearTimeout(timer2);
  }
}
async function startSepzokHost(opts = {}) {
  const fetchImpl = opts.fetchImpl || globalThis.fetch.bind(globalThis);
  const dataBase = String(opts.dataBase || sessionDataBase()).replace(/\/$/, "");
  let res;
  try {
    res = await fetchImpl(`${dataBase}/v1/tasks/${HOST_TASK_ID}/start`, {
      method: "POST",
      headers: {
        "x-user-id": "admin",
        "x-user-groups": "base.group_system,base.group_user",
        "x-space-id": HOST_TASK_SPACE_ID
      }
    });
  } catch {
    const err = new Error(HOST_START_UNREACHABLE);
    err.code = HOST_START_UNREACHABLE;
    throw err;
  }
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      const msg = body && typeof body === "object" ? body.error || body.title : "";
      if (typeof msg === "string" && msg.trim() && !/failed to fetch/i.test(msg)) {
        detail = msg.trim();
      }
    } catch {
    }
    const err = new Error(detail);
    err.code = HOST_START_FAILED;
    throw err;
  }
}

// ../shared/HostStartPanel.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function HostStartPanel({
  status,
  startLabel,
  failLabel,
  hostBase,
  onStarted,
  testId = "host-down-notice"
}) {
  const [starting, setStarting] = (0, import_react.useState)(false);
  const [fail, setFail] = (0, import_react.useState)("");
  async function onStart() {
    setStarting(true);
    setFail("");
    try {
      await startSepzokHost();
      const state = await probeSepzokHost(hostBase);
      if (state !== "up") {
        setFail(failLabel);
        return;
      }
      onStarted?.();
    } catch (err) {
      const code = err && typeof err === "object" && "code" in err ? String(err.code || "") : "";
      if (code === HOST_START_FAILED && err instanceof Error && err.message.trim()) {
        setFail(err.message.trim());
        return;
      }
      setFail(failLabel);
    } finally {
      setStarting(false);
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "sepzok-host-start", "data-testid": testId, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "sepzok-host-start-status", children: status }),
    fail ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "sepzok-host-start-fail", role: "alert", "data-testid": "host-down-start-fail", children: fail }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        className: "sepzok-host-start-btn",
        "data-testid": "host-down-start",
        disabled: starting,
        onClick: () => void onStart(),
        children: startLabel
      }
    )
  ] });
}

// src/client/api.ts
var PREFIX = "/__sepzok_saas";
var HOST_BASE_KEY = "dsh-desktop.hostBase";
var DEFAULT_HOST_BASE = "http://127.0.0.1:5173";
function getHostBase() {
  if (typeof window === "undefined") return DEFAULT_HOST_BASE;
  try {
    const raw = localStorage.getItem(HOST_BASE_KEY);
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (trimmed) return trimmed.replace(/\/$/, "");
  } catch {
  }
  if (typeof window.location?.port === "string" && window.location.port === "5173") {
    return window.location.origin;
  }
  return DEFAULT_HOST_BASE;
}
async function req(path, init) {
  const base = getHostBase();
  let res;
  try {
    res = await fetch(`${base}${PREFIX}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...init?.headers || {}
      }
    });
  } catch {
    throw hostDownError();
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.ok === false) {
    throw new Error(body?.error || `HTTP ${res.status}`);
  }
  return body;
}
async function listServices() {
  const body = await req("/list");
  return Array.isArray(body.services) ? body.services : [];
}
async function createService(name2, httpsOrigin) {
  return req("/create", {
    method: "POST",
    body: JSON.stringify({ name: name2, httpsOrigin })
  });
}
async function listLanCandidates() {
  const body = await req("/lan-candidates");
  return Array.isArray(body.hosts) ? body.hosts.map((h) => String(h)) : [];
}
async function startService(name2, advertiseHost) {
  return req("/start", {
    method: "POST",
    body: JSON.stringify({ name: name2, advertiseHost })
  });
}
async function stopService(name2) {
  return req("/stop", { method: "POST", body: JSON.stringify({ name: name2 }) });
}
async function fetchCode(name2) {
  const body = await req("/code", {
    method: "POST",
    body: JSON.stringify({ name: name2 })
  });
  return String(body.code || "");
}
async function fetchPairInbox(name2) {
  const body = await req("/pair-inbox", {
    method: "POST",
    body: JSON.stringify({ name: name2 })
  });
  return Array.isArray(body.offers) ? body.offers : [];
}
async function acceptPairOffer(name2, offerId) {
  return req("/accept-pair", {
    method: "POST",
    body: JSON.stringify({ name: name2, offer_id: offerId })
  });
}
async function rejectPairOffer(name2, offerId) {
  return req("/reject-pair", {
    method: "POST",
    body: JSON.stringify({ name: name2, offer_id: offerId })
  });
}

// node_modules/uqr/dist/index.mjs
var QrCodeDataType = /* @__PURE__ */ ((QrCodeDataType2) => {
  QrCodeDataType2[QrCodeDataType2["Border"] = -1] = "Border";
  QrCodeDataType2[QrCodeDataType2["Data"] = 0] = "Data";
  QrCodeDataType2[QrCodeDataType2["Function"] = 1] = "Function";
  QrCodeDataType2[QrCodeDataType2["Position"] = 2] = "Position";
  QrCodeDataType2[QrCodeDataType2["Timing"] = 3] = "Timing";
  QrCodeDataType2[QrCodeDataType2["Alignment"] = 4] = "Alignment";
  return QrCodeDataType2;
})(QrCodeDataType || {});
var LOW = [0, 1];
var MEDIUM = [1, 0];
var QUARTILE = [2, 3];
var HIGH = [3, 2];
var EccMap = {
  L: LOW,
  M: MEDIUM,
  Q: QUARTILE,
  H: HIGH
};
var NUMERIC_REGEX = /^\d*$/;
var ALPHANUMERIC_REGEX = /^[A-Z0-9 $%*+./:-]*$/;
var ALPHANUMERIC_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
var MIN_VERSION = 1;
var MAX_VERSION = 40;
var PENALTY_N1 = 3;
var PENALTY_N2 = 3;
var PENALTY_N3 = 40;
var PENALTY_N4 = 10;
var ECC_CODEWORDS_PER_BLOCK = [
  // Version: (note that index 0 is for padding, and is set to an illegal value)
  // 0,  1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40    Error correction level
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  // Low
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  // Medium
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  // Quartile
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  // High
];
var NUM_ERROR_CORRECTION_BLOCKS = [
  // Version: (note that index 0 is for padding, and is set to an illegal value)
  // 0, 1, 2, 3, 4, 5, 6, 7, 8, 9,10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40    Error correction level
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  // Low
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  // Medium
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  // Quartile
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
  // High
];
var QrCode = class {
  /* -- Constructor (low level) and fields -- */
  // Creates a new QR Code with the given version number,
  // error correction level, data codeword bytes, and mask number.
  // This is a low-level API that most users should not use directly.
  // A mid-level API is the encodeSegments() function.
  constructor(version, ecc, dataCodewords, msk) {
    this.version = version;
    this.ecc = ecc;
    if (version < MIN_VERSION || version > MAX_VERSION)
      throw new RangeError("Version value out of range");
    if (msk < -1 || msk > 7)
      throw new RangeError("Mask value out of range");
    this.size = version * 4 + 17;
    const row = Array.from({ length: this.size }).fill(false);
    for (let i = 0; i < this.size; i++) {
      this.modules.push(row.slice());
      this.types.push(row.map(() => 0));
    }
    this.drawFunctionPatterns();
    const allCodewords = this.addEccAndInterleave(dataCodewords);
    this.drawCodewords(allCodewords);
    if (msk === -1) {
      let minPenalty = 1e9;
      for (let i = 0; i < 8; i++) {
        this.applyMask(i);
        this.drawFormatBits(i);
        const penalty = this.getPenaltyScore();
        if (penalty < minPenalty) {
          msk = i;
          minPenalty = penalty;
        }
        this.applyMask(i);
      }
    }
    this.mask = msk;
    this.applyMask(msk);
    this.drawFormatBits(msk);
  }
  /* -- Fields -- */
  // The width and height of this QR Code, measured in modules, between
  // 21 and 177 (inclusive). This is equal to version * 4 + 17.
  size;
  // The index of the mask pattern used in this QR Code, which is between 0 and 7 (inclusive).
  // Even if a QR Code is created with automatic masking requested (mask = -1),
  // the resulting object still has a mask value between 0 and 7.
  mask;
  // The modules of this QR Code (false = light, true = dark).
  // Immutable after constructor finishes. Accessed through getModule().
  modules = [];
  types = [];
  /* -- Accessor methods -- */
  // Returns the color of the module (pixel) at the given coordinates, which is false
  // for light or true for dark. The top left corner has the coordinates (x=0, y=0).
  // If the given coordinates are out of bounds, then false (light) is returned.
  getModule(x, y) {
    return x >= 0 && x < this.size && y >= 0 && y < this.size && this.modules[y][x];
  }
  /* -- Private helper methods for constructor: Drawing function modules -- */
  // Reads this object's version field, and draws and marks all function modules.
  drawFunctionPatterns() {
    for (let i = 0; i < this.size; i++) {
      this.setFunctionModule(6, i, i % 2 === 0, QrCodeDataType.Timing);
      this.setFunctionModule(i, 6, i % 2 === 0, QrCodeDataType.Timing);
    }
    this.drawFinderPattern(3, 3);
    this.drawFinderPattern(this.size - 4, 3);
    this.drawFinderPattern(3, this.size - 4);
    const alignPatPos = this.getAlignmentPatternPositions();
    const numAlign = alignPatPos.length;
    for (let i = 0; i < numAlign; i++) {
      for (let j = 0; j < numAlign; j++) {
        if (!(i === 0 && j === 0 || i === 0 && j === numAlign - 1 || i === numAlign - 1 && j === 0))
          this.drawAlignmentPattern(alignPatPos[i], alignPatPos[j]);
      }
    }
    this.drawFormatBits(0);
    this.drawVersion();
  }
  // Draws two copies of the format bits (with its own error correction code)
  // based on the given mask and this object's error correction level field.
  drawFormatBits(mask) {
    const data = this.ecc[1] << 3 | mask;
    let rem = data;
    for (let i = 0; i < 10; i++)
      rem = rem << 1 ^ (rem >>> 9) * 1335;
    const bits = (data << 10 | rem) ^ 21522;
    for (let i = 0; i <= 5; i++)
      this.setFunctionModule(8, i, getBit(bits, i));
    this.setFunctionModule(8, 7, getBit(bits, 6));
    this.setFunctionModule(8, 8, getBit(bits, 7));
    this.setFunctionModule(7, 8, getBit(bits, 8));
    for (let i = 9; i < 15; i++)
      this.setFunctionModule(14 - i, 8, getBit(bits, i));
    for (let i = 0; i < 8; i++)
      this.setFunctionModule(this.size - 1 - i, 8, getBit(bits, i));
    for (let i = 8; i < 15; i++)
      this.setFunctionModule(8, this.size - 15 + i, getBit(bits, i));
    this.setFunctionModule(8, this.size - 8, true);
  }
  // Draws two copies of the version bits (with its own error correction code),
  // based on this object's version field, iff 7 <= version <= 40.
  drawVersion() {
    if (this.version < 7)
      return;
    let rem = this.version;
    for (let i = 0; i < 12; i++)
      rem = rem << 1 ^ (rem >>> 11) * 7973;
    const bits = this.version << 12 | rem;
    for (let i = 0; i < 18; i++) {
      const color = getBit(bits, i);
      const a = this.size - 11 + i % 3;
      const b = Math.floor(i / 3);
      this.setFunctionModule(a, b, color);
      this.setFunctionModule(b, a, color);
    }
  }
  // Draws a 9*9 finder pattern including the border separator,
  // with the center module at (x, y). Modules can be out of bounds.
  drawFinderPattern(x, y) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && xx < this.size && yy >= 0 && yy < this.size)
          this.setFunctionModule(xx, yy, dist !== 2 && dist !== 4, QrCodeDataType.Position);
      }
    }
  }
  // Draws a 5*5 alignment pattern, with the center module
  // at (x, y). All modules must be in bounds.
  drawAlignmentPattern(x, y) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        this.setFunctionModule(
          x + dx,
          y + dy,
          Math.max(Math.abs(dx), Math.abs(dy)) !== 1,
          QrCodeDataType.Alignment
        );
      }
    }
  }
  // Sets the color of a module and marks it as a function module.
  // Only used by the constructor. Coordinates must be in bounds.
  setFunctionModule(x, y, isDark, type = QrCodeDataType.Function) {
    this.modules[y][x] = isDark;
    this.types[y][x] = type;
  }
  /* -- Private helper methods for constructor: Codewords and masking -- */
  // Returns a new byte string representing the given data with the appropriate error correction
  // codewords appended to it, based on this object's version and error correction level.
  addEccAndInterleave(data) {
    const ver = this.version;
    const ecl = this.ecc;
    if (data.length !== getNumDataCodewords(ver, ecl))
      throw new RangeError("Invalid argument");
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl[0]][ver];
    const blockEccLen = ECC_CODEWORDS_PER_BLOCK[ecl[0]][ver];
    const rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
    const numShortBlocks = numBlocks - rawCodewords % numBlocks;
    const shortBlockLen = Math.floor(rawCodewords / numBlocks);
    const blocks = [];
    const rsDiv = reedSolomonComputeDivisor(blockEccLen);
    for (let i = 0, k = 0; i < numBlocks; i++) {
      const dat = data.slice(k, k + shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1));
      k += dat.length;
      const ecc = reedSolomonComputeRemainder(dat, rsDiv);
      if (i < numShortBlocks)
        dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const result = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((block, j) => {
        if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks)
          result.push(block[i]);
      });
    }
    return result;
  }
  // Draws the given sequence of 8-bit codewords (data and error correction) onto the entire
  // data area of this QR Code. Function modules need to be marked off before this is called.
  drawCodewords(data) {
    if (data.length !== Math.floor(getNumRawDataModules(this.version) / 8))
      throw new RangeError("Invalid argument");
    let i = 0;
    for (let right = this.size - 1; right >= 1; right -= 2) {
      if (right === 6)
        right = 5;
      for (let vert = 0; vert < this.size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = (right + 1 & 2) === 0;
          const y = upward ? this.size - 1 - vert : vert;
          if (!this.types[y][x] && i < data.length * 8) {
            this.modules[y][x] = getBit(data[i >>> 3], 7 - (i & 7));
            i++;
          }
        }
      }
    }
  }
  // XORs the codeword modules in this QR Code with the given mask pattern.
  // The function modules must be marked and the codeword bits must be drawn
  // before masking. Due to the arithmetic of XOR, calling applyMask() with
  // the same mask value a second time will undo the mask. A final well-formed
  // QR Code needs exactly one (not zero, two, etc.) mask applied.
  applyMask(mask) {
    if (mask < 0 || mask > 7)
      throw new RangeError("Mask value out of range");
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        let invert;
        switch (mask) {
          case 0:
            invert = (x + y) % 2 === 0;
            break;
          case 1:
            invert = y % 2 === 0;
            break;
          case 2:
            invert = x % 3 === 0;
            break;
          case 3:
            invert = (x + y) % 3 === 0;
            break;
          case 4:
            invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
            break;
          case 5:
            invert = x * y % 2 + x * y % 3 === 0;
            break;
          case 6:
            invert = (x * y % 2 + x * y % 3) % 2 === 0;
            break;
          case 7:
            invert = ((x + y) % 2 + x * y % 3) % 2 === 0;
            break;
          default:
            throw new Error("Unreachable");
        }
        if (!this.types[y][x] && invert)
          this.modules[y][x] = !this.modules[y][x];
      }
    }
  }
  // Calculates and returns the penalty score based on state of this QR Code's current modules.
  // This is used by the automatic mask choice algorithm to find the mask pattern that yields the lowest score.
  getPenaltyScore() {
    let result = 0;
    for (let y = 0; y < this.size; y++) {
      let runColor = false;
      let runX = 0;
      const runHistory = [0, 0, 0, 0, 0, 0, 0];
      for (let x = 0; x < this.size; x++) {
        if (this.modules[y][x] === runColor) {
          runX++;
          if (runX === 5)
            result += PENALTY_N1;
          else if (runX > 5)
            result++;
        } else {
          this.finderPenaltyAddHistory(runX, runHistory);
          if (!runColor)
            result += this.finderPenaltyCountPatterns(runHistory) * PENALTY_N3;
          runColor = this.modules[y][x];
          runX = 1;
        }
      }
      result += this.finderPenaltyTerminateAndCount(runColor, runX, runHistory) * PENALTY_N3;
    }
    for (let x = 0; x < this.size; x++) {
      let runColor = false;
      let runY = 0;
      const runHistory = [0, 0, 0, 0, 0, 0, 0];
      for (let y = 0; y < this.size; y++) {
        if (this.modules[y][x] === runColor) {
          runY++;
          if (runY === 5)
            result += PENALTY_N1;
          else if (runY > 5)
            result++;
        } else {
          this.finderPenaltyAddHistory(runY, runHistory);
          if (!runColor)
            result += this.finderPenaltyCountPatterns(runHistory) * PENALTY_N3;
          runColor = this.modules[y][x];
          runY = 1;
        }
      }
      result += this.finderPenaltyTerminateAndCount(runColor, runY, runHistory) * PENALTY_N3;
    }
    for (let y = 0; y < this.size - 1; y++) {
      for (let x = 0; x < this.size - 1; x++) {
        const color = this.modules[y][x];
        if (color === this.modules[y][x + 1] && color === this.modules[y + 1][x] && color === this.modules[y + 1][x + 1]) {
          result += PENALTY_N2;
        }
      }
    }
    let dark = 0;
    for (const row of this.modules)
      dark = row.reduce((sum, color) => sum + (color ? 1 : 0), dark);
    const total = this.size * this.size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    result += k * PENALTY_N4;
    return result;
  }
  /* -- Private helper functions -- */
  // Returns an ascending list of positions of alignment patterns for this version number.
  // Each position is in the range [0,177), and are used on both the x and y axes.
  // This could be implemented as lookup table of 40 variable-length lists of integers.
  getAlignmentPatternPositions() {
    if (this.version === 1) {
      return [];
    } else {
      const numAlign = Math.floor(this.version / 7) + 2;
      const step = this.version === 32 ? 26 : Math.ceil((this.version * 4 + 4) / (numAlign * 2 - 2)) * 2;
      const result = [6];
      for (let pos = this.size - 7; result.length < numAlign; pos -= step)
        result.splice(1, 0, pos);
      return result;
    }
  }
  // Can only be called immediately after a light run is added, and
  // returns either 0, 1, or 2. A helper function for getPenaltyScore().
  finderPenaltyCountPatterns(runHistory) {
    const n = runHistory[1];
    const core = n > 0 && runHistory[2] === n && runHistory[3] === n * 3 && runHistory[4] === n && runHistory[5] === n;
    return (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) + (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0);
  }
  // Must be called at the end of a line (row or column) of modules. A helper function for getPenaltyScore().
  finderPenaltyTerminateAndCount(currentRunColor, currentRunLength, runHistory) {
    if (currentRunColor) {
      this.finderPenaltyAddHistory(currentRunLength, runHistory);
      currentRunLength = 0;
    }
    currentRunLength += this.size;
    this.finderPenaltyAddHistory(currentRunLength, runHistory);
    return this.finderPenaltyCountPatterns(runHistory);
  }
  // Pushes the given value to the front and drops the last value. A helper function for getPenaltyScore().
  finderPenaltyAddHistory(currentRunLength, runHistory) {
    if (runHistory[0] === 0)
      currentRunLength += this.size;
    runHistory.pop();
    runHistory.unshift(currentRunLength);
  }
};
function appendBits(val, len, bb) {
  if (len < 0 || len > 31 || val >>> len !== 0)
    throw new RangeError("Value out of range");
  for (let i = len - 1; i >= 0; i--)
    bb.push(val >>> i & 1);
}
function getBit(x, i) {
  return (x >>> i & 1) !== 0;
}
var QrSegment = class {
  // Creates a new QR Code segment with the given attributes and data.
  // The character count (numChars) must agree with the mode and the bit buffer length,
  // but the constraint isn't checked. The given bit buffer is cloned and stored.
  constructor(mode, numChars, bitData) {
    this.mode = mode;
    this.numChars = numChars;
    this.bitData = bitData;
    if (numChars < 0)
      throw new RangeError("Invalid argument");
    this.bitData = bitData.slice();
  }
  /* -- Methods -- */
  // Returns a new copy of the data bits of this segment.
  getData() {
    return this.bitData.slice();
  }
};
var MODE_NUMERIC = [1, 10, 12, 14];
var MODE_ALPHANUMERIC = [2, 9, 11, 13];
var MODE_BYTE = [4, 8, 16, 16];
function numCharCountBits(mode, ver) {
  return mode[Math.floor((ver + 7) / 17) + 1];
}
function makeBytes(data) {
  const bb = [];
  for (const b of data)
    appendBits(b, 8, bb);
  return new QrSegment(MODE_BYTE, data.length, bb);
}
function makeNumeric(digits) {
  if (!isNumeric(digits))
    throw new RangeError("String contains non-numeric characters");
  const bb = [];
  for (let i = 0; i < digits.length; ) {
    const n = Math.min(digits.length - i, 3);
    appendBits(Number.parseInt(digits.substring(i, i + n), 10), n * 3 + 1, bb);
    i += n;
  }
  return new QrSegment(MODE_NUMERIC, digits.length, bb);
}
function makeAlphanumeric(text) {
  if (!isAlphanumeric(text))
    throw new RangeError("String contains unencodable characters in alphanumeric mode");
  const bb = [];
  let i;
  for (i = 0; i + 2 <= text.length; i += 2) {
    let temp = ALPHANUMERIC_CHARSET.indexOf(text.charAt(i)) * 45;
    temp += ALPHANUMERIC_CHARSET.indexOf(text.charAt(i + 1));
    appendBits(temp, 11, bb);
  }
  if (i < text.length)
    appendBits(ALPHANUMERIC_CHARSET.indexOf(text.charAt(i)), 6, bb);
  return new QrSegment(MODE_ALPHANUMERIC, text.length, bb);
}
function makeSegments(text) {
  if (text === "")
    return [];
  else if (isNumeric(text))
    return [makeNumeric(text)];
  else if (isAlphanumeric(text))
    return [makeAlphanumeric(text)];
  else
    return [makeBytes(toUtf8ByteArray(text))];
}
function isNumeric(text) {
  return NUMERIC_REGEX.test(text);
}
function isAlphanumeric(text) {
  return ALPHANUMERIC_REGEX.test(text);
}
function getTotalBits(segs, version) {
  let result = 0;
  for (const seg of segs) {
    const ccbits = numCharCountBits(seg.mode, version);
    if (seg.numChars >= 1 << ccbits)
      return Number.POSITIVE_INFINITY;
    result += 4 + ccbits + seg.bitData.length;
  }
  return result;
}
function toUtf8ByteArray(str) {
  str = encodeURI(str);
  const result = [];
  for (let i = 0; i < str.length; i++) {
    if (str.charAt(i) !== "%") {
      result.push(str.charCodeAt(i));
    } else {
      result.push(Number.parseInt(str.substring(i + 1, i + 3), 16));
      i += 2;
    }
  }
  return result;
}
function getNumRawDataModules(ver) {
  if (ver < MIN_VERSION || ver > MAX_VERSION)
    throw new RangeError("Version number out of range");
  let result = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (ver >= 7)
      result -= 36;
  }
  return result;
}
function getNumDataCodewords(ver, ecl) {
  return Math.floor(getNumRawDataModules(ver) / 8) - ECC_CODEWORDS_PER_BLOCK[ecl[0]][ver] * NUM_ERROR_CORRECTION_BLOCKS[ecl[0]][ver];
}
function reedSolomonComputeDivisor(degree) {
  if (degree < 1 || degree > 255)
    throw new RangeError("Degree out of range");
  const result = [];
  for (let i = 0; i < degree - 1; i++)
    result.push(0);
  result.push(1);
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = reedSolomonMultiply(result[j], root);
      if (j + 1 < result.length)
        result[j] ^= result[j + 1];
    }
    root = reedSolomonMultiply(root, 2);
  }
  return result;
}
function reedSolomonComputeRemainder(data, divisor) {
  const result = divisor.map((_) => 0);
  for (const b of data) {
    const factor = b ^ result.shift();
    result.push(0);
    divisor.forEach((coef, i) => result[i] ^= reedSolomonMultiply(coef, factor));
  }
  return result;
}
function reedSolomonMultiply(x, y) {
  if (x >>> 8 !== 0 || y >>> 8 !== 0)
    throw new RangeError("Byte out of range");
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = z << 1 ^ (z >>> 7) * 285;
    z ^= (y >>> i & 1) * x;
  }
  return z;
}
function encodeSegments(segs, ecl, minVersion = 1, maxVersion = 40, mask = -1, boostEcl = true) {
  if (!(MIN_VERSION <= minVersion && minVersion <= maxVersion && maxVersion <= MAX_VERSION) || mask < -1 || mask > 7) {
    throw new RangeError("Invalid value");
  }
  let version;
  let dataUsedBits;
  for (version = minVersion; ; version++) {
    const dataCapacityBits2 = getNumDataCodewords(version, ecl) * 8;
    const usedBits = getTotalBits(segs, version);
    if (usedBits <= dataCapacityBits2) {
      dataUsedBits = usedBits;
      break;
    }
    if (version >= maxVersion)
      throw new RangeError("Data too long");
  }
  for (const newEcl of [MEDIUM, QUARTILE, HIGH]) {
    if (boostEcl && dataUsedBits <= getNumDataCodewords(version, newEcl) * 8)
      ecl = newEcl;
  }
  const bb = [];
  for (const seg of segs) {
    appendBits(seg.mode[0], 4, bb);
    appendBits(seg.numChars, numCharCountBits(seg.mode, version), bb);
    for (const b of seg.getData())
      bb.push(b);
  }
  const dataCapacityBits = getNumDataCodewords(version, ecl) * 8;
  appendBits(0, Math.min(4, dataCapacityBits - bb.length), bb);
  appendBits(0, (8 - bb.length % 8) % 8, bb);
  for (let padByte = 236; bb.length < dataCapacityBits; padByte ^= 236 ^ 17)
    appendBits(padByte, 8, bb);
  const dataCodewords = Array.from({ length: Math.ceil(bb.length / 8) }, () => 0);
  bb.forEach((b, i) => dataCodewords[i >>> 3] |= b << 7 - (i & 7));
  return new QrCode(version, ecl, dataCodewords, mask);
}
function encode(data, options) {
  const {
    ecc = "L",
    boostEcc = false,
    minVersion = 1,
    maxVersion = 40,
    maskPattern = -1,
    border = 1
  } = options || {};
  const segment = typeof data === "string" ? makeSegments(data) : Array.isArray(data) ? [makeBytes(data)] : void 0;
  if (!segment)
    throw new Error(`uqr only supports encoding string and binary data, but got: ${typeof data}`);
  const qr = encodeSegments(
    segment,
    EccMap[ecc],
    minVersion,
    maxVersion,
    maskPattern,
    boostEcc
  );
  const result = addBorder({
    version: qr.version,
    maskPattern: qr.mask,
    size: qr.size,
    data: qr.modules,
    types: qr.types
  }, border);
  if (options?.invert)
    result.data = result.data.map((row) => row.map((mod) => !mod));
  options?.onEncoded?.(result);
  return result;
}
function addBorder(input, border = 1) {
  if (!border)
    return input;
  const { size } = input;
  const newSize = size + border * 2;
  input.size = newSize;
  input.data.forEach((row) => {
    for (let i = 0; i < border; i++) {
      row.unshift(false);
      row.push(false);
    }
  });
  for (let i = 0; i < border; i++) {
    input.data.unshift(Array.from({ length: newSize }, (_) => false));
    input.data.push(Array.from({ length: newSize }, (_) => false));
  }
  const b = QrCodeDataType.Border;
  input.types.forEach((row) => {
    for (let i = 0; i < border; i++) {
      row.unshift(b);
      row.push(b);
    }
  });
  for (let i = 0; i < border; i++) {
    input.types.unshift(Array.from({ length: newSize }, (_) => b));
    input.types.push(Array.from({ length: newSize }, (_) => b));
  }
  return input;
}
function escapeAttr(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function renderSVG(data, options = {}) {
  const result = encode(data, options);
  const {
    pixelSize = 10,
    whiteColor = "white",
    blackColor = "black"
  } = options;
  const height = result.size * pixelSize;
  const width = result.size * pixelSize;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">`;
  const paths = [];
  for (let row = 0; row < result.size; row++) {
    for (let col = 0; col < result.size; col++) {
      const x = col * pixelSize;
      const y = row * pixelSize;
      if (result.data[row][col])
        paths.push(`M${x},${y}h${pixelSize}v${pixelSize}h-${pixelSize}z`);
    }
  }
  svg += `<rect fill="${escapeAttr(whiteColor)}" width="${width}" height="${height}"/>`;
  svg += `<path fill="${escapeAttr(blackColor)}" d="${paths.join("")}"/>`;
  svg += "</svg>";
  return svg;
}

// src/client/codeQr.ts
function encodeCodeQrSvg(text) {
  return renderSVG(text, { boostEcc: true, border: 2, pixelSize: 4 });
}

// src/client/LanPick.tsx
var import_react2 = require("react");
var import_jsx_runtime2 = require("react/jsx-runtime");
function LanPick({ value, onPick, t: t2 }) {
  const [hosts, setHosts] = (0, import_react2.useState)([]);
  (0, import_react2.useEffect)(() => {
    let cancelled = false;
    void listLanCandidates().then((rows) => {
      if (!cancelled) setHosts(rows);
    }).catch(() => {
      if (!cancelled) setHosts([]);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!hosts.length) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sepzok-saas-lan", "data-testid": "sepzok-lan-candidates", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sepzok-saas-label", children: t2("form.lan") }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sepzok-saas-lan-row", children: hosts.map((host) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      "button",
      {
        type: "button",
        className: "sepzok-saas-btn",
        "data-testid": `sepzok-lan-${host}`,
        "aria-pressed": value === host,
        onClick: () => onPick(host),
        children: host
      },
      host
    )) })
  ] });
}

// src/client/SaasView.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
var NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function SaasView({ t: t2 }) {
  const [rows, setRows] = (0, import_react3.useState)([]);
  const [loading, setLoading] = (0, import_react3.useState)(true);
  const [error, setError] = (0, import_react3.useState)("");
  const [hostDown, setHostDown] = (0, import_react3.useState)(false);
  const [creating, setCreating] = (0, import_react3.useState)(false);
  const [name2, setName] = (0, import_react3.useState)("");
  const [origin, setOrigin] = (0, import_react3.useState)("");
  const [formError, setFormError] = (0, import_react3.useState)("");
  const [toast, setToast] = (0, import_react3.useState)("");
  const [lastCode, setLastCode] = (0, import_react3.useState)("");
  const [busy, setBusy] = (0, import_react3.useState)("");
  const [lanHost, setLanHost] = (0, import_react3.useState)("");
  const refresh = (0, import_react3.useCallback)(async () => {
    setError("");
    try {
      const list = await listServices();
      setRows(list);
      setHostDown(false);
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setHostDown(false);
        setError(e instanceof Error ? e.message : t2("error.load"));
      }
    } finally {
      setLoading(false);
    }
  }, [t2]);
  (0, import_react3.useEffect)(() => {
    void refresh();
  }, [refresh]);
  async function onCreate(ev) {
    ev.preventDefault();
    setFormError("");
    if (!NAME_RE.test(name2.trim())) {
      setFormError(t2("form.nameHint"));
      return;
    }
    setBusy("create");
    try {
      await createService(name2.trim(), origin.trim());
      setCreating(false);
      setName("");
      setOrigin("");
      await refresh();
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setFormError("");
      } else {
        setFormError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setBusy("");
    }
  }
  async function onStart(rowName) {
    setBusy(`start:${rowName}`);
    setError("");
    try {
      await startService(rowName, lanHost || void 0);
      await refresh();
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setError(e instanceof Error ? e.message : String(e));
        await refresh();
      }
    } finally {
      setBusy("");
    }
  }
  async function onStop(rowName) {
    setBusy(`stop:${rowName}`);
    setError("");
    try {
      await stopService(rowName);
      await refresh();
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setError(e instanceof Error ? e.message : String(e));
        await refresh();
      }
    } finally {
      setBusy("");
    }
  }
  async function onCode(rowName) {
    setBusy(`code:${rowName}`);
    setError("");
    try {
      const code = await fetchCode(rowName);
      setLastCode(code);
      let copied = false;
      try {
        await navigator.clipboard.writeText(code);
        copied = true;
      } catch {
      }
      if (copied) {
        setToast(t2("codeCopied"));
        setTimeout(() => setToast(""), 4e3);
      }
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setBusy("");
    }
  }
  function statusLabel(row) {
    if (row.status === "running") return t2("status.running");
    if (row.status === "start_failed") return t2("status.failed");
    return t2("status.stopped");
  }
  const codeQrSvg = (0, import_react3.useMemo)(
    () => lastCode ? encodeCodeQrSvg(lastCode) : "",
    [lastCode]
  );
  if (hostDown) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "sepzok-saas-root", "data-testid": "sepzok-saas-view", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      HostStartPanel,
      {
        status: t2("host.down"),
        startLabel: t2("host.start"),
        failLabel: t2("host.startFailed"),
        hostBase: getHostBase(),
        onStarted: () => {
          setHostDown(false);
          void refresh();
        }
      }
    ) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "sepzok-saas-root", "data-testid": "sepzok-saas-view", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "sepzok-saas-toolbar", children: [
      !creating ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        "button",
        {
          type: "button",
          className: "sepzok-saas-btn sepzok-saas-btn-primary",
          "data-testid": "sepzok-saas-create",
          onClick: () => setCreating(true),
          children: t2("create")
        }
      ) : null,
      toast ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "sepzok-saas-toast", "data-testid": "sepzok-saas-toast", children: toast }) : null
    ] }),
    lastCode ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "div",
      {
        className: "sepzok-saas-code-panel",
        "data-testid": "sepzok-saas-code-panel",
        children: [
          codeQrSvg ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
            "div",
            {
              className: "sepzok-saas-code-qr",
              "data-testid": "sepzok-saas-code-qr",
              role: "img",
              "aria-label": t2("code"),
              dangerouslySetInnerHTML: { __html: codeQrSvg }
            }
          ) : null,
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
            "pre",
            {
              className: "sepzok-saas-code-preview",
              "data-testid": "sepzok-saas-code-preview",
              children: lastCode
            }
          )
        ]
      }
    ) : null,
    creating ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "form",
      {
        className: "sepzok-saas-form",
        "data-testid": "sepzok-saas-form",
        onSubmit: onCreate,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { children: [
            t2("form.name"),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                "data-testid": "sepzok-saas-name",
                value: name2,
                onChange: (e) => setName(e.target.value),
                autoComplete: "off",
                spellCheck: false
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { children: [
            t2("form.origin"),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "input",
              {
                "data-testid": "sepzok-saas-origin",
                value: origin,
                onChange: (e) => setOrigin(e.target.value),
                placeholder: "https://",
                autoComplete: "off",
                spellCheck: false
              }
            )
          ] }),
          formError ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
            "div",
            {
              className: "sepzok-saas-form-error",
              "data-testid": "sepzok-saas-form-error",
              children: formError
            }
          ) : null,
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "sepzok-saas-form-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "submit",
                className: "sepzok-saas-btn sepzok-saas-btn-primary",
                "data-testid": "sepzok-saas-submit",
                disabled: busy === "create",
                children: t2("form.submit")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "sepzok-saas-btn",
                "data-testid": "sepzok-saas-cancel",
                onClick: () => {
                  setCreating(false);
                  setFormError("");
                },
                children: t2("form.cancel")
              }
            )
          ] })
        ]
      }
    ) : null,
    error ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "sepzok-saas-form-error", "data-testid": "sepzok-saas-error", children: error }) : null,
    !loading && rows.length === 0 && !creating ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "sepzok-saas-empty", "data-testid": "sepzok-saas-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: t2("empty") }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { marginTop: 12 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        "button",
        {
          type: "button",
          className: "sepzok-saas-btn sepzok-saas-btn-primary",
          "data-testid": "sepzok-saas-create-empty",
          onClick: () => setCreating(true),
          children: t2("create")
        }
      ) })
    ] }) : null,
    rows.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(LanPick, { value: lanHost, onPick: setLanHost, t: t2 }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("ul", { className: "sepzok-saas-list", "data-testid": "sepzok-saas-list", children: rows.map((row) => {
        const running = row.status === "running";
        const failedAlive = row.status === "start_failed" && row.pidAlive;
        return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "li",
          {
            className: "sepzok-saas-row",
            "data-testid": `sepzok-saas-row-${row.name}`,
            "data-status": row.status,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "sepzok-saas-row-main", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "sepzok-saas-row-name", children: row.name }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                  "div",
                  {
                    className: "sepzok-saas-row-status",
                    "data-testid": `sepzok-saas-status-${row.name}`,
                    children: statusLabel(row)
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "sepzok-saas-row-actions", children: running ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "sepzok-saas-btn",
                    "data-testid": `sepzok-saas-stop-${row.name}`,
                    disabled: busy === `stop:${row.name}`,
                    onClick: () => void onStop(row.name),
                    children: t2("stop")
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "sepzok-saas-btn",
                    "data-testid": `sepzok-saas-code-${row.name}`,
                    disabled: busy === `code:${row.name}`,
                    onClick: () => void onCode(row.name),
                    children: t2("code")
                  }
                )
              ] }) : failedAlive ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "sepzok-saas-btn",
                  "data-testid": `sepzok-saas-stop-${row.name}`,
                  disabled: busy === `stop:${row.name}`,
                  onClick: () => void onStop(row.name),
                  children: t2("stop")
                }
              ) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "sepzok-saas-btn sepzok-saas-btn-primary",
                  "data-testid": `sepzok-saas-start-${row.name}`,
                  disabled: busy === `start:${row.name}`,
                  onClick: () => void onStart(row.name),
                  children: t2("start")
                }
              ) })
            ]
          },
          row.name
        );
      }) })
    ] }) : null
  ] });
}

// src/client/SpaceNodeSection.tsx
var import_react4 = require("react");
var import_jsx_runtime4 = require("react/jsx-runtime");
var NODE_HOME_VIEW_ID = "sepzok-node-home";

// src/client/NodeHomeView.tsx
var import_react5 = require("react");
var import_jsx_runtime5 = require("react/jsx-runtime");
function resolveDataBase() {
  try {
    const raw = String(
      localStorage.getItem("dsh-session-view.dataBase") || ""
    ).trim();
    if (raw) return raw.replace(/\/+$/, "");
  } catch {
  }
  return "http://127.0.0.1:4531";
}
function tileLabel(title) {
  const t2 = String(title || "").trim();
  if (!t2) return "?";
  return t2.slice(0, 1);
}
function hueFor(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = h * 31 + id.charCodeAt(i) >>> 0;
  return `hsl(${h % 360} 42% 42%)`;
}
function NodeHomeView({
  t: t2,
  selectionProjectId,
  fixtureMenus,
  openDetail,
  switchView
}) {
  const spaceId = String(selectionProjectId || "").trim();
  const [menus, setMenus] = (0, import_react5.useState)(
    () => Array.isArray(fixtureMenus) ? fixtureMenus : []
  );
  const [error, setError] = (0, import_react5.useState)("");
  const [stack, setStack] = (0, import_react5.useState)([]);
  const [layout, setLayout] = (0, import_react5.useState)("grid");
  const reload = (0, import_react5.useCallback)(async () => {
    if (Array.isArray(fixtureMenus)) {
      setMenus(fixtureMenus);
      setError("");
      return;
    }
    if (!spaceId) {
      setMenus([]);
      return;
    }
    setError("");
    try {
      const res = await fetch(`${resolveDataBase()}/v1/menus`, {
        headers: { "x-space-id": spaceId, Accept: "application/json" }
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body && (body.title || body.error) || `HTTP ${res.status}`
        );
      }
      const list = Array.isArray(body.menus) ? body.menus : Array.isArray(body) ? body : [];
      setMenus(
        list.map((m) => ({
          id: String(m.id || ""),
          title: String(m.title || m.name || m.id || ""),
          parent: m.parent == null || m.parent === "" ? null : String(m.parent).trim() || null,
          actionId: m.actionId ? String(m.actionId) : m.action_id ? String(m.action_id) : null,
          sequence: Number(m.sequence) || 0
        }))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setMenus([]);
    }
  }, [fixtureMenus, spaceId]);
  (0, import_react5.useEffect)(() => {
    void reload();
  }, [reload]);
  (0, import_react5.useEffect)(() => {
    setStack([]);
  }, [spaceId]);
  const parent = stack.length ? stack[stack.length - 1] : null;
  const children = (0, import_react5.useMemo)(
    () => menus.filter((m) => (m.parent || null) === parent).slice().sort(
      (a, b) => (a.sequence || 0) - (b.sequence || 0) || a.id.localeCompare(b.id)
    ),
    [menus, parent]
  );
  function onOpen(m) {
    const hasKids = menus.some((x) => x.parent === m.id);
    if (hasKids || !m.actionId) {
      setStack((s) => [...s, m.id]);
      return;
    }
    if (m.actionId === "sepzok.action_phone" || m.id === "sepzok.menu_phone") {
      switchView?.("sepzok-phone");
      setStack([]);
      return;
    }
    if (m.actionId === "sepzok.action_desktop" || m.id === "sepzok.menu_desktop") {
      switchView?.("sepzok-desktop");
      setStack([]);
      return;
    }
    openDetail?.({
      surface: "menu",
      projectId: spaceId,
      actionId: m.actionId
    });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
    "div",
    {
      className: "sepzok-node-home",
      "data-testid": "sepzok-node-home",
      "data-layout": layout,
      "data-space": spaceId,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("header", { className: "sepzok-node-home-bar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
            "button",
            {
              type: "button",
              "data-testid": "sepzok-node-home-back",
              disabled: stack.length === 0,
              onClick: () => setStack((s) => s.slice(0, -1)),
              children: t2("home.back")
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
            "div",
            {
              className: "sepzok-node-home-layout",
              role: "group",
              "aria-label": t2("home.layoutAria"),
              "data-testid": "sepzok-node-home-layout",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "sepzok-node-home-layout-btn",
                    "aria-pressed": layout === "grid",
                    "data-testid": "sepzok-node-home-layout-grid",
                    onClick: () => setLayout("grid"),
                    children: t2("home.layoutGrid")
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "sepzok-node-home-layout-btn",
                    "aria-pressed": layout === "list",
                    "data-testid": "sepzok-node-home-layout-list",
                    onClick: () => setLayout("list"),
                    children: t2("home.layoutList")
                  }
                )
              ]
            }
          )
        ] }),
        error ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { role: "alert", "data-testid": "sepzok-node-home-error", children: error }) : null,
        !error && children.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { "data-testid": "sepzok-node-home-empty", children: t2("home.empty") }) : layout === "list" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "sepzok-node-home-list", "data-testid": "sepzok-node-home-list", children: children.map((m) => {
          const drill = menus.some((x) => x.parent === m.id) || !m.actionId;
          return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
            "button",
            {
              type: "button",
              className: "sepzok-node-home-list-row",
              "data-testid": "sepzok-node-home-item",
              "data-menu-id": m.id,
              "data-drill": drill ? "true" : "false",
              onClick: () => onOpen(m),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "sepzok-node-home-list-label", children: m.title }),
                drill ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "sepzok-node-home-list-chevron", "aria-hidden": "true", children: "\u203A" }) : null
              ]
            }
          ) }, m.id);
        }) }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "sepzok-node-home-grid", "data-testid": "sepzok-node-home-grid", children: children.map((m) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "button",
          {
            type: "button",
            className: "sepzok-node-home-tile",
            "data-testid": "sepzok-node-home-item",
            "data-menu-id": m.id,
            onClick: () => onOpen(m),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                "span",
                {
                  className: "sepzok-node-home-glyph",
                  "aria-hidden": "true",
                  style: { background: hueFor(m.id) },
                  children: tileLabel(m.title)
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "sepzok-node-home-label", children: m.title })
            ]
          }
        ) }, m.id)) })
      ]
    }
  );
}

// src/client/PairInboxOverlay.tsx
var import_react6 = require("react");
var import_react_dom = require("react-dom");

// src/client/pairInboxStore.ts
var POLL_MS = 2e3;
var listeners = /* @__PURE__ */ new Set();
var snap = {
  current: null,
  busy: false,
  error: "",
  decided: ""
};
var timer = null;
var polling = false;
function set(next) {
  const merged = { ...snap, ...next };
  if (merged.current?.offer.offer_id === snap.current?.offer.offer_id && merged.current?.serviceName === snap.current?.serviceName && merged.busy === snap.busy && merged.error === snap.error && merged.decided === snap.decided) {
    return;
  }
  snap = merged;
  for (const l of listeners) l();
}
function getPairInboxSnapshot() {
  return snap;
}
function subscribePairInbox(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
async function pollOnce() {
  if (polling || snap.busy) return;
  if (typeof document !== "undefined" && document.hidden) return;
  polling = true;
  try {
    const rows = (await listServices()).filter((r) => r.status === "running");
    for (const row of rows) {
      try {
        const offers = await fetchPairInbox(row.name);
        if (offers[0]) {
          set({ current: { serviceName: row.name, offer: offers[0] } });
          return;
        }
      } catch {
      }
    }
    if (!snap.busy) set({ current: null });
  } catch {
  } finally {
    polling = false;
  }
}
function startPairInbox() {
  if (timer != null) return stopPairInbox;
  void pollOnce();
  timer = window.setInterval(() => void pollOnce(), POLL_MS);
  return stopPairInbox;
}
function stopPairInbox() {
  if (timer != null) window.clearInterval(timer);
  timer = null;
  snap = { current: null, busy: false, error: "", decided: "" };
}
function clearPairDecided() {
  set({ decided: "" });
}
async function decide(kind) {
  const cur = snap.current;
  if (!cur || snap.busy) return;
  set({ busy: true, error: "" });
  try {
    if (kind === "allowed") {
      await acceptPairOffer(cur.serviceName, cur.offer.offer_id);
    } else {
      await rejectPairOffer(cur.serviceName, cur.offer.offer_id);
    }
    set({ current: null, busy: false, decided: kind });
  } catch (e) {
    set({ busy: false, error: e instanceof Error ? e.message : String(e) });
  }
}
var allowPairOffer = () => decide("allowed");
var rejectPairOfferNow = () => decide("rejected");

// src/client/PairInboxOverlay.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
function PairInboxOverlay({ t: t2 }) {
  const snap2 = (0, import_react6.useSyncExternalStore)(
    subscribePairInbox,
    getPairInboxSnapshot,
    getPairInboxSnapshot
  );
  (0, import_react6.useEffect)(() => {
    if (!snap2.decided) return;
    const id = window.setTimeout(clearPairDecided, 4e3);
    return () => window.clearTimeout(id);
  }, [snap2.decided]);
  if (typeof document === "undefined") return null;
  const offer = snap2.current?.offer;
  if (!offer && !snap2.decided) return null;
  return (0, import_react_dom.createPortal)(
    offer ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "div",
      {
        className: "sepzok-saas-pair-modal",
        role: "dialog",
        "aria-modal": "true",
        "data-testid": "sepzok-saas-pair-modal",
        children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "sepzok-saas-pair-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h2", { className: "sepzok-saas-pair-title", children: t2("pair.incomingTitle") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "sepzok-saas-pair-hint", children: t2("pair.hint") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            "p",
            {
              className: "sepzok-saas-pair-name",
              "data-testid": "sepzok-saas-pair-name",
              children: offer.display_name || offer.from_origin
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            "p",
            {
              className: "sepzok-saas-pair-code",
              "data-testid": "sepzok-saas-pair-code",
              children: offer.pair_code
            }
          ),
          snap2.error ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "sepzok-saas-error", role: "alert", children: snap2.error }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "sepzok-saas-pair-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              "button",
              {
                type: "button",
                className: "sepzok-saas-btn sepzok-saas-btn-primary",
                "data-testid": "sepzok-saas-pair-allow",
                disabled: snap2.busy,
                onClick: () => void allowPairOffer(),
                children: t2("pair.allow")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              "button",
              {
                type: "button",
                className: "sepzok-saas-btn",
                "data-testid": "sepzok-saas-pair-reject",
                disabled: snap2.busy,
                onClick: () => void rejectPairOfferNow(),
                children: t2("pair.reject")
              }
            )
          ] })
        ] })
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "p",
      {
        className: "sepzok-saas-pair-toast",
        role: "status",
        "data-testid": "sepzok-saas-pair-toast",
        children: snap2.decided === "allowed" ? t2("pair.allowed") : t2("pair.rejected")
      }
    ),
    document.body
  );
}

// src/client/locales.ts
var LOCALE_NS = "sepzok-saas";
var zh = {
  "space.title": "\u8282\u70B9\u540D\u5355",
  "view.title": "\u968F\u9020\u8282\u70B9",
  "empty": "\u8FD8\u6CA1\u6709\u8282\u70B9",
  "create": "\u65B0\u5EFA\u8282\u70B9",
  "start": "\u542F\u52A8",
  "stop": "\u505C\u6B62",
  "code": "\u8FDE\u63A5\u7801",
  "status.stopped": "\u5DF2\u505C\u6B62",
  "status.running": "\u8FD0\u884C\u4E2D",
  "status.failed": "\u542F\u52A8\u5931\u8D25",
  "form.name": "\u540D\u79F0",
  "form.origin": "https \u5730\u5740",
  "form.lan": "\u5C40\u57DF\u7F51\u5730\u5740",
  "form.submit": "\u521B\u5EFA",
  "form.cancel": "\u53D6\u6D88",
  "form.nameHint": "\u540D\u5B57\u53EA\u4F7F\u7528\u5C0F\u5199\u5B57\u6BCD\u3001\u6570\u5B57\u548C\u8FDE\u5B57\u7B26",
  "codeCopied": "\u8FDE\u63A5\u7801\u5DF2\u590D\u5236",
  "error.load": "\u5217\u8868\u52A0\u8F7D\u5931\u8D25",
  "host.down": "\u672C\u673A\u5BBF\u4E3B\u672A\u542F\u52A8",
  "host.start": "\u542F\u52A8\u5BBF\u4E3B",
  "host.startFailed": "\u5BBF\u4E3B\u542F\u52A8\u5931\u8D25",
  "pair.incomingTitle": "\u8FDE\u63A5\u8BF7\u6C42",
  "pair.allow": "\u5141\u8BB8",
  "pair.reject": "\u62D2\u7EDD",
  "pair.hint": "\u8BF7\u786E\u8BA4\u53CC\u65B9\u914D\u5BF9\u7801\u4E00\u81F4\u540E\u518D\u5141\u8BB8\u3002",
  "pair.allowed": "\u5DF2\u5141\u8BB8\u8FDE\u63A5",
  "pair.rejected": "\u5DF2\u62D2\u7EDD\u8FDE\u63A5",
  "node.section": "\u968F\u9020\u8282\u70B9",
  "node.enable": "\u542F\u7528\u4E3A\u672C\u8282\u70B9",
  "node.openHome": "\u6253\u5F00\u8282\u70B9\u9996\u9875",
  "node.error": "\u8282\u70B9\u64CD\u4F5C\u5931\u8D25",
  "home.title": "\u8282\u70B9\u9996\u9875",
  "home.back": "\u8FD4\u56DE\u4E0A\u4E00\u7EA7",
  "home.empty": "\u8FD8\u6CA1\u6709\u83DC\u5355",
  "home.noSpace": "\u8BF7\u5148\u9009\u62E9\u7A7A\u95F4",
  "home.error": "\u83DC\u5355\u52A0\u8F7D\u5931\u8D25",
  "home.layoutAria": "\u663E\u793A\u65B9\u5F0F",
  "home.layoutGrid": "\u5BAB\u683C",
  "home.layoutList": "\u5217\u8868"
};
var en = {
  "space.title": "Node list",
  "view.title": "Sepzok nodes",
  "empty": "No nodes yet",
  "create": "New node",
  "start": "Start",
  "stop": "Stop",
  "code": "Connection code",
  "status.stopped": "Stopped",
  "status.running": "Running",
  "status.failed": "Start failed",
  "form.name": "Name",
  "form.origin": "https URL",
  "form.lan": "LAN address",
  "form.submit": "Create",
  "form.cancel": "Cancel",
  "form.nameHint": "Use lowercase letters, digits, and hyphens only",
  "codeCopied": "Connection code copied",
  "error.load": "Failed to load list",
  "host.down": "Local host is not running",
  "host.start": "Start host",
  "host.startFailed": "Host start failed",
  "pair.incomingTitle": "Connection request",
  "pair.allow": "Allow",
  "pair.reject": "Reject",
  "pair.hint": "Confirm both sides show the same pair code before allowing.",
  "pair.allowed": "Connection allowed",
  "pair.rejected": "Connection rejected",
  "node.section": "Sepzok node",
  "node.enable": "Enable as node",
  "node.openHome": "Open node home",
  "node.error": "Node action failed",
  "home.title": "Node home",
  "home.back": "Back",
  "home.empty": "No menus yet",
  "home.noSpace": "Select a space first",
  "home.error": "Failed to load menus",
  "home.layoutAria": "Layout",
  "home.layoutGrid": "Grid",
  "home.layoutList": "List"
};

// src/client/styles.css
var styles_default = ".sepzok-saas-root {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 16px 20px 24px;\n  min-height: 100%;\n  box-sizing: border-box;\n  color: #1a1f1c;\n  background: #f7f8f7;\n  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;\n}\n\n.sepzok-saas-toolbar {\n  display: flex;\n  gap: 8px;\n  align-items: center;\n}\n\n.sepzok-saas-lan-row {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.sepzok-saas-btn {\n  appearance: none;\n  min-width: 88px;\n  min-height: 44px;\n  padding: 0 14px;\n  border-radius: 8px;\n  border: 1px solid #c5cdc8;\n  background: #fff;\n  color: #1a1f1c;\n  font-size: 14px;\n  cursor: pointer;\n}\n\n.sepzok-saas-btn:disabled {\n  opacity: 0.5;\n  cursor: not-allowed;\n}\n\n.sepzok-saas-btn-primary {\n  background: #1f6b4a;\n  border-color: #1f6b4a;\n  color: #fff;\n}\n\n.sepzok-saas-empty {\n  padding: 48px 12px;\n  text-align: center;\n  color: #5a635e;\n  font-size: 15px;\n}\n\n.sepzok-saas-list {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  margin: 0;\n  padding: 0;\n  list-style: none;\n}\n\n.sepzok-saas-row {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  padding: 12px 14px;\n  background: #fff;\n  border: 1px solid #e2e6e3;\n  border-radius: 10px;\n}\n\n.sepzok-saas-row-main {\n  flex: 1;\n  min-width: 0;\n}\n\n.sepzok-saas-row-name {\n  font-weight: 600;\n  font-size: 15px;\n}\n\n.sepzok-saas-row-status {\n  font-size: 13px;\n  color: #5a635e;\n  margin-top: 2px;\n}\n\n.sepzok-saas-row-actions {\n  display: flex;\n  gap: 8px;\n  flex-shrink: 0;\n}\n\n.sepzok-saas-row-actions .sepzok-saas-btn {\n  min-width: 72px;\n}\n\n.sepzok-saas-form {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 14px;\n  background: #fff;\n  border: 1px solid #e2e6e3;\n  border-radius: 10px;\n}\n\n.sepzok-saas-form label {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  font-size: 13px;\n  color: #5a635e;\n}\n\n.sepzok-saas-form input {\n  appearance: none;\n  border: 1px solid #c5cdc8;\n  border-radius: 8px;\n  padding: 10px 12px;\n  font-size: 14px;\n  background: #fafbfa;\n  color: #1a1f1c;\n}\n\n.sepzok-saas-form-error {\n  color: #a32020;\n  font-size: 13px;\n}\n\n.sepzok-saas-form-actions {\n  display: flex;\n  gap: 8px;\n}\n\n.sepzok-saas-toast {\n  font-size: 13px;\n  color: #1f6b4a;\n}\n\n.sepzok-saas-code-panel {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 12px;\n  padding: 16px;\n  border-radius: 8px;\n  border: 1px solid #c5cdc8;\n  background: #fff;\n}\n\n.sepzok-saas-code-qr {\n  width: 168px;\n  height: 168px;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n}\n\n.sepzok-saas-code-qr svg {\n  width: 100%;\n  height: 100%;\n  display: block;\n}\n\n.sepzok-saas-code-preview {\n  margin: 0;\n  width: 100%;\n  box-sizing: border-box;\n  padding: 10px 12px;\n  border-radius: 8px;\n  border: 1px solid #e2e6e3;\n  background: #f7f8f7;\n  font-size: 12px;\n  line-height: 1.4;\n  word-break: break-all;\n  white-space: pre-wrap;\n  color: #1a1f1c;\n  user-select: text;\n}\n\n/* Portaled to document.body \u2014 sit above Session Views chrome. */\n.sepzok-saas-pair-modal {\n  position: fixed;\n  inset: 0;\n  z-index: 12000;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 24px;\n  background: color-mix(in srgb, #0f1412 45%, transparent);\n  box-sizing: border-box;\n}\n\n.sepzok-saas-pair-toast {\n  position: fixed;\n  left: 50%;\n  bottom: 28px;\n  transform: translateX(-50%);\n  z-index: 12000;\n  margin: 0;\n  padding: 8px 16px;\n  border-radius: 999px;\n  font-size: 13px;\n  color: #1f6b4a;\n  background: #fff;\n  border: 1px solid #d7ddd9;\n  box-shadow: 0 6px 20px color-mix(in srgb, #0f1412 14%, transparent);\n}\n\n.sepzok-saas-pair-card {\n  width: min(360px, 100%);\n  padding: 20px 18px 16px;\n  border-radius: 12px;\n  background: #fff;\n  border: 1px solid #d7ddd9;\n  box-shadow: 0 12px 40px color-mix(in srgb, #0f1412 18%, transparent);\n}\n\n.sepzok-saas-pair-title {\n  margin: 0 0 8px;\n  font-size: 17px;\n  font-weight: 650;\n}\n\n.sepzok-saas-pair-hint {\n  margin: 0 0 12px;\n  font-size: 13px;\n  color: #5a655e;\n  line-height: 1.4;\n}\n\n.sepzok-saas-pair-name {\n  margin: 0 0 8px;\n  font-size: 14px;\n  color: #1a1f1c;\n}\n\n.sepzok-saas-pair-code {\n  margin: 0 0 16px;\n  font-size: 28px;\n  font-weight: 700;\n  letter-spacing: 0.12em;\n  font-variant-numeric: tabular-nums;\n}\n\n.sepzok-saas-pair-actions {\n  display: flex;\n  gap: 10px;\n}\n\n.sepzok-saas-pair-actions .sepzok-saas-btn {\n  flex: 1;\n  min-width: 0;\n}\n\n.sepzok-saas-space-node {\n  margin: 0 0 16px;\n  padding: 12px 14px;\n  background: #fff;\n  border: 1px solid #e2e6e3;\n  border-radius: 10px;\n}\n\n.sepzok-saas-space-node-title {\n  margin: 0 0 10px;\n  font-size: 15px;\n  font-weight: 650;\n}\n\n.sepzok-saas-space-node-enable {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n}\n\n.sepzok-saas-label {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  font-size: 13px;\n  color: #5a635e;\n}\n\n.sepzok-saas-input {\n  min-height: 40px;\n  padding: 0 12px;\n  border-radius: 8px;\n  border: 1px solid #c5cdc8;\n  font-size: 14px;\n}\n\n.sepzok-saas-space-node-meta {\n  margin: 0 0 10px;\n  font-size: 13px;\n  color: #5a635e;\n}\n\n.sepzok-saas-error {\n  margin: 0 0 8px;\n  color: #a12626;\n  font-size: 13px;\n}\n\n.sepzok-host-start-btn {\n  appearance: none;\n  min-height: 44px;\n  min-width: 96px;\n  margin-top: 8px;\n  padding: 0 16px;\n  border: 1px solid #1f6b4a;\n  border-radius: 8px;\n  background: #1f6b4a;\n  color: #fff;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-host-start-btn:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sepzok-host-start-status {\n  margin: 0;\n  font-size: 14px;\n}\n\n.sepzok-host-start-fail {\n  margin: 8px 0 0;\n  color: #a12626;\n  font-size: 13px;\n}\n\n.sepzok-node-home {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 12px 16px 24px;\n  min-height: 100%;\n  box-sizing: border-box;\n  background: #f7f8f7;\n  color: #1a1f1c;\n}\n\n.sepzok-node-home-bar {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 12px;\n}\n\n.sepzok-node-home-title {\n  margin: 0;\n  font-size: 18px;\n  font-weight: 650;\n}\n\n.sepzok-node-home-back {\n  appearance: none;\n  min-height: 44px;\n  min-width: 72px;\n  padding: 0 12px;\n  border: 1px solid #c5cdc8;\n  border-radius: 10px;\n  background: #fff;\n  color: inherit;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-node-home-back:disabled {\n  opacity: 0.45;\n  cursor: default;\n}\n\n.sepzok-node-home-layout {\n  display: inline-flex;\n  align-items: stretch;\n  min-height: 44px;\n  padding: 2px;\n  border-radius: 10px;\n  background: color-mix(in srgb, #94a3b8 18%, transparent);\n  gap: 2px;\n}\n\n.sepzok-node-home-layout-btn {\n  appearance: none;\n  min-height: 40px;\n  min-width: 72px;\n  padding: 0 14px;\n  border: 0;\n  border-radius: 8px;\n  background: transparent;\n  color: #475569;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-node-home-layout-btn[aria-pressed='true'] {\n  background: #fff;\n  color: #0f172a;\n  box-shadow: 0 1px 2px rgb(15 23 42 / 8%);\n}\n\n.sepzok-node-home-grid {\n  display: grid;\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n  gap: 12px;\n  margin: 0;\n  padding: 0;\n  list-style: none;\n}\n\n.sepzok-node-home-tile {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 8px;\n  width: 100%;\n  min-height: 88px;\n  padding: 12px 8px;\n  border: none;\n  background: transparent;\n  cursor: pointer;\n  color: inherit;\n  font: inherit;\n}\n\n.sepzok-node-home-glyph {\n  width: 52px;\n  height: 52px;\n  border-radius: 14px;\n  display: grid;\n  place-items: center;\n  color: #fff;\n  font-size: 22px;\n  font-weight: 700;\n}\n\n.sepzok-node-home-label {\n  font-size: 12px;\n  text-align: center;\n  line-height: 1.3;\n  word-break: break-word;\n}\n\n.sepzok-node-home-list {\n  list-style: none;\n  margin: 0;\n  padding: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n\n.sepzok-node-home-list-row {\n  appearance: none;\n  width: 100%;\n  min-height: 48px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 10px 14px;\n  border: 1px solid #c5cdc8;\n  border-radius: 10px;\n  background: #fff;\n  color: inherit;\n  font: inherit;\n  text-align: left;\n  cursor: pointer;\n}\n\n.sepzok-node-home-list-label {\n  flex: 1;\n  min-width: 0;\n}\n\n.sepzok-node-home-list-chevron {\n  flex-shrink: 0;\n  color: #64748b;\n}\n\n@media (max-width: 420px) {\n  .sepzok-node-home-grid {\n    grid-template-columns: repeat(4, minmax(0, 1fr));\n    gap: 8px;\n  }\n}\n";

// src/client/index.tsx
var name = "sepzok-dsh-saas";
var inject = [
  "sessionView",
  "slots",
  "sidebarRightTabs",
  "sidebarRight",
  "locale"
];
var SAAS_PROJECT_ID = "sepzok:saas";
var SAAS_VIEW_ID = "sepzok-saas";
var styleMounted = false;
function ensureStyles() {
  if (styleMounted || typeof document === "undefined") return;
  if (document.getElementById("sepzok-dsh-saas-style")) {
    styleMounted = true;
    return;
  }
  const style = document.createElement("style");
  style.id = "sepzok-dsh-saas-style";
  style.textContent = String(styles_default);
  document.head.appendChild(style);
  styleMounted = true;
}
var PAIR_OVERLAY_ID = "sepzok-saas-pair-door";
var currentLocale = null;
var boundT = null;
function t(key) {
  if (boundT) {
    const v = boundT(key);
    if (v && v !== key) return v;
  }
  if (currentLocale?.t) {
    const v = currentLocale.t(LOCALE_NS, key);
    if (v && v !== key) return v;
  }
  return zh[key] || key;
}
function PairOverlayHost() {
  return (0, import_react7.createElement)(PairInboxOverlay, { t });
}
function SaasViewHost() {
  return (0, import_react7.createElement)(SaasView, { t });
}
function NodeHomeHost(props) {
  return (0, import_react7.createElement)(NodeHomeView, {
    t,
    selectionProjectId: props.selectionProjectId,
    openDetail: props.openDetail,
    switchView: props.switchView
  });
}
function apply(ctx) {
  try {
    ensureStyles();
    if (!ctx.locale) {
      throw new Error("sepzok-dsh-saas: missing locale inject");
    }
    if (!ctx.sessionView) {
      throw new Error("sepzok-dsh-saas: missing sessionView inject");
    }
    const sessionView = ctx.sessionView;
    const locale = ctx.locale;
    ctx.effect(() => {
      currentLocale = locale;
      const disposeLocale = locale.register(LOCALE_NS, {
        zh: { ...zh },
        en: { ...en }
      });
      boundT = locale.bind?.(LOCALE_NS) ?? null;
      const unbind = locale.subscribe?.(() => {
        sessionView.refreshContributors?.();
      });
      const titleDispose = sessionView.registerViewTitleLocales?.(SAAS_VIEW_ID, {
        zh: zh["view.title"],
        en: en["view.title"]
      });
      const homeTitleDispose = sessionView.registerViewTitleLocales?.(
        NODE_HOME_VIEW_ID,
        {
          zh: zh["home.title"],
          en: en["home.title"]
        }
      );
      const disposeContributor = sessionView.registerFolderContributor({
        id: "sepzok-saas",
        foldersForProject(projectId) {
          if (projectId !== SAAS_PROJECT_ID) return [];
          return [];
        },
        rootProjects() {
          return [
            {
              id: SAAS_PROJECT_ID,
              title: t("space.title"),
              locked: true,
              availableViewIds: [SAAS_VIEW_ID],
              defaultViewId: SAAS_VIEW_ID
            }
          ];
        }
      });
      const disposeView = sessionView.registerView({
        id: SAAS_VIEW_ID,
        title: t("view.title"),
        order: 40,
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: SaasViewHost
      });
      const disposeHome = sessionView.registerView({
        id: NODE_HOME_VIEW_ID,
        title: t("home.title"),
        order: 41,
        supportsNarrow: true,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: NodeHomeHost
      });
      const disposeAddon = sessionView.registerProjectAddonView?.(NODE_HOME_VIEW_ID);
      sessionView.refreshContributors?.();
      const stopInbox = startPairInbox();
      return () => {
        stopInbox();
        disposeHome();
        disposeView();
        disposeContributor();
        disposeAddon?.();
        if (typeof homeTitleDispose === "function") homeTitleDispose();
        if (typeof titleDispose === "function") titleDispose();
        unbind?.();
        disposeLocale();
        boundT = null;
        currentLocale = null;
      };
    }, "sepzok-dsh-saas: register");
    const slots = ctx.slots;
    if (slots) {
      slots.inject(
        "shell.overlay",
        () => slots.register(
          { name: "shell.overlay", id: PAIR_OVERLAY_ID, order: 90 },
          PairOverlayHost
        )
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : "";
    try {
      ;
      window.__SEPZOK_SAAS_APPLY_ERR = `${message}
${stack || ""}`;
    } catch {
    }
    console.error("sepzok-dsh-saas apply failed", err);
    throw err;
  }
}
		return module.exports;
	}
});

