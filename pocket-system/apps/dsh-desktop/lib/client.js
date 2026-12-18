window.__ModuleLoader__.load({
	id: "sepzok-dsh-desktop",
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
  apply: () => apply,
  closeLightAppStudio: () => closeLightAppStudio,
  inject: () => inject,
  name: () => name,
  openLightAppRunTab: () => openLightAppRunTab,
  openLightAppStudio: () => openLightAppStudio,
  openMineCloudSurface: () => openMineCloudSurface
});
module.exports = __toCommonJS(index_exports);
var import_react18 = require("react");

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
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 700);
  try {
    const res = await fetchImpl(`${root}/__sepzok_dsh/ok`, { signal: ctrl.signal });
    return res.ok ? "up" : "down";
  } catch {
    return "down";
  } finally {
    clearTimeout(timer);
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

// src/client/i18n.ts
var import_react = require("react");

// src/client/locales.ts
var DESKTOP_LOCALE_NS = "sepzok-dsh-desktop";
var zh = {
  "product.name": "\u968F\u9020",
  "view.phone": "\u624B\u673A\u89C6\u56FE",
  "view.desktop": "\u684C\u9762\u89C6\u56FE",
  "view.node": "\u968F\u9020\u8282\u70B9",
  "view.appRun": "\u6253\u5F00\u5E94\u7528",
  "view.studio": "\u8FDB\u5165\u521B\u4F5C\u9875",
  "view.discover": "\u53D1\u73B0",
  "view.settings": "\u8BBE\u7F6E",
  "view.scope": "\u5E94\u7528",
  "node.start": "\u542F\u52A8\u8282\u70B9",
  "node.stop": "\u505C\u6B62\u8282\u70B9",
  "menu.root": "\u968F\u9020",
  "menu.phone": "\u624B\u673A\u89C6\u56FE",
  "menu.desktop": "\u684C\u9762\u89C6\u56FE",
  "menu.node": "\u968F\u9020\u8282\u70B9",
  "menu.create": "\u521B\u5EFA",
  "menu.enterStudio": "\u8FDB\u5165\u521B\u4F5C\u9875",
  "menu.discover": "\u53D1\u73B0",
  "menu.settings": "\u8BBE\u7F6E",
  "menu.actions": "\u52A8\u4F5C",
  "menu.workspace": "\u7F16\u7A0B\u5DE5\u4F5C\u53F0",
  "home.back": "\u8FD4\u56DE\u4E0A\u4E00\u7EA7",
  "home.empty": "\u8FD8\u6CA1\u6709\u9879\u76EE",
  "home.noSpace": "\u8BF7\u5148\u9009\u62E9\u7A7A\u95F4",
  "home.error": "\u7A7A\u95F4\u5185\u5BB9\u52A0\u8F7D\u5931\u8D25",
  "home.layoutAria": "\u663E\u793A\u65B9\u5F0F",
  "home.layoutGrid": "\u5BAB\u683C",
  "home.layoutList": "\u5217\u8868",
  "home.tabsAria": "\u83DC\u5355\u5185\u5BB9",
  "home.tabChildren": "\u4E0B\u7EA7\u83DC\u5355",
  "home.tabView": "\u89C6\u56FE",
  "home.openView": "\u6253\u5F00",
  "folder.mine": "\u6211\u7684",
  "folder.linked": "\u4E92\u8054",
  /** @deprecated use folder.mine */
  "folder.local": "\u6211\u7684",
  /** @deprecated use folder.mine */
  "folder.cloud": "\u6211\u7684",
  "tab.run": "\u8FD0\u884C",
  "tab.mine": "\u6211\u7684",
  "tab.linked": "\u4E92\u8054",
  /** @deprecated use tab.mine */
  "tab.cloud": "\u6211\u7684",
  /** @deprecated use tab.linked */
  "tab.devices": "\u4E92\u8054",
  "frame.home": "\u968F\u9020\u4E3B\u5C4F",
  "frame.desktop": "\u968F\u9020\u684C\u9762",
  "frame.mineApps": "\u6211\u7684\u5E94\u7528",
  "frame.linkedApps": "\u4E92\u8054\u5E94\u7528",
  "frame.mineAdmin": "\u6211\u7684 \xB7 \u7BA1\u7406",
  "frame.linkedAdmin": "\u4E92\u8054 \xB7 \u7BA1\u7406",
  /** @deprecated use frame.mineApps */
  "frame.cloudApps": "\u6211\u7684\u5E94\u7528",
  /** @deprecated use frame.mineAdmin */
  "frame.cloudAdmin": "\u6211\u7684 \xB7 \u7BA1\u7406",
  "frame.studio": "\u521B\u4F5C",
  "nav.aria": "\u624B\u673A\u5BFC\u822A",
  "nav.back": "\u8FD4\u56DE",
  "nav.home": "\u4E3B\u5C4F",
  "nav.recent": "\u6700\u8FD1",
  "nav.reload": "\u5237\u65B0",
  "chrome.newWindow": "\u65B0\u7A97\u53E3",
  "chrome.close": "\u5173\u95ED",
  "chrome.studio": "\u521B\u4F5C",
  "chrome.mineHeading": "\u6211\u7684",
  "chrome.linkedHeading": "\u4E92\u8054",
  /** @deprecated use chrome.mineHeading */
  "chrome.cloudHeading": "\u6211\u7684",
  /** @deprecated use chrome.linkedHeading */
  "chrome.devicesHeading": "\u4E92\u8054",
  "empty.mineApps": "\u8FD8\u6CA1\u6709\u5E94\u7528",
  /** @deprecated use empty.mineApps */
  "empty.localApps": "\u8FD8\u6CA1\u6709\u5E94\u7528",
  "empty.runHint": "\u5728\u5DE6\u4FA7\u4E3B\u5C4F\u6253\u5F00\u5E94\u7528\u540E\uFF0C\u8FD0\u884C\u754C\u9762\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC",
  "group.ungrouped": "\u672A\u5206\u7EC4",
  "chrome.createApp": "\u65B0\u5EFA\u8F7B\u5E94\u7528",
  "chrome.seatModeAria": "\u4E2D\u680F\u6A21\u5F0F",
  "chrome.seatChat": "\u5BF9\u8BDD",
  "chrome.seatCreate": "\u521B\u4F5C",
  /** @deprecated seat segment replaces row enter-create */
  "chrome.enterCreate": "\u8FDB\u5165\u521B\u4F5C",
  "chrome.currentApp": "\u5F53\u524D\uFF1A{name}",
  "chrome.currentAppNone": "\u5F53\u524D\uFF1A\u672A\u9009\u62E9",
  "chrome.createAppPrompt": "\u5E94\u7528\u540D\u79F0",
  "chrome.createAppBusy": "\u6B63\u5728\u521B\u5EFA\u2026",
  "error.needAppId": "\u7F3A\u5C11\u5E94\u7528\u7F16\u53F7",
  "error.needAppName": "\u8BF7\u586B\u5199\u5E94\u7528\u540D\u79F0",
  "error.needAppForCreate": "\u8BF7\u5148\u9009\u62E9\u8981\u521B\u4F5C\u7684\u8F7B\u5E94\u7528",
  "error.createGuestUnavailable": "\u521B\u4F5C\u9875\u4E2D\u680F\u4E0D\u53EF\u7528\uFF1B\u8BF7\u786E\u8BA4 Session Views \u5DF2\u52A0\u8F7D",
  "error.activeAppWrite": "\u5199\u5165\u5F53\u524D\u5E94\u7528\u5931\u8D25",
  "error.createAppFailed": "\u521B\u5EFA\u5E94\u7528\u5931\u8D25",
  "error.developSession": "\u5F00\u53D1\u4F1A\u8BDD\u540C\u6B65\u5931\u8D25\uFF1A{detail}",
  "error.rightTabOpen": "\u6253\u5F00\u53F3\u4FA7\u9875\u5931\u8D25\uFF1A{detail}",
  "error.hostDown": "\u672C\u673A\u5BBF\u4E3B\u672A\u542F\u52A8",
  "chrome.startHost": "\u542F\u52A8\u5BBF\u4E3B",
  "chrome.startHostFailed": "\u5BBF\u4E3B\u542F\u52A8\u5931\u8D25",
  "error.hostStatus": "\u5BBF\u4E3B\u8FD4\u56DE {status}",
  "error.noDataRootConfig": "\u5BBF\u4E3B\u672A\u914D\u7F6E\u6570\u636E\u76EE\u5F55\uFF08dataRoot\uFF09",
  "error.noDataRoot": "\u8FD8\u6CA1\u6709\u6570\u636E\u76EE\u5F55\uFF1B\u8BF7\u5148\u8DD1 npm run dev:dsh-desktop",
  "error.homeLoad": "\u4E3B\u5C4F\u52A0\u8F7D\u5931\u8D25\uFF1B\u8BF7\u786E\u8BA4\u5DF2\u542F\u52A8\u968F\u9020\u7F51\u9875\u5BBF\u4E3B\uFF08npm run dev:dsh-desktop\uFF09",
  "error.desktopLoad": "\u684C\u9762\u52A0\u8F7D\u5931\u8D25\uFF1B\u8BF7\u786E\u8BA4\u5DF2\u542F\u52A8\u968F\u9020\u7F51\u9875\u5BBF\u4E3B\uFF08npm run dev:dsh-desktop\uFF09",
  "error.railLoad": "\u5217\u8868\u52A0\u8F7D\u5931\u8D25\uFF1B\u8BF7\u786E\u8BA4\u5DF2\u542F\u52A8\u968F\u9020\u7F51\u9875\u5BBF\u4E3B\uFF08npm run dev:dsh-desktop\uFF09",
  "error.runLoad": "\u8FD0\u884C\u754C\u9762\u52A0\u8F7D\u5931\u8D25\uFF1B\u8BF7\u786E\u8BA4\u5DF2\u542F\u52A8\u968F\u9020\u7F51\u9875\u5BBF\u4E3B\uFF08npm run dev:dsh-desktop\uFF09",
  "error.adminLoad": "\u7BA1\u7406\u9875\u52A0\u8F7D\u5931\u8D25\uFF1B\u8BF7\u786E\u8BA4\u5DF2\u542F\u52A8\u968F\u9020\u7F51\u9875\u5BBF\u4E3B\uFF08npm run dev:dsh-desktop\uFF09",
  "boot.needSessionView": "sepzok-dsh-desktop \u9700\u8981 dsh-session-view\uFF08\u7F3A\u5C11 sessionView\uFF09",
  "boot.needSlots": "sepzok-dsh-desktop \u9700\u8981 slots\uFF08\u7F3A\u5C11 shell.overlay\uFF09",
  "boot.needSidebar": "sepzok-dsh-desktop \u9700\u8981 sidebarRightTabs / sidebarRight",
  "boot.needLocale": "sepzok-dsh-desktop requires locale"
};
var en = {
  "product.name": "Sepzok",
  "view.phone": "Phone",
  "view.desktop": "Desktop",
  "view.node": "Sepzok node",
  "view.appRun": "Open app",
  "view.studio": "Enter create page",
  "view.discover": "Discover",
  "view.settings": "Settings",
  "view.scope": "Apps",
  "node.start": "Start node",
  "node.stop": "Stop node",
  "menu.root": "Sepzok",
  "menu.phone": "Phone",
  "menu.desktop": "Desktop",
  "menu.node": "Sepzok node",
  "menu.create": "Create",
  "menu.enterStudio": "Enter create page",
  "menu.discover": "Discover",
  "menu.settings": "Settings",
  "menu.actions": "Actions",
  "menu.workspace": "Coding workbench",
  "home.back": "Back",
  "home.empty": "Nothing here yet",
  "home.noSpace": "Select a space first",
  "home.error": "Failed to load space contents",
  "home.layoutAria": "Layout",
  "home.layoutGrid": "Grid",
  "home.layoutList": "List",
  "home.tabsAria": "Menu content",
  "home.tabChildren": "Child menus",
  "home.tabView": "View",
  "home.openView": "Open",
  "folder.mine": "Mine",
  "folder.linked": "Linked",
  /** @deprecated use folder.mine */
  "folder.local": "Mine",
  /** @deprecated use folder.mine */
  "folder.cloud": "Mine",
  "tab.run": "Run",
  "tab.mine": "Mine",
  "tab.linked": "Linked",
  /** @deprecated use tab.mine */
  "tab.cloud": "Mine",
  /** @deprecated use tab.linked */
  "tab.devices": "Linked",
  "frame.home": "Sepzok home",
  "frame.desktop": "Sepzok desktop",
  "frame.mineApps": "My apps",
  "frame.linkedApps": "Linked apps",
  "frame.mineAdmin": "Mine \xB7 Admin",
  "frame.linkedAdmin": "Linked \xB7 Admin",
  /** @deprecated use frame.mineApps */
  "frame.cloudApps": "My apps",
  /** @deprecated use frame.mineAdmin */
  "frame.cloudAdmin": "Mine \xB7 Admin",
  "frame.studio": "Studio",
  "nav.aria": "Phone navigation",
  "nav.back": "Back",
  "nav.home": "Home",
  "nav.recent": "Recents",
  "nav.reload": "Reload",
  "chrome.newWindow": "New window",
  "chrome.close": "Close",
  "chrome.studio": "Studio",
  "chrome.mineHeading": "Mine",
  "chrome.linkedHeading": "Linked",
  /** @deprecated use chrome.mineHeading */
  "chrome.cloudHeading": "Mine",
  /** @deprecated use chrome.linkedHeading */
  "chrome.devicesHeading": "Linked",
  "empty.mineApps": "No apps yet",
  /** @deprecated use empty.mineApps */
  "empty.localApps": "No apps yet",
  "empty.runHint": "Open an app on the home screen; the run view appears here",
  "group.ungrouped": "Ungrouped",
  "chrome.createApp": "New app",
  "chrome.seatModeAria": "Middle column mode",
  "chrome.seatChat": "Chat",
  "chrome.seatCreate": "Create",
  /** @deprecated seat segment replaces row enter-create */
  "chrome.enterCreate": "Enter create",
  "chrome.currentApp": "Current: {name}",
  "chrome.currentAppNone": "Current: none",
  "chrome.createAppPrompt": "App name",
  "chrome.createAppBusy": "Creating\u2026",
  "error.needAppId": "App id is required",
  "error.needAppName": "Enter an app name",
  "error.needAppForCreate": "Select a light app before opening create",
  "error.createGuestUnavailable": "Create column is unavailable; confirm Session Views is loaded",
  "error.activeAppWrite": "Failed to save the current app",
  "error.createAppFailed": "Failed to create the app",
  "error.developSession": "Develop session sync failed: {detail}",
  "error.rightTabOpen": "Could not open the right panel: {detail}",
  "error.hostDown": "Local host is not running",
  "chrome.startHost": "Start host",
  "chrome.startHostFailed": "Host start failed",
  "error.hostStatus": "Host returned {status}",
  "error.noDataRootConfig": "Host has no data directory (dataRoot)",
  "error.noDataRoot": "No data directory yet; run npm run dev:dsh-desktop first",
  "error.homeLoad": "Home failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)",
  "error.desktopLoad": "Desktop failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)",
  "error.railLoad": "List failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)",
  "error.runLoad": "Run view failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)",
  "error.adminLoad": "Admin page failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)",
  "boot.needSessionView": "sepzok-dsh-desktop requires dsh-session-view (missing sessionView)",
  "boot.needSlots": "sepzok-dsh-desktop requires slots (missing shell.overlay)",
  "boot.needSidebar": "sepzok-dsh-desktop requires sidebarRightTabs / sidebarRight",
  "boot.needLocale": "sepzok-dsh-desktop requires locale"
};

// src/client/i18n.ts
function fallbackTranslate(key, params) {
  const template = zh[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name2) => {
    const value = params[name2];
    return value == null ? `{${name2}}` : String(value);
  });
}
var localeFace = null;
var boundT = fallbackTranslate;
function installDesktopLocale(locale) {
  localeFace = locale;
  const dispose = locale.register(DESKTOP_LOCALE_NS, {
    zh: { ...zh },
    en: { ...en }
  });
  boundT = locale.bind(DESKTOP_LOCALE_NS);
  return dispose;
}
function t(key, params) {
  return boundT(key, params);
}
function useT() {
  (0, import_react.useSyncExternalStore)(
    (listener) => localeFace ? localeFace.subscribe(listener) : () => {
    },
    () => localeFace?.getSnapshot().revision ?? 0,
    () => 0
  );
  return t;
}
function subscribeLocale(listener) {
  return localeFace ? localeFace.subscribe(listener) : () => {
  };
}

// src/client/bridgeClient.ts
var HOST_BASE_KEY = "dsh-desktop.hostBase";
var DEFAULT_HOST_BASE = "http://127.0.0.1:5173";
function readKey(key, fallback) {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    return trimmed || fallback;
  } catch {
    return fallback;
  }
}
function getHostBase() {
  return readKey(HOST_BASE_KEY, DEFAULT_HOST_BASE).replace(/\/$/, "");
}
async function fetchJson(url) {
  let res;
  try {
    res = await fetch(url, { method: "GET" });
  } catch {
    throw hostDownError();
  }
  let body = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  if (!res.ok || body.ok === false) {
    const msg = typeof body.error === "string" && body.error || t("error.hostStatus", { status: res.status });
    throw new Error(msg);
  }
  return body;
}
async function fetchLightApps(_root) {
  const body = await fetchJson(`${getHostBase()}/__sepzok_dsh/apps`);
  const apps = Array.isArray(body.apps) ? body.apps : [];
  return apps.map((row) => {
    if (!row || typeof row !== "object") return null;
    const r = row;
    const id = typeof r.id === "string" ? r.id : "";
    if (!id) return null;
    return {
      id,
      name: typeof r.name === "string" && r.name.trim() ? r.name.trim() : id,
      icon: typeof r.icon === "string" && r.icon.trim() ? r.icon.trim() : null,
      updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : 0,
      spaceId: typeof r.spaceId === "string" && r.spaceId.trim() ? r.spaceId.trim() : null,
      quickActions: Array.isArray(r.quickActions) ? r.quickActions.map((qa) => {
        const qid = typeof qa?.id === "string" ? qa.id.trim() : "";
        if (!qid) return null;
        return {
          id: qid,
          label: typeof qa.label === "string" && qa.label.trim() ? qa.label.trim() : void 0
        };
      }).filter((row2) => Boolean(row2)) : []
    };
  }).filter((row) => Boolean(row));
}
async function fetchDataRoot() {
  const body = await fetchJson(`${getHostBase()}/__sepzok_dsh/config`);
  const root = typeof body.dataRoot === "string" ? body.dataRoot.trim() : "";
  if (!root) throw new Error(t("error.noDataRootConfig"));
  return root;
}
async function postJson(url, body) {
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch {
    throw hostDownError();
  }
  let parsed = {};
  try {
    parsed = await res.json();
  } catch {
    parsed = {};
  }
  if (!res.ok || parsed.ok === false) {
    const msg = typeof parsed.error === "string" && parsed.error || t("error.hostStatus", { status: res.status });
    throw new Error(msg);
  }
  return parsed;
}
function parseActive(raw) {
  if (!raw || typeof raw !== "object") return null;
  const row = raw;
  const appId = typeof row.appId === "string" ? row.appId.trim() : "";
  const filesDir = typeof row.filesDir === "string" ? row.filesDir.trim() : "";
  const appRoot = typeof row.appRoot === "string" ? row.appRoot.trim() : "";
  const metaPath = typeof row.metaPath === "string" ? row.metaPath.trim() : "";
  if (!appId || !filesDir || !appRoot || !metaPath) return null;
  return {
    appId,
    name: typeof row.name === "string" && row.name.trim() ? row.name.trim() : appId,
    filesDir,
    appRoot,
    metaPath,
    updatedAt: typeof row.updatedAt === "number" ? row.updatedAt : 0
  };
}
async function setDevelopScope(opts) {
  await postJson(`${getHostBase()}/__sepzok_dsh/develop-session`, {
    mineActive: opts.mineActive === true,
    scope: opts.scope,
    cwd: opts.cwd,
    appId: opts.appId ?? null
  });
}
async function setActiveLightApp(appId) {
  const id = String(appId || "").trim();
  if (!id) throw new Error(t("error.needAppId"));
  const body = await postJson(`${getHostBase()}/__sepzok_dsh/active-app`, { appId: id });
  const active = parseActive(body.active);
  if (!active) throw new Error(t("error.activeAppWrite"));
  return active;
}
async function fetchActiveLightApp() {
  const body = await fetchJson(`${getHostBase()}/__sepzok_dsh/active-app`);
  return parseActive(body.active);
}
async function createLightApp(name2, spaceId) {
  const appName = String(name2 || "").trim();
  if (!appName) throw new Error(t("error.needAppName"));
  const sid = typeof spaceId === "string" && spaceId.trim() ? spaceId.trim() : "sepzok:light-apps";
  const body = await postJson(`${getHostBase()}/__sepzok_dsh/apps`, {
    name: appName,
    spaceId: sid
  });
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) throw new Error(t("error.createAppFailed"));
  const active = parseActive(body.active);
  if (!active) throw new Error(t("error.activeAppWrite"));
  const resolvedName = typeof body.name === "string" && body.name.trim() ? body.name.trim() : appName;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("sepzok-dsh-app-created", {
        detail: { id, name: resolvedName, spaceId: sid }
      })
    );
  }
  return {
    id,
    name: resolvedName,
    spaceId: sid,
    active
  };
}
function buildRunUrl(appId) {
  return `${getHostBase()}/?pocket-dsh-run=${encodeURIComponent(appId)}`;
}
function buildStudioUrl(appId) {
  return `${getHostBase()}/?pocket-dsh-studio=${encodeURIComponent(appId)}`;
}
function buildMineAdminUrl() {
  return `${getHostBase()}/?pocket-dsh-mine-admin=1`;
}
function buildLinkedRailUrl() {
  return `${getHostBase()}/?pocket-dsh-linked-rail=1`;
}
function buildLinkedAdminUrl() {
  return `${getHostBase()}/?pocket-dsh-linked-admin=1`;
}
var DSH_HOME_MESSAGE_SOURCE = "sepzok-dsh-home";
function isDshHomeOpenMineCloudMessage(data) {
  if (!data || typeof data !== "object") return false;
  const row = data;
  return row.source === DSH_HOME_MESSAGE_SOURCE && row.type === "open-mine-cloud";
}
var DSH_PHONE_NAV_SOURCE = "sepzok-dsh-phone-nav";
function postDshPhoneNav(action, target, targetOrigin = "*") {
  if (!target) return;
  try {
    if (typeof window !== "undefined" && target === window) return;
  } catch {
  }
  const message = {
    source: DSH_PHONE_NAV_SOURCE,
    type: "phone-nav",
    action
  };
  target.postMessage(message, targetOrigin);
}

// src/client/appMenus.ts
var LEGACY_SEPZOK_SPACE_ID = "sepzok:light-apps";
var MIGRATE_FLAG = "sepzok-dsh-app-menus-migrated-v1";
var PHONE_MIGRATE_FLAG = "dsh-desktop.migratedSepzokPhoneAppActions.v2";
var APP_ACTION_PREFIX = "sepzok.app.";
var APP_RUN_VIEW_MODE = "sepzok-app-run";
var LEGACY_PHONE_VIEW_MODE = "sepzok-phone";
var LEGACY_APP_ACTION_RES_MODEL = "sepzok.light_app";
var HOST_ACTION_MODE = {
  "sepzok.action_enter_studio": "sepzok-studio",
  "sepzok.action_discover": "sepzok-discover",
  "sepzok.action_settings": "sepzok-settings"
};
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
function appMenuId(appId) {
  return `sepzok.app.${appId}`;
}
function appActionId(appId) {
  return `sepzok.app.${appId}`;
}
async function postJson2(path, spaceId, body) {
  const res = await fetch(`${resolveDataBase()}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Accept: "application/json",
      "x-space-id": spaceId,
      "x-user-id": "admin",
      "x-user-groups": "base.group_system,base.group_user"
    },
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      String(json.title || json.error || `HTTP ${res.status}`)
    );
  }
  return json;
}
async function listMenus(spaceId) {
  const res = await fetch(`${resolveDataBase()}/v1/menus`, {
    headers: {
      Accept: "application/json",
      "x-space-id": spaceId
    }
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return Array.isArray(body.menus) ? body.menus.map((m) => ({ id: String(m.id || "") })) : [];
}
function viewModesOf(action) {
  const raw = action.view_mode;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === "string" && raw.trim()) {
    return raw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  }
  return [];
}
async function listActions(spaceId) {
  const res = await fetch(`${resolveDataBase()}/v1/actions`, {
    headers: {
      Accept: "application/json",
      "x-space-id": spaceId
    }
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`list actions HTTP ${res.status}`);
  }
  return Array.isArray(body.actions) ? body.actions : [];
}
async function ensureSepzokModuleInstalled(spaceId) {
  const sid = String(spaceId || "").trim();
  if (!sid) return;
  const res = await fetch(`${resolveDataBase()}/v1/modules/sepzok/install`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Accept: "application/json",
      "x-space-id": sid,
      "x-user-id": "admin",
      "x-user-groups": "base.group_system,base.group_user"
    },
    body: "{}"
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(
      String(json.title || json.error || `install sepzok HTTP ${res.status}`)
    );
  }
}
async function patchAction(spaceId, actionId, patch) {
  const res = await fetch(
    `${resolveDataBase()}/v1/actions/${encodeURIComponent(actionId)}`,
    {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        Accept: "application/json",
        "x-space-id": spaceId,
        "x-user-id": "admin",
        "x-user-groups": "base.group_system,base.group_user"
      },
      body: JSON.stringify(patch)
    }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      String(json.title || json.error || `HTTP ${res.status}`)
    );
  }
}
async function ensureAppMenu(spaceId, app) {
  const sid = String(spaceId || "").trim();
  const appId = String(app.id || "").trim();
  if (!sid || !appId) return;
  await ensureSepzokModuleInstalled(sid);
  const menuId = appMenuId(appId);
  const actionId = appActionId(appId);
  const existing = await listMenus(sid);
  if (existing.some((m) => m.id === menuId)) return;
  try {
    await postJson2("/v1/actions", sid, {
      id: actionId,
      title: app.name,
      res_model: "sepzok.light_app",
      view_mode: ["sepzok-app-run"],
      domain: []
    });
  } catch {
  }
  await postJson2("/v1/menus", sid, {
    id: menuId,
    title: app.name,
    parent: null,
    sequence: 100,
    actionId
  });
}
async function migrateGlobalAppsToSepzokSpace(apps) {
  try {
    if (typeof localStorage !== "undefined") {
      if (localStorage.getItem(MIGRATE_FLAG) === "1") {
        return { migrated: 0 };
      }
    }
  } catch {
  }
  const list = apps || await fetchLightApps();
  let n = 0;
  for (const app of list) {
    await ensureAppMenu(LEGACY_SEPZOK_SPACE_ID, app);
    n += 1;
  }
  try {
    localStorage.setItem(MIGRATE_FLAG, "1");
  } catch {
  }
  return { migrated: n };
}
async function registerCreatedAppMenu(app, spaceId = LEGACY_SEPZOK_SPACE_ID) {
  await ensureAppMenu(spaceId, app);
}
async function listSpaceIds() {
  const res = await fetch(`${resolveDataBase()}/v1/spaces`, {
    headers: { Accept: "application/json" }
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return [LEGACY_SEPZOK_SPACE_ID];
  const ids = (body.spaces || []).filter((s) => !s.hidden).map((s) => String(s.id || "").trim()).filter(Boolean);
  return ids.length ? ids : [LEGACY_SEPZOK_SPACE_ID];
}
async function migratePhoneActionsInSpace(spaceId) {
  const actions = await listActions(spaceId);
  let patched = 0;
  for (const action of actions) {
    const id = typeof action?.id === "string" ? action.id : "";
    const modes = viewModesOf(action);
    if (!modes.includes(LEGACY_PHONE_VIEW_MODE)) continue;
    let nextModes = null;
    let resModelPatch = {};
    if (id.startsWith(APP_ACTION_PREFIX)) {
      nextModes = modes.map(
        (m) => m === LEGACY_PHONE_VIEW_MODE ? APP_RUN_VIEW_MODE : m
      );
      if (!action.res_model) {
        resModelPatch = { res_model: LEGACY_APP_ACTION_RES_MODEL };
      }
    } else if (HOST_ACTION_MODE[id]) {
      const target = HOST_ACTION_MODE[id];
      nextModes = modes.map(
        (m) => m === LEGACY_PHONE_VIEW_MODE ? target : m
      );
    }
    if (!nextModes) continue;
    await patchAction(spaceId, id, {
      view_mode: nextModes,
      ...resModelPatch
    });
    patched += 1;
  }
  return patched;
}
var SEPZOK_ENSURE_SPACE_IDS = /* @__PURE__ */ new Set(["sepzok:light-apps", "sepzok:saas"]);
async function migratePhoneAppActionsToAppRun(spaceId) {
  try {
    if (typeof localStorage !== "undefined" && localStorage.getItem(PHONE_MIGRATE_FLAG) === "1") {
      return { patched: 0 };
    }
  } catch {
  }
  const ids = spaceId ? [spaceId] : await listSpaceIds();
  let patched = 0;
  for (const id of ids) {
    if (spaceId || SEPZOK_ENSURE_SPACE_IDS.has(id)) {
      await ensureSepzokModuleInstalled(id);
    }
    patched += await migratePhoneActionsInSpace(id);
  }
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(PHONE_MIGRATE_FLAG, "1");
    }
  } catch {
  }
  return { patched };
}

// src/client/CloudAdminTabBody.tsx
var import_react4 = require("react");

// src/client/HostDownNotice.tsx
var import_react3 = require("react");

// ../shared/HostStartPanel.tsx
var import_react2 = require("react");
var import_jsx_runtime = require("react/jsx-runtime");
function HostStartPanel({
  status,
  startLabel,
  failLabel,
  hostBase,
  onStarted,
  testId = "host-down-notice"
}) {
  const [starting, setStarting] = (0, import_react2.useState)(false);
  const [fail, setFail] = (0, import_react2.useState)("");
  async function onStart() {
    setStarting(true);
    setFail("");
    try {
      await startSepzokHost();
      const state2 = await probeSepzokHost(hostBase);
      if (state2 !== "up") {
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

// src/client/HostDownNotice.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var WINDOW_MS = 1500;
function HostDownNotice({ onStarted } = {}) {
  const t2 = useT();
  const [down, setDown] = (0, import_react3.useState)(false);
  (0, import_react3.useEffect)(() => {
    let cancelled = false;
    const base = getHostBase();
    const started = Date.now();
    async function run() {
      while (!cancelled && Date.now() - started < WINDOW_MS) {
        const state2 = await probeSepzokHost(base);
        if (cancelled) return;
        if (state2 === "up") {
          setDown(false);
          return;
        }
        await new Promise((r) => setTimeout(r, 350));
      }
      if (!cancelled) setDown(true);
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, []);
  if (!down) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    HostStartPanel,
    {
      status: t2("error.hostDown"),
      startLabel: t2("chrome.startHost"),
      failLabel: t2("chrome.startHostFailed"),
      hostBase: getHostBase(),
      onStarted: () => {
        setDown(false);
        onStarted?.();
      }
    }
  );
}

// src/client/scopeAdminTabs.ts
var CLOUD_ADMIN_TAB_KIND = "sepzok-cloud-admin";
var CLOUD_ADMIN_TAB_ID = "sepzok-dsh-desktop/cloud-admin";
var LINKED_ADMIN_TAB_KIND = "sepzok-linked-admin";
var LINKED_ADMIN_TAB_ID = "sepzok-dsh-desktop/linked-admin";
function cloudAdminTabDefinition() {
  return {
    id: CLOUD_ADMIN_TAB_ID,
    kind: CLOUD_ADMIN_TAB_KIND,
    priority: "extension",
    title: () => t("tab.mine"),
    guide: []
  };
}
function linkedAdminTabDefinition() {
  return {
    id: LINKED_ADMIN_TAB_ID,
    kind: LINKED_ADMIN_TAB_KIND,
    priority: "extension",
    title: () => t("tab.linked"),
    guide: []
  };
}
function cloudAdminUrl() {
  return buildMineAdminUrl();
}
function linkedAdminUrl() {
  return buildLinkedAdminUrl();
}
var openCloudImpl = null;
var openLinkedImpl = null;
function setCloudAdminTabOpener(fn) {
  openCloudImpl = fn;
}
function setLinkedAdminTabOpener(fn) {
  openLinkedImpl = fn;
}
function openCloudAdminTab() {
  if (!openCloudImpl) {
    return Promise.resolve({ ok: false, error: "cloud admin tab opener unset" });
  }
  return openCloudImpl();
}
function openLinkedAdminTab() {
  if (!openLinkedImpl) {
    return Promise.resolve({ ok: false, error: "linked admin tab opener unset" });
  }
  return openLinkedImpl();
}

// src/client/CloudAdminTabBody.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function CloudAdminTabBody({ useTabInfo }) {
  const t2 = useT();
  const { tab } = useTabInfo();
  const adminUrl = cloudAdminUrl();
  const [frameError, setFrameError] = (0, import_react4.useState)("");
  (0, import_react4.useEffect)(() => {
    setFrameError("");
  }, [adminUrl, tab.navigation?.revision]);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "sepzok-dsh-mine-admin-tab", "data-testid": "cloud-admin-tab", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(HostDownNotice, {}),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "sepzok-dsh-mine-admin-tab-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "sepzok-dsh-runtime-title", children: t2("chrome.mineHeading") }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        "a",
        {
          className: "sepzok-dsh-open-link",
          href: adminUrl,
          target: "_blank",
          rel: "noopener noreferrer",
          "data-testid": "cloud-admin-external",
          children: t2("chrome.newWindow")
        }
      )
    ] }),
    frameError ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "sepzok-dsh-error", "data-testid": "cloud-admin-error", children: frameError }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "iframe",
      {
        className: "sepzok-dsh-mine-admin-frame",
        title: t2("frame.mineAdmin"),
        src: adminUrl,
        "data-testid": "cloud-admin-frame",
        onError: () => setFrameError(t2("error.adminLoad"))
      },
      `${adminUrl}:${tab.navigation?.revision || 0}`
    )
  ] });
}

// src/client/LinkedAdminTabBody.tsx
var import_react5 = require("react");
var import_jsx_runtime4 = require("react/jsx-runtime");
function LinkedAdminTabBody({ useTabInfo }) {
  const t2 = useT();
  const { tab } = useTabInfo();
  const adminUrl = linkedAdminUrl();
  const [frameError, setFrameError] = (0, import_react5.useState)("");
  (0, import_react5.useEffect)(() => {
    setFrameError("");
  }, [adminUrl, tab.navigation?.revision]);
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "sepzok-dsh-mine-admin-tab", "data-testid": "linked-admin-tab", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(HostDownNotice, {}),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "sepzok-dsh-mine-admin-tab-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h2", { className: "sepzok-dsh-runtime-title", children: t2("chrome.linkedHeading") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "a",
        {
          className: "sepzok-dsh-open-link",
          href: adminUrl,
          target: "_blank",
          rel: "noopener noreferrer",
          "data-testid": "linked-admin-external",
          children: t2("chrome.newWindow")
        }
      )
    ] }),
    frameError ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "sepzok-dsh-error", "data-testid": "linked-admin-error", children: frameError }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      "iframe",
      {
        className: "sepzok-dsh-mine-admin-frame",
        title: t2("frame.linkedAdmin"),
        src: adminUrl,
        "data-testid": "linked-admin-frame",
        onError: () => setFrameError(t2("error.adminLoad"))
      },
      `${adminUrl}:${tab.navigation?.revision || 0}`
    )
  ] });
}

// src/client/lightAppsContributor.ts
var LIGHT_APPS_PROJECT_ID = "sepzok:light-apps";
var LIGHT_APP_VIEW_ID = "sepzok-phone";
var SEPZOK_DESKTOP_VIEW_ID = "sepzok-desktop";
var SEPZOK_NODE_VIEW_ID = "sepzok-node";
var SEPZOK_SCOPE_VIEW_ID = "sepzok-scope";
var LOCAL_FOLDER_ID = "sepzok:light-apps:local";
var MINE_FOLDER_ID = LOCAL_FOLDER_ID;
var LINKED_FOLDER_ID = "sepzok:light-apps:linked";
function normalizeScopeFolderId(id) {
  const raw = String(id || "").trim();
  if (raw === LINKED_FOLDER_ID) return LINKED_FOLDER_ID;
  return MINE_FOLDER_ID;
}
var cachedRootPath = null;
var rootPathPromise = null;
async function resolveDataRoot(project) {
  const fromProject = String(project?.path || "").trim();
  if (fromProject) return fromProject;
  if (cachedRootPath) return cachedRootPath;
  if (!rootPathPromise) {
    rootPathPromise = fetchDataRoot().then((root) => {
      cachedRootPath = root;
      return root;
    }).finally(() => {
      rootPathPromise = null;
    });
  }
  return rootPathPromise;
}
function createLightAppsContributor() {
  return {
    id: "sepzok-light-apps",
    foldersForProject() {
      return [];
    },
    rootProjects() {
      return [];
    },
    async itemsForFolder() {
      return [];
    }
  };
}
function prefetchLightAppsDataRoot() {
  return resolveDataRoot(null).then((root) => root).catch(() => null);
}

// src/client/LightAppStudioDialog.tsx
var import_react7 = require("react");

// src/client/studioDialogStore.ts
var import_react6 = require("react");
var listeners = /* @__PURE__ */ new Set();
var state = {
  open: false,
  appId: null
};
function emit() {
  for (const listener of listeners) listener();
}
function setState(next) {
  if (state.open === next.open && state.appId === next.appId) return;
  state = next;
  emit();
}
function getLightAppStudioState() {
  return state;
}
function subscribeLightAppStudio(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function openLightAppStudio(appId) {
  const id = String(appId || "").trim();
  if (!id) throw new Error("appId is required");
  setState({ open: true, appId: id });
}
function closeLightAppStudio() {
  setState({ open: false, appId: null });
}
function useLightAppStudioState() {
  return (0, import_react6.useSyncExternalStore)(
    subscribeLightAppStudio,
    getLightAppStudioState,
    getLightAppStudioState
  );
}

// src/client/LightAppStudioDialog.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
var LIGHT_APP_STUDIO_OVERLAY_ID = "sepzok-dsh-desktop/light-app-studio";
function LightAppStudioDialog() {
  const t2 = useT();
  const { open, appId } = useLightAppStudioState();
  const studioUrl = open && appId ? buildStudioUrl(appId) : "";
  (0, import_react7.useEffect)(() => {
    if (!open) return;
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeLightAppStudio();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!open || !appId || !studioUrl) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "div",
    {
      className: "sepzok-dsh-studio-overlay",
      "data-testid": "light-app-studio-overlay",
      role: "presentation",
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) closeLightAppStudio();
      },
      children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "div",
        {
          className: "sepzok-dsh-studio-dialog",
          role: "dialog",
          "aria-modal": "true",
          "aria-label": t2("chrome.studio"),
          "data-testid": "light-app-studio-dialog",
          "data-app": appId,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("header", { className: "sepzok-dsh-studio-dialog-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h2", { className: "sepzok-dsh-studio-dialog-title", children: t2("chrome.studio") }),
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                "button",
                {
                  type: "button",
                  className: "sepzok-dsh-studio-dialog-close",
                  "aria-label": t2("chrome.close"),
                  "data-testid": "light-app-studio-close",
                  onClick: () => closeLightAppStudio(),
                  children: t2("chrome.close")
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
              "iframe",
              {
                className: "sepzok-dsh-studio-frame",
                title: t2("frame.studio"),
                src: studioUrl,
                "data-testid": "light-app-studio-frame"
              },
              studioUrl
            )
          ]
        }
      )
    }
  );
}

// src/client/LightAppRunTabBody.tsx
var import_react8 = require("react");

// src/client/PhoneNavBar.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
var HOME_NAV = [
  { action: "back", labelKey: "nav.back", testId: "light-app-phone-nav-back" },
  { action: "home", labelKey: "nav.home", testId: "light-app-phone-nav-home" },
  {
    action: "recent",
    labelKey: "nav.recent",
    testId: "light-app-phone-nav-recent"
  },
  {
    action: "reload",
    labelKey: "nav.reload",
    testId: "light-app-phone-nav-reload"
  }
];
var RUN_NAV = [
  { action: "back", labelKey: "nav.back", testId: "light-app-run-nav-back" },
  { action: "home", labelKey: "nav.home", testId: "light-app-run-nav-home" },
  {
    action: "recent",
    labelKey: "nav.recent",
    testId: "light-app-run-nav-recent"
  },
  {
    action: "reload",
    labelKey: "nav.reload",
    testId: "light-app-run-nav-reload"
  }
];
function PhoneNavBar({ iframeRef, surface = "home" }) {
  const t2 = useT();
  const buttons = surface === "run" ? RUN_NAV : HOME_NAV;
  const rootTestId = surface === "run" ? "light-app-run-nav" : "light-app-phone-nav";
  function send(action) {
    postDshPhoneNav(action, iframeRef.current?.contentWindow ?? null);
  }
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "div",
    {
      className: "sepzok-dsh-phone-nav",
      role: "toolbar",
      "aria-label": t2("nav.aria"),
      "data-testid": rootTestId,
      children: buttons.map((row) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "button",
        {
          type: "button",
          className: "sepzok-dsh-phone-nav-btn",
          "data-testid": row.testId,
          onClick: () => send(row.action),
          children: t2(row.labelKey)
        },
        row.action
      ))
    }
  );
}

// src/client/runTab.ts
var LIGHT_APP_RUN_TAB_KIND = "sepzok-light-app-run";
var LIGHT_APP_RUN_TAB_ID = "sepzok-dsh-desktop/light-app-run";
function lightAppRunTabDefinition() {
  return {
    id: LIGHT_APP_RUN_TAB_ID,
    kind: LIGHT_APP_RUN_TAB_KIND,
    priority: "extension",
    title: () => t("tab.run"),
    guide: []
  };
}
function appIdFromRunParams(params) {
  if (!params || typeof params !== "object") return null;
  const raw = params.appId;
  if (typeof raw !== "string") return null;
  const id = raw.trim();
  return id || null;
}
function runUrlForAppId(appId) {
  return buildRunUrl(appId);
}
var openRunTabImpl = null;
function setLightAppRunTabOpener(fn) {
  openRunTabImpl = fn;
}
function openLightAppRunTab(appId, title) {
  const id = String(appId || "").trim();
  if (!id) {
    return Promise.resolve({ ok: false, error: "missing app id" });
  }
  if (!openRunTabImpl) {
    return Promise.resolve({ ok: false, error: "run tab opener unset" });
  }
  return openRunTabImpl(id, typeof title === "string" ? title.trim() : void 0);
}
function titleFromRunParams(params) {
  if (!params || typeof params !== "object") return "";
  const raw = params.title;
  return typeof raw === "string" ? raw.trim() : "";
}

// src/client/LightAppRunTabBody.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
function LightAppRunTabBody({ useTabInfo }) {
  const t2 = useT();
  const { tab } = useTabInfo();
  const appId = appIdFromRunParams(tab.navigation?.params);
  const title = titleFromRunParams(tab.navigation?.params) || t2("tab.run");
  const runUrl = appId ? runUrlForAppId(appId) : "";
  const [frameError, setFrameError] = (0, import_react8.useState)("");
  const iframeRef = (0, import_react8.useRef)(null);
  (0, import_react8.useEffect)(() => {
    setFrameError("");
  }, [runUrl]);
  if (!appId || !runUrl) {
    return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "sepzok-dsh-run-tab", "data-testid": "light-app-run-tab", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "sepzok-dsh-empty", "data-testid": "light-app-run-empty", children: t2("empty.runHint") }) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "sepzok-dsh-run-tab", "data-testid": "light-app-run-tab", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(HostDownNotice, {}),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "sepzok-dsh-run-tab-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h2", { className: "sepzok-dsh-runtime-title", children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
        "a",
        {
          className: "sepzok-dsh-open-link",
          href: runUrl,
          target: "_blank",
          rel: "noopener noreferrer",
          "data-testid": "light-app-open-external",
          children: t2("chrome.newWindow")
        }
      )
    ] }),
    frameError ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "sepzok-dsh-error", "data-testid": "light-app-runtime-error", children: frameError }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
      "div",
      {
        className: "sepzok-dsh-run-tab-phone",
        "data-testid": "light-app-run-phone",
        children: /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "sepzok-dsh-phone-stack", children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "sepzok-dsh-phone-frame", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "iframe",
            {
              ref: iframeRef,
              className: "sepzok-dsh-runtime-frame",
              title: appId,
              src: runUrl,
              "data-testid": "light-app-runtime-frame",
              onError: () => setFrameError(t2("error.runLoad"))
            },
            `${runUrl}:${tab.navigation?.revision || 0}`
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(PhoneNavBar, { iframeRef, surface: "run" })
        ] })
      }
    )
  ] });
}

// src/client/LightAppView.tsx
var import_react12 = require("react");

// src/client/SpaceHomeShell.tsx
var import_react11 = require("react");

// src/client/enterCreateStudio.ts
var boundGuestApi = null;
function setCreateStudioGuestApi(api) {
  boundGuestApi = api;
}
function getCreateStudioGuest() {
  const get = boundGuestApi?.getMainGuest;
  if (typeof get !== "function") return null;
  return get();
}
function subscribeCreateStudioGuest(listener) {
  const sub = boundGuestApi?.subscribeMainGuest;
  if (typeof sub !== "function") return () => {
  };
  return sub(listener);
}
function enterCreateStudio(appId) {
  const id = String(appId || "").trim();
  if (!id) throw new Error(t("error.needAppForCreate"));
  const setGuest = boundGuestApi?.setMainGuest;
  if (typeof setGuest !== "function") {
    throw new Error(t("error.createGuestUnavailable"));
  }
  setGuest({
    url: buildStudioUrl(id),
    label: t("chrome.studio")
  });
}
function leaveCreateStudio() {
  boundGuestApi?.clearMainGuest?.();
}

// src/client/createSeatRequest.ts
var openMineScope = null;
var pendingNeedAppError = false;
var listeners2 = /* @__PURE__ */ new Set();
function emit2() {
  for (const listener of listeners2) listener();
}
function setCreateSeatMineOpener(fn) {
  openMineScope = fn;
}
function subscribeCreateSeatRequest(listener) {
  listeners2.add(listener);
  return () => {
    listeners2.delete(listener);
  };
}
function consumeNeedAppForCreateError() {
  if (!pendingNeedAppError) return false;
  pendingNeedAppError = false;
  return true;
}
function requestCreateSeatFromMenu(appId) {
  const id = String(appId || "").trim();
  if (id) {
    pendingNeedAppError = false;
    enterCreateStudio(id);
    openMineScope?.();
    emit2();
    return;
  }
  pendingNeedAppError = true;
  openMineScope?.();
  emit2();
}

// src/client/SepzokHostSurfaceView.tsx
var import_react9 = require("react");
var import_jsx_runtime8 = require("react/jsx-runtime");
function openSepzokHostSurface(kind, appId) {
  if (kind === "studio") {
    const id = String(appId || "").trim();
    if (!id) {
      throw new Error(t("error.needAppForCreate"));
    }
    enterCreateStudio(id);
    return;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("sepzok-dsh-host-surface", { detail: { kind } })
    );
  }
}
function SepzokHostSurfaceView({ kind, appId }) {
  const translate = useT();
  const [error, setError] = (0, import_react9.useState)("");
  const [hostDown, setHostDown] = (0, import_react9.useState)(false);
  const [attempt, setAttempt] = (0, import_react9.useState)(0);
  (0, import_react9.useEffect)(() => {
    let cancelled = false;
    if (kind !== "studio") {
      try {
        openSepzokHostSurface(kind, appId);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
      return () => {
        cancelled = true;
      };
    }
    setError("");
    const explicit = String(appId || "").trim();
    const run = async () => {
      try {
        let id = explicit;
        if (!id) {
          const active = await fetchActiveLightApp();
          id = String(active?.appId || "").trim();
        }
        if (!id) throw new Error(t("error.needAppForCreate"));
        enterCreateStudio(id);
      } catch (e) {
        if (cancelled) return;
        if (isHostDown(e)) {
          setHostDown(true);
          setError("");
          return;
        }
        setHostDown(false);
        setError(e instanceof Error ? e.message : String(e));
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [kind, appId, attempt]);
  const labelKey = kind === "studio" ? "menu.enterStudio" : kind === "discover" ? "menu.discover" : "menu.settings";
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
    "div",
    {
      className: "sepzok-host-surface",
      "data-testid": `sepzok-host-surface-${kind}`,
      "data-kind": kind,
      style: { padding: 16 },
      children: hostDown ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
        HostStartPanel,
        {
          status: translate("error.hostDown"),
          startLabel: translate("chrome.startHost"),
          failLabel: translate("chrome.startHostFailed"),
          hostBase: getHostBase(),
          onStarted: () => {
            setHostDown(false);
            setAttempt((n) => n + 1);
          }
        }
      ) : error ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { role: "alert", "data-testid": "sepzok-host-surface-error", children: error }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { children: translate(labelKey) })
    }
  );
}

// src/client/spaceHome/menuIds.ts
var SEPZOK_MENU = {
  root: "sepzok.menu_root",
  phone: "sepzok.menu_phone",
  desktop: "sepzok.menu_desktop",
  node: "sepzok.menu_node",
  create: "sepzok.menu_create",
  enterStudio: "sepzok.menu_enter_studio",
  discover: "sepzok.menu_discover",
  settings: "sepzok.menu_settings",
  actions: "sepzok.menu_actions"
};
var SEPZOK_ACTION = {
  phone: "sepzok.action_phone",
  desktop: "sepzok.action_desktop",
  node: "sepzok.action_node",
  enterStudio: "sepzok.action_enter_studio",
  discover: "sepzok.action_discover",
  settings: "sepzok.action_settings"
};
var SEPZOK_VIEW = {
  phone: "sepzok-phone",
  desktop: "sepzok-desktop",
  node: "sepzok-node",
  /** Light-app leaf menus open this view → run tab. */
  appRun: "sepzok-app-run",
  studio: "sepzok-studio",
  discover: "sepzok-discover",
  settings: "sepzok-settings"
};
var SEPZOK_TITLE_KEYS = {
  [SEPZOK_MENU.root]: "menu.root",
  [SEPZOK_MENU.phone]: "menu.phone",
  [SEPZOK_MENU.desktop]: "menu.desktop",
  [SEPZOK_MENU.node]: "menu.node",
  [SEPZOK_MENU.create]: "menu.create",
  [SEPZOK_MENU.enterStudio]: "menu.enterStudio",
  [SEPZOK_MENU.discover]: "menu.discover",
  [SEPZOK_MENU.settings]: "menu.settings",
  [SEPZOK_MENU.actions]: "menu.actions"
};

// src/client/spaceHome/SpaceHomeView.tsx
var import_react10 = require("react");

// src/client/spaceHome/railOrderLite.ts
function railItemKey(kind, id) {
  const raw = String(id || "").trim();
  if (!raw) return "";
  return `${kind}:${raw}`;
}
function parseRailItemKey(key) {
  const m = /^(g|c|m):(.+)$/.exec(String(key || "").trim());
  if (!m) return null;
  return { kind: m[1], id: m[2] };
}
function railLayerId(parentKind = "space", parentId = null) {
  if (parentKind === "group" && parentId) return `group:${parentId}`;
  if (parentKind === "menu" && parentId) return `menu:${parentId}`;
  return "children";
}
function sortSiblings(rows, locale) {
  const list = [...rows];
  const anySeq = list.some((row) => Number.isFinite(Number(row?.sequence)));
  return list.sort((a, b) => {
    if (anySeq) {
      const av = Number.isFinite(Number(a?.sequence)) ? Number(a.sequence) : Number.MAX_SAFE_INTEGER;
      const bv = Number.isFinite(Number(b?.sequence)) ? Number(b.sequence) : Number.MAX_SAFE_INTEGER;
      if (av !== bv) return av - bv;
    }
    return String(a.title || "").localeCompare(String(b.title || ""), locale) || a.key.localeCompare(b.key);
  });
}
function orderSiblingsDefault(siblings, opts = {}) {
  const locale = opts.locale || "zh";
  const layerId = opts.layerId || "children";
  const list = Array.isArray(siblings) ? [...siblings] : [];
  if (layerId !== "children") return sortSiblings(list, locale);
  const groups = list.filter((s) => s.kind === "g" || s.kind === "c");
  const menus = list.filter((s) => s.kind === "m");
  const pinned = sortSiblings(
    groups.filter((s) => s.pinned === true),
    locale
  );
  const unpinned = sortSiblings(
    groups.filter((s) => s.pinned !== true),
    locale
  );
  return [...pinned, ...unpinned, ...sortSiblings(menus, locale)];
}
function applyRailOrder(siblings, savedKeys, opts = {}) {
  const list = Array.isArray(siblings) ? siblings.filter((s) => s && s.key) : [];
  if (!Array.isArray(savedKeys) || savedKeys.length === 0) {
    return orderSiblingsDefault(list, opts);
  }
  const byKey = new Map(list.map((s) => [s.key, s]));
  const ordered = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw of savedKeys) {
    const key = String(raw || "").trim();
    if (!key || seen.has(key)) continue;
    const hit = byKey.get(key);
    if (!hit) continue;
    ordered.push(hit);
    seen.add(key);
  }
  const locale = opts.locale || "zh";
  const rest = list.filter((s) => !seen.has(s.key)).sort(
    (a, b) => String(a.title || "").localeCompare(String(b.title || ""), locale) || a.key.localeCompare(b.key)
  );
  return [...ordered, ...rest];
}
function itemAllowedInLayer(layerId, itemKey) {
  const parsed = parseRailItemKey(itemKey);
  if (!parsed) return false;
  const layer = String(layerId || "").trim();
  if (layer === "children") return true;
  if (layer.startsWith("group:")) return parsed.kind === "g" || parsed.kind === "c";
  if (layer.startsWith("menu:")) return parsed.kind === "m";
  return false;
}

// src/client/spaceHome/spaceHomeContentTabs.mjs
function menuHasKids(menus, id, actionsMenuId) {
  const mid = String(id || "").trim();
  if (!mid) return false;
  if (actionsMenuId && mid === actionsMenuId) return true;
  const list = Array.isArray(menus) ? menus : [];
  return list.some((m) => m && String(m.parent || "") === mid);
}
function buildSpaceHomeLayerTabs(opts = {}) {
  const hasKids = Boolean(opts.hasKids);
  const hasAction = Boolean(opts.hasAction);
  const tabs = [];
  if (hasKids) tabs.push({ id: "children", kind: "children" });
  if (hasAction) tabs.push({ id: "view", kind: "view" });
  return tabs;
}
function defaultSpaceHomeLayerTab(tabs) {
  const list = Array.isArray(tabs) ? tabs : [];
  const children = list.find((t2) => t2.kind === "children");
  if (children) return children.id;
  const view = list.find((t2) => t2.kind === "view");
  return view ? view.id : "children";
}
function resolveMenuOpenMode(opts = {}) {
  if (opts.isShell) {
    return { drill: false, kind: (
      /** @type {'shell'} */
      "shell"
    ) };
  }
  const hasKids = Boolean(opts.hasKids);
  const hasAction = Boolean(opts.hasAction);
  const drill = hasKids || !hasAction;
  return {
    drill,
    kind: (
      /** @type {'folder' | 'menu'} */
      drill ? "folder" : "menu"
    )
  };
}

// src/client/spaceHome/spaceLayer.ts
function resolveDataBase2() {
  try {
    const raw = String(
      localStorage.getItem("dsh-session-view.dataBase") || ""
    ).trim();
    if (raw) return raw.replace(/\/+$/, "");
  } catch {
  }
  return "http://127.0.0.1:4531";
}
async function fetchSpaceTree(spaceId, opts) {
  const sid = String(spaceId || "").trim();
  if (!sid) {
    return { menus: [], groups: [], chats: [], railLayers: {}, quickActions: [] };
  }
  const base = resolveDataBase2();
  const headers = {
    "x-space-id": sid,
    Accept: "application/json"
  };
  const [menusRes, groupsRes, placeRes, railRes] = await Promise.all([
    fetch(`${base}/v1/menus`, { headers }),
    fetch(`${base}/v1/groups`, { headers }),
    fetch(`${base}/v1/entry-placements`, { headers }),
    fetch(`${base}/v1/rail-order`, { headers })
  ]);
  async function readJson(res) {
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        String(body.title || body.error || `HTTP ${res.status}`)
      );
    }
    return body;
  }
  const menusBody = await readJson(menusRes);
  const groupsBody = await readJson(groupsRes);
  const placeBody = await readJson(placeRes);
  const railBody = await readJson(railRes);
  const titleFn = opts?.titleForSepzok || ((id, fallback) => fallback);
  const menus = (Array.isArray(menusBody.menus) ? menusBody.menus : []).map((m) => {
    const id = String(m.id || "");
    const stored = String(m.title || m.name || id || "");
    return {
      id,
      title: SEPZOK_TITLE_KEYS[id] ? titleFn(id, stored) : stored,
      parent: m.parent == null || m.parent === "" ? null : String(m.parent).trim() || null,
      actionId: m.actionId ? String(m.actionId) : m.action_id ? String(m.action_id) : null,
      sequence: Number(m.sequence) || 0
    };
  });
  const groups = (Array.isArray(groupsBody.groups) ? groupsBody.groups : []).map((g) => ({
    id: String(g.id || ""),
    title: String(g.title || g.id || ""),
    parentId: g.parentId == null || g.parentId === "" ? null : String(g.parentId).trim() || null,
    sequence: Number(g.sequence) || 0
  }));
  const chatTitles = /* @__PURE__ */ new Map();
  if (opts?.listChatTitles) {
    const rows = await opts.listChatTitles();
    for (const row of rows) chatTitles.set(row.id, row.title);
  }
  const placements = Array.isArray(placeBody.placements) ? placeBody.placements : [];
  const chats = [];
  for (const p of placements) {
    if (String(p.kind || "") !== "chat") continue;
    const id = String(p.ref || "").trim();
    if (!id) continue;
    chats.push({
      id,
      title: chatTitles.get(id) || id.slice(0, 8),
      groupId: p.groupId == null || p.groupId === "" ? null : String(p.groupId).trim() || null
    });
  }
  const railLayers = railBody.layers && typeof railBody.layers === "object" ? railBody.layers : {};
  const quickActions = opts?.listQuickActions ? await opts.listQuickActions() : [];
  return { menus, groups, chats, railLayers, quickActions };
}
function menuHasKids2(menus, id) {
  return menuHasKids(menus, id, SEPZOK_MENU.actions);
}
function stackMenuLayerMeta(tree, stack) {
  const top = stack[stack.length - 1];
  if (!top || top.kind !== "menu") return null;
  if (top.id === SEPZOK_MENU.actions) {
    return {
      id: top.id,
      title: "actions",
      actionId: null,
      hasKids: true,
      hasAction: false
    };
  }
  const menu = tree.menus.find((m) => m.id === top.id);
  if (!menu) return null;
  const actionId = menu.actionId ? String(menu.actionId).trim() : "";
  return {
    id: menu.id,
    title: menu.title,
    actionId: actionId || null,
    hasKids: menuHasKids2(tree.menus, menu.id),
    hasAction: Boolean(actionId)
  };
}
function toHomeItem(sib, tree) {
  if (sib.kind === "g") {
    return {
      key: sib.key,
      kind: "group",
      id: sib.id,
      title: sib.title,
      drill: true
    };
  }
  if (sib.kind === "c") {
    return {
      key: sib.key,
      kind: "chat",
      id: sib.id,
      title: sib.title,
      drill: false
    };
  }
  if (sib.kind === "m") {
    if (sib.id.startsWith("qa:")) {
      const qa = tree.quickActions.find((q) => q.id === sib.id);
      if (!qa) return null;
      return {
        key: sib.key,
        kind: "quick",
        id: qa.id,
        title: qa.title,
        drill: false,
        appId: qa.appId,
        quickActionId: qa.actionId,
        actionId: null
      };
    }
    const menu = tree.menus.find((m) => m.id === sib.id);
    if (!menu) return null;
    let shellViewId;
    if (menu.id === SEPZOK_MENU.phone) shellViewId = "sepzok-phone";
    if (menu.id === SEPZOK_MENU.desktop) shellViewId = "sepzok-desktop";
    const hasKids = menuHasKids2(tree.menus, menu.id);
    const hasAction = Boolean(menu.actionId);
    const mode = resolveMenuOpenMode({
      hasKids,
      hasAction,
      isShell: Boolean(shellViewId)
    });
    return {
      key: sib.key,
      kind: shellViewId ? "shell" : mode.kind,
      id: menu.id,
      title: menu.title,
      menuId: menu.id,
      actionId: menu.actionId,
      drill: Boolean(mode.drill && !shellViewId),
      shellViewId
    };
  }
  return null;
}
function itemsForStack(tree, stack, locale = "zh") {
  const top = stack[stack.length - 1] || { kind: "space" };
  let layerId = railLayerId("space");
  let siblings = [];
  if (top.kind === "space") {
    layerId = railLayerId("space");
    siblings = [
      ...tree.groups.filter((g) => g.parentId == null).map((g) => ({
        key: railItemKey("g", g.id),
        kind: "g",
        id: g.id,
        title: g.title,
        sequence: g.sequence
      })),
      ...tree.chats.filter((c) => c.groupId == null).map((c) => ({
        key: railItemKey("c", c.id),
        kind: "c",
        id: c.id,
        title: c.title
      })),
      ...tree.menus.filter((m) => m.parent == null).map((m) => ({
        key: railItemKey("m", m.id),
        kind: "m",
        id: m.id,
        title: m.title,
        sequence: m.sequence
      }))
    ];
  } else if (top.kind === "group") {
    layerId = railLayerId("group", top.id);
    siblings = [
      ...tree.groups.filter((g) => g.parentId === top.id).map((g) => ({
        key: railItemKey("g", g.id),
        kind: "g",
        id: g.id,
        title: g.title,
        sequence: g.sequence
      })),
      ...tree.chats.filter((c) => c.groupId === top.id).map((c) => ({
        key: railItemKey("c", c.id),
        kind: "c",
        id: c.id,
        title: c.title
      }))
    ];
  } else if (top.kind === "menu") {
    layerId = railLayerId("menu", top.id);
    if (top.id === SEPZOK_MENU.actions) {
      siblings = tree.quickActions.map((q) => ({
        key: railItemKey("m", q.id),
        kind: "m",
        id: q.id,
        title: q.title
      }));
    } else {
      siblings = tree.menus.filter((m) => m.parent === top.id).map((m) => ({
        key: railItemKey("m", m.id),
        kind: "m",
        id: m.id,
        title: m.title,
        sequence: m.sequence
      }));
    }
  }
  const saved = tree.railLayers[layerId];
  const ordered = applyRailOrder(siblings, saved, { locale, layerId }).filter(
    (s) => itemAllowedInLayer(layerId, s.key)
  );
  return ordered.map((s) => toHomeItem(s, tree)).filter((row) => Boolean(row));
}
function pruneStack(tree, stack) {
  const out = [{ kind: "space" }];
  for (const frame of stack) {
    if (frame.kind === "space") continue;
    if (frame.kind === "group") {
      if (tree.groups.some((g) => g.id === frame.id)) out.push(frame);
      else break;
    } else if (frame.kind === "menu") {
      if (frame.id === SEPZOK_MENU.actions || tree.menus.some((m) => m.id === frame.id)) {
        out.push(frame);
      } else break;
    }
  }
  return out.length ? out : [{ kind: "space" }];
}

// src/client/spaceHome/SpaceHomeView.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
function glyph(title) {
  const t2 = String(title || "").trim();
  return t2 ? t2.slice(0, 1) : "?";
}
function hueFor(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = h * 31 + id.charCodeAt(i) >>> 0;
  return `hsl(${h % 360} 42% 42%)`;
}
function SpaceHomeView({
  t: t2,
  selectionProjectId,
  shell = "phone",
  switchView,
  openDetail,
  openSession,
  listQuickActions,
  listChatTitles,
  onHostSurface,
  titleForSepzok
}) {
  const spaceId = String(selectionProjectId || "").trim();
  const [tree, setTree] = (0, import_react10.useState)(null);
  const [error, setError] = (0, import_react10.useState)("");
  const [stack, setStack] = (0, import_react10.useState)([{ kind: "space" }]);
  const [layout, setLayout] = (0, import_react10.useState)("grid");
  const [layerTab, setLayerTab] = (0, import_react10.useState)("children");
  const reload = (0, import_react10.useCallback)(async () => {
    if (!spaceId) {
      setTree(null);
      return;
    }
    setError("");
    try {
      const next = await fetchSpaceTree(spaceId, {
        titleForSepzok,
        listQuickActions,
        listChatTitles
      });
      setTree(next);
      setStack((prev) => pruneStack(next, prev));
    } catch (e) {
      setError(e instanceof Error ? e.message : t2("home.error"));
      setTree(null);
    }
  }, [spaceId, t2, titleForSepzok, listQuickActions, listChatTitles]);
  (0, import_react10.useEffect)(() => {
    void reload();
  }, [reload]);
  (0, import_react10.useEffect)(() => {
    setStack([{ kind: "space" }]);
  }, [spaceId]);
  const layerMeta = (0, import_react10.useMemo)(() => {
    if (!tree) return null;
    return stackMenuLayerMeta(tree, stack);
  }, [tree, stack]);
  const layerTabs = (0, import_react10.useMemo)(() => {
    if (!layerMeta) return [];
    return buildSpaceHomeLayerTabs({
      hasKids: layerMeta.hasKids,
      hasAction: layerMeta.hasAction
    });
  }, [layerMeta]);
  const showLayerTabs = layerTabs.length > 1;
  (0, import_react10.useEffect)(() => {
    if (!layerMeta) {
      setLayerTab("children");
      return;
    }
    setLayerTab(
      defaultSpaceHomeLayerTab(
        buildSpaceHomeLayerTabs({
          hasKids: layerMeta.hasKids,
          hasAction: layerMeta.hasAction
        })
      )
    );
  }, [layerMeta?.id, layerMeta?.hasKids, layerMeta?.hasAction]);
  const activeLayerTab = layerTabs.some((tab) => tab.id === layerTab) ? layerTab : defaultSpaceHomeLayerTab(layerTabs);
  const items = (0, import_react10.useMemo)(() => {
    if (!tree) return [];
    return itemsForStack(tree, stack);
  }, [tree, stack]);
  function onBack() {
    setStack((s) => s.length <= 1 ? s : s.slice(0, -1));
  }
  function openMenuAction(actionIdRaw) {
    const actionId = String(actionIdRaw || "").trim();
    if (!actionId) return;
    if (actionId === SEPZOK_ACTION.node) {
      onHostSurface?.("node");
      switchView?.(SEPZOK_VIEW.node);
      return;
    }
    if (actionId === SEPZOK_ACTION.enterStudio) {
      onHostSurface?.("studio");
      return;
    }
    if (actionId === SEPZOK_ACTION.discover) {
      onHostSurface?.("discover");
      return;
    }
    if (actionId === SEPZOK_ACTION.settings) {
      onHostSurface?.("settings");
      return;
    }
    if (actionId === SEPZOK_ACTION.phone) {
      switchView?.(SEPZOK_VIEW.phone);
      setStack([{ kind: "space" }]);
      return;
    }
    if (actionId === SEPZOK_ACTION.desktop) {
      switchView?.(SEPZOK_VIEW.desktop);
      setStack([{ kind: "space" }]);
      return;
    }
    openDetail?.({
      surface: "menu",
      projectId: spaceId,
      actionId
    });
  }
  function onOpen(item) {
    if (item.kind === "shell" && item.shellViewId) {
      switchView?.(item.shellViewId);
      setStack([{ kind: "space" }]);
      return;
    }
    if (item.kind === "group") {
      setStack((s) => [...s, { kind: "group", id: item.id }]);
      return;
    }
    if (item.kind === "chat") {
      openSession?.(item.id);
      openDetail?.({
        surface: "session",
        sessionId: item.id,
        projectId: spaceId
      });
      return;
    }
    if (item.kind === "quick" && item.appId && item.quickActionId) {
      openDetail?.({
        surface: "menu",
        projectId: spaceId,
        actionId: `sepzok.quick:${item.appId}:${item.quickActionId}`
      });
      return;
    }
    if (item.drill || item.kind === "folder") {
      setStack((s) => [...s, { kind: "menu", id: item.id }]);
      return;
    }
    const actionId = String(item.actionId || "").trim();
    if (actionId) openMenuAction(actionId);
  }
  function onOpenLayerView() {
    const actionId = String(layerMeta?.actionId || "").trim();
    if (actionId) openMenuAction(actionId);
  }
  if (!spaceId) {
    return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "sepzok-space-home", "data-testid": "sepzok-space-home", children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "sepzok-space-home-empty", children: t2("home.noSpace") }) });
  }
  const showChildren = !showLayerTabs || activeLayerTab === "children" || !layerMeta?.hasAction;
  const showViewPanel = showLayerTabs && activeLayerTab === "view";
  function renderItems() {
    if (error) return null;
    if (showViewPanel) {
      return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
        "div",
        {
          className: "sepzok-space-home-view-panel",
          "data-testid": "sepzok-space-home-view-panel",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "sepzok-space-home-view-title", children: layerMeta?.title || "" }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
              "button",
              {
                type: "button",
                className: "sepzok-space-home-view-open",
                "data-testid": "sepzok-space-home-view-open",
                onClick: onOpenLayerView,
                children: t2("home.openView")
              }
            )
          ]
        }
      );
    }
    if (!showChildren) return null;
    if (items.length === 0) {
      return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "sepzok-space-home-empty", "data-testid": "sepzok-space-home-empty", children: t2("home.empty") });
    }
    if (layout === "list") {
      return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("ul", { className: "sepzok-space-home-list", "data-testid": "sepzok-space-home-list", children: items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
        "button",
        {
          type: "button",
          className: "sepzok-space-home-list-row",
          "data-testid": "sepzok-space-home-item",
          "data-key": item.key,
          "data-kind": item.kind,
          "data-drill": item.drill ? "true" : "false",
          onClick: () => onOpen(item),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "sepzok-space-home-list-label", children: item.title }),
            item.drill ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "sepzok-space-home-list-chevron", "aria-hidden": "true", children: "\u203A" }) : null
          ]
        }
      ) }, item.key)) });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("ul", { className: "sepzok-space-home-grid", "data-testid": "sepzok-space-home-grid", children: items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
      "button",
      {
        type: "button",
        className: "sepzok-space-home-tile",
        "data-testid": "sepzok-space-home-item",
        "data-key": item.key,
        "data-kind": item.kind,
        "data-drill": item.drill ? "true" : "false",
        onClick: () => onOpen(item),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
            "span",
            {
              className: "sepzok-space-home-glyph",
              style: { background: hueFor(item.id) },
              "aria-hidden": "true",
              children: glyph(item.title)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "sepzok-space-home-label", children: item.title })
        ]
      }
    ) }, item.key)) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
    "div",
    {
      className: "sepzok-space-home",
      "data-testid": "sepzok-space-home",
      "data-shell": shell,
      "data-layout": layout,
      "data-space": spaceId,
      "data-layer-tab": showLayerTabs ? activeLayerTab : void 0,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("header", { className: "sepzok-space-home-bar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
            "button",
            {
              type: "button",
              className: "sepzok-space-home-back",
              "data-testid": "sepzok-space-home-back",
              disabled: stack.length <= 1,
              onClick: onBack,
              children: t2("home.back")
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
            "div",
            {
              className: "sepzok-space-home-layout",
              role: "group",
              "aria-label": t2("home.layoutAria"),
              "data-testid": "sepzok-space-home-layout",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "sepzok-space-home-layout-btn",
                    "data-testid": "sepzok-space-home-layout-grid",
                    "aria-pressed": layout === "grid",
                    onClick: () => setLayout("grid"),
                    children: t2("home.layoutGrid")
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "sepzok-space-home-layout-btn",
                    "data-testid": "sepzok-space-home-layout-list",
                    "aria-pressed": layout === "list",
                    onClick: () => setLayout("list"),
                    children: t2("home.layoutList")
                  }
                )
              ]
            }
          )
        ] }),
        showLayerTabs ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          "div",
          {
            className: "sepzok-space-home-tabs",
            role: "tablist",
            "aria-label": t2("home.tabsAria"),
            "data-testid": "sepzok-space-home-tabs",
            children: layerTabs.map((tab) => {
              const selected = tab.id === activeLayerTab;
              const label = tab.kind === "children" ? t2("home.tabChildren") : t2("home.tabView");
              return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                "button",
                {
                  type: "button",
                  role: "tab",
                  className: "sepzok-space-home-tab",
                  "data-testid": `sepzok-space-home-tab-${tab.id}`,
                  "data-tab": tab.id,
                  "aria-selected": selected,
                  onClick: () => setLayerTab(tab.id),
                  children: label
                },
                tab.id
              );
            })
          }
        ) : null,
        error ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          "p",
          {
            className: "sepzok-space-home-error",
            role: "alert",
            "data-testid": "sepzok-space-home-error",
            children: error
          }
        ) : null,
        renderItems()
      ]
    }
  );
}

// src/client/spaceHome/spaceHome.css
var spaceHome_default = ".sepzok-space-home {\n  display: flex;\n  flex-direction: column;\n  min-height: 0;\n  height: 100%;\n  padding: 12px 16px 20px;\n  box-sizing: border-box;\n  background: #f4f6f8;\n  color: #18202a;\n  font: 14px/1.4 system-ui, sans-serif;\n}\n\n.sepzok-space-home-bar {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 12px;\n  margin-bottom: 12px;\n  flex-shrink: 0;\n}\n\n.sepzok-space-home-back {\n  appearance: none;\n  min-height: 44px;\n  min-width: 72px;\n  padding: 0 12px;\n  border: 1px solid #c9d1d9;\n  border-radius: 10px;\n  background: #fff;\n  color: inherit;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-space-home-back:disabled {\n  opacity: 0.45;\n  cursor: default;\n}\n\n.sepzok-space-home-layout {\n  display: inline-flex;\n  align-items: stretch;\n  min-height: 44px;\n  padding: 2px;\n  border-radius: 10px;\n  background: color-mix(in srgb, #94a3b8 18%, transparent);\n  gap: 2px;\n}\n\n.sepzok-space-home-layout-btn {\n  appearance: none;\n  min-height: 40px;\n  min-width: 72px;\n  padding: 0 14px;\n  border: 0;\n  border-radius: 8px;\n  background: transparent;\n  color: #475569;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-space-home-layout-btn[aria-pressed='true'] {\n  background: #fff;\n  color: #0f172a;\n  box-shadow: 0 1px 2px rgb(15 23 42 / 8%);\n}\n\n.sepzok-space-home-error {\n  color: #b42318;\n  margin: 0 0 12px;\n}\n\n.sepzok-space-home-empty {\n  margin: 24px 0;\n  color: #64748b;\n}\n\n.sepzok-space-home-grid {\n  list-style: none;\n  margin: 0;\n  padding: 0;\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));\n  gap: 14px 10px;\n  overflow: auto;\n  min-height: 0;\n}\n\n.sepzok-space-home-tile {\n  appearance: none;\n  width: 100%;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 8px;\n  padding: 4px;\n  border: 0;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-space-home-glyph {\n  width: 56px;\n  height: 56px;\n  border-radius: 14px;\n  display: grid;\n  place-items: center;\n  color: #fff;\n  font-weight: 600;\n  font-size: 20px;\n}\n\n.sepzok-space-home-label {\n  text-align: center;\n  font-size: 12px;\n  line-height: 1.25;\n  word-break: break-word;\n}\n\n.sepzok-space-home-list {\n  list-style: none;\n  margin: 0;\n  padding: 0;\n  overflow: auto;\n  min-height: 0;\n  border: 1px solid #e2e8f0;\n  border-radius: 12px;\n  background: #fff;\n}\n\n.sepzok-space-home-list-row {\n  appearance: none;\n  width: 100%;\n  min-height: 48px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 10px 14px;\n  border: 0;\n  border-bottom: 1px solid #eef2f6;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  text-align: left;\n  cursor: pointer;\n}\n\n.sepzok-space-home-list li:last-child .sepzok-space-home-list-row {\n  border-bottom: 0;\n}\n\n.sepzok-space-home-list-label {\n  flex: 1;\n  min-width: 0;\n}\n\n.sepzok-space-home-list-chevron {\n  color: #94a3b8;\n  font-size: 18px;\n  line-height: 1;\n}\n\n.sepzok-space-home-tabs {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  margin: 0 0 12px;\n  flex-shrink: 0;\n}\n\n.sepzok-space-home-tab {\n  appearance: none;\n  min-height: 36px;\n  min-width: 88px;\n  padding: 0 14px;\n  border: 1px solid #c9d1d9;\n  border-radius: 999px;\n  background: transparent;\n  color: #475569;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-space-home-tab[aria-selected='true'] {\n  background: #0f172a;\n  border-color: #0f172a;\n  color: #fff;\n}\n\n.sepzok-space-home-view-panel {\n  display: flex;\n  flex-direction: column;\n  align-items: flex-start;\n  gap: 16px;\n  padding: 20px 16px;\n  border: 1px solid #e2e8f0;\n  border-radius: 12px;\n  background: #fff;\n  min-height: 120px;\n}\n\n.sepzok-space-home-view-title {\n  margin: 0;\n  font-size: 16px;\n  font-weight: 600;\n  color: #0f172a;\n}\n\n.sepzok-space-home-view-open {\n  appearance: none;\n  min-height: 44px;\n  min-width: 96px;\n  padding: 0 20px;\n  border: 0;\n  border-radius: 10px;\n  background: #0f172a;\n  color: #fff;\n  font: inherit;\n  font-weight: 600;\n  cursor: pointer;\n}\n";

// src/client/SpaceHomeShell.tsx
var spaceHomeStyleMounted = false;
function ensureSpaceHomeStyles() {
  if (spaceHomeStyleMounted || typeof document === "undefined") return;
  if (document.getElementById("sepzok-space-home-style")) {
    spaceHomeStyleMounted = true;
    return;
  }
  const style = document.createElement("style");
  style.id = "sepzok-space-home-style";
  style.textContent = String(spaceHome_default);
  document.head.appendChild(style);
  spaceHomeStyleMounted = true;
}
function SpaceHomeShell({
  shell = "phone",
  selectionProjectId,
  switchView,
  openSession,
  openDetail,
  rows,
  onNode
}) {
  ensureSpaceHomeStyles();
  const t2 = useT();
  const titleForSepzok = (0, import_react11.useCallback)(
    (menuId, fallback) => {
      const key = SEPZOK_TITLE_KEYS[menuId];
      if (!key) return fallback;
      const translated = t2(key);
      return translated && translated !== key ? translated : fallback;
    },
    [t2]
  );
  const listQuickActions = (0, import_react11.useCallback)(async () => {
    const apps = await fetchLightApps();
    const spaceId = String(selectionProjectId || "").trim();
    const out = [];
    for (const app of apps) {
      const metaSpace = String(app.spaceId || "").trim();
      if (metaSpace && spaceId && metaSpace !== spaceId) continue;
      if (!metaSpace && spaceId && spaceId !== "sepzok:light-apps") continue;
      const actions = Array.isArray(app.quickActions) ? app.quickActions : [];
      if (actions.length === 0) continue;
      for (const qa of actions) {
        out.push({
          id: `qa:${app.id}:${qa.id}`,
          title: qa.label || `${app.name} \xB7 ${qa.id}`,
          appId: app.id,
          actionId: qa.id,
          appName: app.name
        });
      }
    }
    return out;
  }, [selectionProjectId]);
  const listChatTitles = (0, import_react11.useCallback)(async () => {
    return (rows || []).map((r) => ({
      id: r.id,
      title: String(r.displayTitle || r.title || r.id)
    }));
  }, [rows]);
  const onHostSurface = (0, import_react11.useCallback)(
    (kind) => {
      if (kind === "node") {
        onNode?.();
        switchView?.(SEPZOK_VIEW.node);
        return;
      }
      if (kind === "studio") {
        void fetchActiveLightApp().then((active) => {
          const id = String(active?.appId || "").trim();
          requestCreateSeatFromMenu(id || null);
        }).catch(() => {
          requestCreateSeatFromMenu(null);
        });
        return;
      }
      openSepzokHostSurface(kind);
    },
    [onNode, switchView]
  );
  const openDetailWrapped = (0, import_react11.useCallback)(
    (target) => {
      const actionId = String(target.actionId || "");
      if (actionId.startsWith("sepzok.quick:")) {
        const parts = actionId.split(":");
        const appId = parts[1] || "";
        if (appId) void openLightAppRunTab(appId);
        return;
      }
      if (actionId.startsWith("sepzok.app.")) {
        const appId = actionId.slice("sepzok.app.".length);
        if (appId) void openLightAppRunTab(appId);
        return;
      }
      openDetail?.(target);
    },
    [openDetail]
  );
  return (0, import_react11.createElement)(SpaceHomeView, {
    t: (key, params) => t2(key, params),
    selectionProjectId,
    shell,
    switchView,
    openDetail: openDetailWrapped,
    openSession,
    listQuickActions,
    listChatTitles,
    onHostSurface,
    titleForSepzok
  });
}

// src/client/LightAppView.tsx
var import_jsx_runtime10 = require("react/jsx-runtime");
function LightAppView({
  rows,
  selectionProjectId,
  switchView,
  openSession,
  openDetail
}) {
  const spaceId = (0, import_react12.useMemo)(
    () => String(selectionProjectId || "").trim() || null,
    [selectionProjectId]
  );
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
    "div",
    {
      className: "sepzok-dsh-split",
      "data-testid": "sepzok-dsh-phone-home",
      "data-view": "sepzok-phone",
      children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sepzok-dsh-split-list-pane", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "sepzok-dsh-phone-stack", children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sepzok-dsh-phone-frame", "data-testid": "sepzok-dsh-phone-frame", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "sepzok-dsh-phone-screen", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
          SpaceHomeShell,
          {
            shell: "phone",
            selectionProjectId: spaceId,
            switchView,
            openSession,
            openDetail,
            rows
          }
        ) }) }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(PhoneNavBar, {})
      ] }) })
    }
  );
}

// src/client/SepzokDesktopView.tsx
var import_jsx_runtime11 = require("react/jsx-runtime");
function SepzokDesktopView({
  selectionProjectId,
  switchView,
  openSession,
  openDetail,
  rows
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
    "div",
    {
      className: "sepzok-dsh-desktop-home",
      "data-testid": "sepzok-dsh-desktop-home",
      "data-view": "sepzok-desktop",
      style: { height: "100%", minHeight: 0, display: "flex", flexDirection: "column" },
      children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        SpaceHomeShell,
        {
          shell: "desktop",
          selectionProjectId,
          switchView,
          openSession,
          openDetail,
          rows
        }
      )
    }
  );
}

// src/client/SepzokAppRunView.tsx
var import_react13 = require("react");
var import_jsx_runtime12 = require("react/jsx-runtime");
function appIdFromAction(actionId) {
  const raw = String(actionId || "").trim();
  if (raw.startsWith("sepzok.app.")) return raw.slice("sepzok.app.".length);
  if (raw.startsWith("sepzok.quick:")) {
    const parts = raw.split(":");
    return parts[1] || "";
  }
  return "";
}
function SepzokAppRunView({ actionId, action }) {
  const t2 = useT();
  const [error, setError] = (0, import_react13.useState)("");
  const [hostDown, setHostDown] = (0, import_react13.useState)(false);
  const [attempt, setAttempt] = (0, import_react13.useState)(0);
  const id = appIdFromAction(
    String(actionId || action?.id || "").trim()
  );
  (0, import_react13.useEffect)(() => {
    if (!id) {
      setError(t2("error.needAppId"));
      return;
    }
    void openLightAppRunTab(id).catch((e) => {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
        return;
      }
      setHostDown(false);
      setError(e instanceof Error ? e.message : String(e));
    });
  }, [id, t2, attempt]);
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
    "div",
    {
      className: "sepzok-app-run",
      "data-testid": "sepzok-app-run",
      "data-app": id || void 0,
      style: { padding: 16 },
      children: hostDown ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
        HostStartPanel,
        {
          status: t2("error.hostDown"),
          startLabel: t2("chrome.startHost"),
          failLabel: t2("chrome.startHostFailed"),
          hostBase: getHostBase(),
          onStarted: () => {
            setHostDown(false);
            setAttempt((n) => n + 1);
          }
        }
      ) : error ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { role: "alert", children: error }) : /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { children: t2("chrome.createAppBusy") })
    }
  );
}

// src/client/SepzokNodeView.tsx
var import_react16 = require("react");

// ../dsh-sepzok-saas/src/client/SpaceNodeSection.tsx
var import_react15 = require("react");

// ../dsh-sepzok-saas/src/client/api.ts
var PREFIX = "/__sepzok_saas";
var HOST_BASE_KEY2 = "dsh-desktop.hostBase";
var DEFAULT_HOST_BASE2 = "http://127.0.0.1:5173";
function getHostBase2() {
  if (typeof window === "undefined") return DEFAULT_HOST_BASE2;
  try {
    const raw = localStorage.getItem(HOST_BASE_KEY2);
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (trimmed) return trimmed.replace(/\/$/, "");
  } catch {
  }
  if (typeof window.location?.port === "string" && window.location.port === "5173") {
    return window.location.origin;
  }
  return DEFAULT_HOST_BASE2;
}
async function req(path, init) {
  const base = getHostBase2();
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
async function listLanCandidates() {
  const body = await req("/lan-candidates");
  return Array.isArray(body.hosts) ? body.hosts.map((h) => String(h)) : [];
}
async function fetchServiceBySpace(spaceId) {
  const body = await req("/by-space", {
    method: "POST",
    body: JSON.stringify({ spaceId })
  });
  return body.service && typeof body.service === "object" ? body.service : null;
}
async function ensureSpaceService(spaceId, httpsOrigin, title) {
  return req("/ensure-space", {
    method: "POST",
    body: JSON.stringify({ spaceId, httpsOrigin, title })
  });
}
async function startServiceBySpace(spaceId, advertiseHost) {
  return req("/start-by-space", {
    method: "POST",
    body: JSON.stringify({ spaceId, advertiseHost })
  });
}
async function stopServiceBySpace(spaceId) {
  return req("/stop-by-space", {
    method: "POST",
    body: JSON.stringify({ spaceId })
  });
}
async function fetchCodeBySpace(spaceId) {
  const body = await req("/code-by-space", {
    method: "POST",
    body: JSON.stringify({ spaceId })
  });
  return String(body.code || "");
}

// ../dsh-sepzok-saas/node_modules/uqr/dist/index.mjs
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

// ../dsh-sepzok-saas/src/client/codeQr.ts
function encodeCodeQrSvg(text) {
  return renderSVG(text, { boostEcc: true, border: 2, pixelSize: 4 });
}

// ../dsh-sepzok-saas/src/client/LanPick.tsx
var import_react14 = require("react");
var import_jsx_runtime13 = require("react/jsx-runtime");
function LanPick({ value, onPick, t: t2 }) {
  const [hosts, setHosts] = (0, import_react14.useState)([]);
  (0, import_react14.useEffect)(() => {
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
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "sepzok-saas-lan", "data-testid": "sepzok-lan-candidates", children: [
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "sepzok-saas-label", children: t2("form.lan") }),
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { className: "sepzok-saas-lan-row", children: hosts.map((host) => /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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

// ../dsh-sepzok-saas/src/client/SpaceNodeSection.tsx
var import_jsx_runtime14 = require("react/jsx-runtime");
var EXCLUDED = /* @__PURE__ */ new Set(["sepzok:saas"]);
var NODE_HOME_VIEW_ID = "sepzok-node-home";
function defaultHttpsOrigin(projectId) {
  const slug = String(projectId || "node").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "node";
  return `https://${slug}.local.sepzok.dev`;
}
function SpaceNodeSection({
  projectId,
  title,
  sessionView,
  switchView,
  openHomeOnEnable = true,
  t: t2
}) {
  const [row, setRow] = (0, import_react15.useState)(null);
  const [error, setError] = (0, import_react15.useState)("");
  const [hostDown, setHostDown] = (0, import_react15.useState)(false);
  const [busy, setBusy] = (0, import_react15.useState)("");
  const [origin, setOrigin] = (0, import_react15.useState)(() => defaultHttpsOrigin(projectId));
  const [code, setCode] = (0, import_react15.useState)("");
  const [lanHost, setLanHost] = (0, import_react15.useState)("");
  const [toast, setToast] = (0, import_react15.useState)("");
  const excluded = EXCLUDED.has(projectId);
  const refresh = (0, import_react15.useCallback)(async () => {
    if (excluded) return;
    setError("");
    try {
      const svc = await fetchServiceBySpace(projectId);
      setRow(svc);
      setHostDown(false);
      if (svc?.httpsOrigin) setOrigin(svc.httpsOrigin);
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setHostDown(false);
        setError(e instanceof Error ? e.message : t2("node.error"));
      }
    }
  }, [excluded, projectId, t2]);
  (0, import_react15.useEffect)(() => {
    void refresh();
  }, [refresh]);
  if (excluded) return null;
  async function onEnable() {
    setBusy("enable");
    setError("");
    try {
      const body = await ensureSpaceService(projectId, origin.trim(), title);
      const svc = body.service;
      setRow({
        name: svc.name,
        httpsOrigin: svc.httpsOrigin,
        spaceId: projectId,
        status: "stopped",
        statusLabel: t2("status.stopped")
      });
      const def = sessionView?.setDefaultViewForProject?.(projectId, NODE_HOME_VIEW_ID);
      if (def && def.ok === false) {
        setError(def.error);
      }
      await startServiceBySpace(projectId, lanHost || void 0);
      await refresh();
      if (openHomeOnEnable !== false) switchView?.(NODE_HOME_VIEW_ID);
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setError(e instanceof Error ? e.message : t2("node.error"));
      }
    } finally {
      setBusy("");
    }
  }
  async function onStart() {
    setBusy("start");
    setError("");
    try {
      await startServiceBySpace(projectId, lanHost || void 0);
      await refresh();
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setError(e instanceof Error ? e.message : t2("node.error"));
      }
    } finally {
      setBusy("");
    }
  }
  async function onStop() {
    setBusy("stop");
    setError("");
    try {
      await stopServiceBySpace(projectId);
      setCode("");
      await refresh();
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setError(e instanceof Error ? e.message : t2("node.error"));
      }
    } finally {
      setBusy("");
    }
  }
  async function onCode() {
    setBusy("code");
    setError("");
    try {
      const next = await fetchCodeBySpace(projectId);
      setCode(next);
      try {
        await navigator.clipboard.writeText(next);
        setToast(t2("codeCopied"));
        window.setTimeout(() => setToast(""), 2e3);
      } catch {
      }
    } catch (e) {
      if (isHostDown(e)) {
        setHostDown(true);
        setError("");
      } else {
        setError(e instanceof Error ? e.message : t2("node.error"));
      }
    } finally {
      setBusy("");
    }
  }
  const running = row?.status === "running";
  const qr = code ? encodeCodeQrSvg(code) : "";
  function statusLabelFor(status) {
    if (status === "running") return t2("status.running");
    if (status === "start_failed") return t2("status.failed");
    if (status === "stopped") return t2("status.stopped");
    return status || "";
  }
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
    "section",
    {
      className: "sepzok-saas-space-node",
      "data-testid": "sepzok-space-node-section",
      "data-space": projectId,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { className: "sepzok-saas-space-node-head", children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("h3", { className: "sepzok-saas-space-node-title", children: t2("node.section") }) }),
        hostDown ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          HostStartPanel,
          {
            status: t2("host.down"),
            startLabel: t2("host.start"),
            failLabel: t2("host.startFailed"),
            hostBase: getHostBase2(),
            onStarted: () => {
              setHostDown(false);
              void refresh();
            }
          }
        ) : null,
        error && !hostDown ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "sepzok-saas-error", role: "alert", "data-testid": "sepzok-space-node-error", children: error }) : null,
        !hostDown && !row ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "sepzok-saas-space-node-enable", children: [
          /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("label", { className: "sepzok-saas-label", children: [
            t2("form.origin"),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              "input",
              {
                className: "sepzok-saas-input",
                "data-testid": "sepzok-space-node-origin",
                value: origin,
                onChange: (e) => setOrigin(e.target.value),
                placeholder: "https://"
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(LanPick, { value: lanHost, onPick: setLanHost, t: t2 }),
          /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
            "button",
            {
              type: "button",
              className: "sepzok-saas-btn sepzok-saas-btn-primary",
              "data-testid": "sepzok-space-node-enable",
              disabled: Boolean(busy) || !origin.trim().startsWith("https://"),
              onClick: () => void onEnable(),
              children: t2("node.enable")
            }
          )
        ] }) : null,
        !hostDown && row ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "sepzok-saas-space-node-body", children: [
          /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("p", { className: "sepzok-saas-space-node-meta", "data-testid": "sepzok-space-node-status", children: [
            row.name,
            " \xB7 ",
            statusLabelFor(row.status)
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("div", { className: "sepzok-saas-toolbar", children: [
            running ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              "button",
              {
                type: "button",
                className: "sepzok-saas-btn",
                "data-testid": "sepzok-space-node-stop",
                disabled: Boolean(busy),
                onClick: () => void onStop(),
                children: t2("stop")
              }
            ) : /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(import_jsx_runtime14.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(LanPick, { value: lanHost, onPick: setLanHost, t: t2 }),
              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                "button",
                {
                  type: "button",
                  className: "sepzok-saas-btn sepzok-saas-btn-primary",
                  "data-testid": "sepzok-space-node-start",
                  disabled: Boolean(busy),
                  onClick: () => void onStart(),
                  children: t2("start")
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              "button",
              {
                type: "button",
                className: "sepzok-saas-btn",
                "data-testid": "sepzok-space-node-code",
                disabled: Boolean(busy) || !running,
                onClick: () => void onCode(),
                children: t2("code")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              "button",
              {
                type: "button",
                className: "sepzok-saas-btn",
                "data-testid": "sepzok-space-node-open-home",
                onClick: () => switchView?.(NODE_HOME_VIEW_ID),
                children: t2("node.openHome")
              }
            )
          ] }),
          code ? /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
            "div",
            {
              className: "sepzok-saas-code-panel",
              "data-testid": "sepzok-space-node-code-panel",
              children: [
                qr ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                  "div",
                  {
                    className: "sepzok-saas-code-qr",
                    "data-testid": "sepzok-space-node-code-qr",
                    dangerouslySetInnerHTML: { __html: qr }
                  }
                ) : null,
                /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                  "pre",
                  {
                    className: "sepzok-saas-code-preview",
                    "data-testid": "sepzok-space-node-code-preview",
                    children: code
                  }
                )
              ]
            }
          ) : null,
          toast ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("p", { className: "sepzok-saas-toast", "data-testid": "sepzok-space-node-toast", children: toast }) : null
        ] }) : null
      ]
    }
  );
}

// ../dsh-sepzok-saas/src/client/locales.ts
var LOCALE_NS = "sepzok-saas";
var zh2 = {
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
var en2 = {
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

// ../dsh-sepzok-saas/src/client/styles.css
var styles_default = ".sepzok-saas-root {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 16px 20px 24px;\n  min-height: 100%;\n  box-sizing: border-box;\n  color: #1a1f1c;\n  background: #f7f8f7;\n  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;\n}\n\n.sepzok-saas-toolbar {\n  display: flex;\n  gap: 8px;\n  align-items: center;\n}\n\n.sepzok-saas-lan-row {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.sepzok-saas-btn {\n  appearance: none;\n  min-width: 88px;\n  min-height: 44px;\n  padding: 0 14px;\n  border-radius: 8px;\n  border: 1px solid #c5cdc8;\n  background: #fff;\n  color: #1a1f1c;\n  font-size: 14px;\n  cursor: pointer;\n}\n\n.sepzok-saas-btn:disabled {\n  opacity: 0.5;\n  cursor: not-allowed;\n}\n\n.sepzok-saas-btn-primary {\n  background: #1f6b4a;\n  border-color: #1f6b4a;\n  color: #fff;\n}\n\n.sepzok-saas-empty {\n  padding: 48px 12px;\n  text-align: center;\n  color: #5a635e;\n  font-size: 15px;\n}\n\n.sepzok-saas-list {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  margin: 0;\n  padding: 0;\n  list-style: none;\n}\n\n.sepzok-saas-row {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  padding: 12px 14px;\n  background: #fff;\n  border: 1px solid #e2e6e3;\n  border-radius: 10px;\n}\n\n.sepzok-saas-row-main {\n  flex: 1;\n  min-width: 0;\n}\n\n.sepzok-saas-row-name {\n  font-weight: 600;\n  font-size: 15px;\n}\n\n.sepzok-saas-row-status {\n  font-size: 13px;\n  color: #5a635e;\n  margin-top: 2px;\n}\n\n.sepzok-saas-row-actions {\n  display: flex;\n  gap: 8px;\n  flex-shrink: 0;\n}\n\n.sepzok-saas-row-actions .sepzok-saas-btn {\n  min-width: 72px;\n}\n\n.sepzok-saas-form {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 14px;\n  background: #fff;\n  border: 1px solid #e2e6e3;\n  border-radius: 10px;\n}\n\n.sepzok-saas-form label {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  font-size: 13px;\n  color: #5a635e;\n}\n\n.sepzok-saas-form input {\n  appearance: none;\n  border: 1px solid #c5cdc8;\n  border-radius: 8px;\n  padding: 10px 12px;\n  font-size: 14px;\n  background: #fafbfa;\n  color: #1a1f1c;\n}\n\n.sepzok-saas-form-error {\n  color: #a32020;\n  font-size: 13px;\n}\n\n.sepzok-saas-form-actions {\n  display: flex;\n  gap: 8px;\n}\n\n.sepzok-saas-toast {\n  font-size: 13px;\n  color: #1f6b4a;\n}\n\n.sepzok-saas-code-panel {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 12px;\n  padding: 16px;\n  border-radius: 8px;\n  border: 1px solid #c5cdc8;\n  background: #fff;\n}\n\n.sepzok-saas-code-qr {\n  width: 168px;\n  height: 168px;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n}\n\n.sepzok-saas-code-qr svg {\n  width: 100%;\n  height: 100%;\n  display: block;\n}\n\n.sepzok-saas-code-preview {\n  margin: 0;\n  width: 100%;\n  box-sizing: border-box;\n  padding: 10px 12px;\n  border-radius: 8px;\n  border: 1px solid #e2e6e3;\n  background: #f7f8f7;\n  font-size: 12px;\n  line-height: 1.4;\n  word-break: break-all;\n  white-space: pre-wrap;\n  color: #1a1f1c;\n  user-select: text;\n}\n\n/* Portaled to document.body \u2014 sit above Session Views chrome. */\n.sepzok-saas-pair-modal {\n  position: fixed;\n  inset: 0;\n  z-index: 12000;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 24px;\n  background: color-mix(in srgb, #0f1412 45%, transparent);\n  box-sizing: border-box;\n}\n\n.sepzok-saas-pair-toast {\n  position: fixed;\n  left: 50%;\n  bottom: 28px;\n  transform: translateX(-50%);\n  z-index: 12000;\n  margin: 0;\n  padding: 8px 16px;\n  border-radius: 999px;\n  font-size: 13px;\n  color: #1f6b4a;\n  background: #fff;\n  border: 1px solid #d7ddd9;\n  box-shadow: 0 6px 20px color-mix(in srgb, #0f1412 14%, transparent);\n}\n\n.sepzok-saas-pair-card {\n  width: min(360px, 100%);\n  padding: 20px 18px 16px;\n  border-radius: 12px;\n  background: #fff;\n  border: 1px solid #d7ddd9;\n  box-shadow: 0 12px 40px color-mix(in srgb, #0f1412 18%, transparent);\n}\n\n.sepzok-saas-pair-title {\n  margin: 0 0 8px;\n  font-size: 17px;\n  font-weight: 650;\n}\n\n.sepzok-saas-pair-hint {\n  margin: 0 0 12px;\n  font-size: 13px;\n  color: #5a655e;\n  line-height: 1.4;\n}\n\n.sepzok-saas-pair-name {\n  margin: 0 0 8px;\n  font-size: 14px;\n  color: #1a1f1c;\n}\n\n.sepzok-saas-pair-code {\n  margin: 0 0 16px;\n  font-size: 28px;\n  font-weight: 700;\n  letter-spacing: 0.12em;\n  font-variant-numeric: tabular-nums;\n}\n\n.sepzok-saas-pair-actions {\n  display: flex;\n  gap: 10px;\n}\n\n.sepzok-saas-pair-actions .sepzok-saas-btn {\n  flex: 1;\n  min-width: 0;\n}\n\n.sepzok-saas-space-node {\n  margin: 0 0 16px;\n  padding: 12px 14px;\n  background: #fff;\n  border: 1px solid #e2e6e3;\n  border-radius: 10px;\n}\n\n.sepzok-saas-space-node-title {\n  margin: 0 0 10px;\n  font-size: 15px;\n  font-weight: 650;\n}\n\n.sepzok-saas-space-node-enable {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n}\n\n.sepzok-saas-label {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  font-size: 13px;\n  color: #5a635e;\n}\n\n.sepzok-saas-input {\n  min-height: 40px;\n  padding: 0 12px;\n  border-radius: 8px;\n  border: 1px solid #c5cdc8;\n  font-size: 14px;\n}\n\n.sepzok-saas-space-node-meta {\n  margin: 0 0 10px;\n  font-size: 13px;\n  color: #5a635e;\n}\n\n.sepzok-saas-error {\n  margin: 0 0 8px;\n  color: #a12626;\n  font-size: 13px;\n}\n\n.sepzok-host-start-btn {\n  appearance: none;\n  min-height: 44px;\n  min-width: 96px;\n  margin-top: 8px;\n  padding: 0 16px;\n  border: 1px solid #1f6b4a;\n  border-radius: 8px;\n  background: #1f6b4a;\n  color: #fff;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-host-start-btn:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sepzok-host-start-status {\n  margin: 0;\n  font-size: 14px;\n}\n\n.sepzok-host-start-fail {\n  margin: 8px 0 0;\n  color: #a12626;\n  font-size: 13px;\n}\n\n.sepzok-node-home {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 12px 16px 24px;\n  min-height: 100%;\n  box-sizing: border-box;\n  background: #f7f8f7;\n  color: #1a1f1c;\n}\n\n.sepzok-node-home-bar {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 12px;\n}\n\n.sepzok-node-home-title {\n  margin: 0;\n  font-size: 18px;\n  font-weight: 650;\n}\n\n.sepzok-node-home-back {\n  appearance: none;\n  min-height: 44px;\n  min-width: 72px;\n  padding: 0 12px;\n  border: 1px solid #c5cdc8;\n  border-radius: 10px;\n  background: #fff;\n  color: inherit;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-node-home-back:disabled {\n  opacity: 0.45;\n  cursor: default;\n}\n\n.sepzok-node-home-layout {\n  display: inline-flex;\n  align-items: stretch;\n  min-height: 44px;\n  padding: 2px;\n  border-radius: 10px;\n  background: color-mix(in srgb, #94a3b8 18%, transparent);\n  gap: 2px;\n}\n\n.sepzok-node-home-layout-btn {\n  appearance: none;\n  min-height: 40px;\n  min-width: 72px;\n  padding: 0 14px;\n  border: 0;\n  border-radius: 8px;\n  background: transparent;\n  color: #475569;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-node-home-layout-btn[aria-pressed='true'] {\n  background: #fff;\n  color: #0f172a;\n  box-shadow: 0 1px 2px rgb(15 23 42 / 8%);\n}\n\n.sepzok-node-home-grid {\n  display: grid;\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n  gap: 12px;\n  margin: 0;\n  padding: 0;\n  list-style: none;\n}\n\n.sepzok-node-home-tile {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 8px;\n  width: 100%;\n  min-height: 88px;\n  padding: 12px 8px;\n  border: none;\n  background: transparent;\n  cursor: pointer;\n  color: inherit;\n  font: inherit;\n}\n\n.sepzok-node-home-glyph {\n  width: 52px;\n  height: 52px;\n  border-radius: 14px;\n  display: grid;\n  place-items: center;\n  color: #fff;\n  font-size: 22px;\n  font-weight: 700;\n}\n\n.sepzok-node-home-label {\n  font-size: 12px;\n  text-align: center;\n  line-height: 1.3;\n  word-break: break-word;\n}\n\n.sepzok-node-home-list {\n  list-style: none;\n  margin: 0;\n  padding: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n\n.sepzok-node-home-list-row {\n  appearance: none;\n  width: 100%;\n  min-height: 48px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 10px 14px;\n  border: 1px solid #c5cdc8;\n  border-radius: 10px;\n  background: #fff;\n  color: inherit;\n  font: inherit;\n  text-align: left;\n  cursor: pointer;\n}\n\n.sepzok-node-home-list-label {\n  flex: 1;\n  min-width: 0;\n}\n\n.sepzok-node-home-list-chevron {\n  flex-shrink: 0;\n  color: #64748b;\n}\n\n@media (max-width: 420px) {\n  .sepzok-node-home-grid {\n    grid-template-columns: repeat(4, minmax(0, 1fr));\n    gap: 8px;\n  }\n}\n";

// src/client/SepzokNodeView.tsx
var import_jsx_runtime15 = require("react/jsx-runtime");
var saasStyleMounted = false;
function ensureSaasStyles() {
  if (saasStyleMounted || typeof document === "undefined") return;
  if (document.getElementById("sepzok-dsh-saas-style")) {
    saasStyleMounted = true;
    return;
  }
  const style = document.createElement("style");
  style.id = "sepzok-dsh-saas-style";
  style.textContent = String(styles_default);
  document.head.appendChild(style);
  saasStyleMounted = true;
}
function SepzokNodeView({
  selectionProjectId,
  switchView,
  sessionView
}) {
  const hostT = useT();
  const spaceId = String(selectionProjectId || "").trim();
  (0, import_react16.useEffect)(() => {
    ensureSaasStyles();
  }, []);
  function t2(key) {
    const fromHost = hostT(key);
    if (fromHost && fromHost !== key) return fromHost;
    return zh2[key] || en2[key] || key;
  }
  if (!spaceId) {
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { className: "sepzok-node-view", "data-testid": "sepzok-node-view", children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("p", { children: hostT("home.noSpace") }) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    "div",
    {
      className: "sepzok-node-view",
      "data-testid": "sepzok-node-view",
      "data-space": spaceId,
      "data-locale-ns": LOCALE_NS,
      children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
        SpaceNodeSection,
        {
          projectId: spaceId,
          sessionView,
          switchView,
          openHomeOnEnable: false,
          t: t2
        }
      )
    }
  );
}

// src/client/moduleNodeLifecycle.ts
var SEPZOK_MODULE_ID = "sepzok";
var SAAS_SPACE = "sepzok:saas";
function resolveDataBase3() {
  try {
    const raw = String(
      localStorage.getItem("dsh-session-view.dataBase") || ""
    ).trim();
    if (raw) return raw.replace(/\/+$/, "");
  } catch {
  }
  return "http://127.0.0.1:4531";
}
async function spaceHasSepzok(spaceId) {
  const base = resolveDataBase3();
  const res = await fetch(`${base}/v1/modules`, {
    headers: {
      "x-user-id": "admin",
      "x-user-groups": "base.group_system,base.group_user",
      "x-space-id": spaceId
    }
  });
  if (!res.ok) return true;
  const body = await res.json().catch(() => ({}));
  const rows = Array.isArray(body.modules) ? body.modules : [];
  return rows.some(
    (m) => m?.id === SEPZOK_MODULE_ID && m.state === "installed"
  );
}
async function reconcileSpaceNodeWorkers() {
  let services;
  try {
    services = await listServices();
  } catch {
    return;
  }
  for (const svc of services) {
    const spaceId = String(svc.spaceId || "").trim();
    if (!spaceId || spaceId === SAAS_SPACE) continue;
    let installed = true;
    try {
      installed = await spaceHasSepzok(spaceId);
    } catch {
      continue;
    }
    if (installed) continue;
    try {
      await stopServiceBySpace(spaceId);
    } catch {
    }
  }
}
var INTERVAL_MS = 6e4;
function startModuleNodeLifecycle() {
  void reconcileSpaceNodeWorkers();
  const id = window.setInterval(() => {
    void reconcileSpaceNodeWorkers();
  }, INTERVAL_MS);
  return () => window.clearInterval(id);
}

// src/client/SepzokScopeView.tsx
var import_react17 = require("react");

// src/client/sepzokScopeBind.ts
var boundSessionView = null;
function setSepzokSessionView(sv) {
  boundSessionView = sv;
}
function applySv(bindKey, cwd) {
  const sessionView = boundSessionView;
  if (!sessionView) return;
  const spec = { bindKey, cwd };
  sessionView.setSelectionScope?.(spec);
  sessionView.ensureScopeConversation?.(spec);
}
async function bindSepzokRoot() {
  const dataRoot = await fetchDataRoot();
  await setDevelopScope({
    scope: "sepzok:root",
    cwd: dataRoot,
    mineActive: false,
    appId: null
  });
  applySv("sepzok:root", dataRoot);
  return dataRoot;
}
async function bindSepzokMine() {
  const dataRoot = await fetchDataRoot();
  await setDevelopScope({
    scope: "sepzok:mine",
    cwd: dataRoot,
    mineActive: true,
    appId: null
  });
  applySv("sepzok:mine", dataRoot);
  return dataRoot;
}
async function bindSepzokLinked() {
  const dataRoot = await fetchDataRoot();
  await setDevelopScope({
    scope: "sepzok:linked",
    cwd: dataRoot,
    mineActive: false,
    appId: null
  });
  applySv("sepzok:linked", dataRoot);
  return dataRoot;
}
async function selectSepzokAppForRun(appId) {
  const id = String(appId || "").trim();
  if (!id) throw new Error("appId required");
  const active = await setActiveLightApp(id);
  const dataRoot = await fetchDataRoot();
  await setDevelopScope({
    scope: "sepzok:mine",
    cwd: dataRoot,
    mineActive: true,
    appId: active.appId
  });
  applySv("sepzok:mine", dataRoot);
  return active;
}
async function clearSepzokScope() {
  boundSessionView?.setSelectionScope?.(null);
  await setDevelopScope({
    scope: null,
    cwd: null,
    mineActive: false,
    appId: null
  });
}
var lastSyncedSelectionKey = "";
async function syncSepzokScopeFromSelection(selection) {
  const projectId = typeof selection?.projectId === "string" ? selection.projectId.trim() : "";
  const folderId = typeof selection?.folderId === "string" ? selection.folderId.trim() : "";
  const kind = selection?.kind || "";
  const key = `${kind}:${projectId}:${folderId}`;
  if (key === lastSyncedSelectionKey) return;
  lastSyncedSelectionKey = key;
  if (projectId !== LIGHT_APPS_PROJECT_ID) {
    await clearSepzokScope();
    return;
  }
  if (selection?.kind === "project" || !folderId) {
    await bindSepzokRoot();
    return;
  }
  const scopeKind = isSepzokSelection(projectId, folderId);
  if (scopeKind === "mine") {
    await bindSepzokMine();
    return;
  }
  if (scopeKind === "linked") {
    await bindSepzokLinked();
    return;
  }
  await bindSepzokRoot();
}
function isSepzokSelection(projectId, folderId) {
  if (projectId !== LIGHT_APPS_PROJECT_ID) return null;
  if (!folderId || folderId === LIGHT_APPS_PROJECT_ID) return "root";
  const scope = normalizeScopeFolderId(folderId);
  if (scope === MINE_FOLDER_ID) return "mine";
  if (scope === LINKED_FOLDER_ID) return "linked";
  return null;
}

// src/client/mineSurface.ts
var openMineCloudImpl = null;
function setMineCloudSurfaceOpener(fn) {
  openMineCloudImpl = fn;
}
function openMineCloudSurface() {
  openMineCloudImpl?.();
}

// src/client/mineSelectApp.ts
var openImpl = null;
var pending = null;
function setMineSelectAppOpener(fn) {
  openImpl = fn;
}
function takePendingMineSelectApp() {
  const next = pending;
  pending = null;
  return next;
}

// src/client/safeOpenRightTab.ts
var DEFAULT_WINDOW_MS = 1e3;
function isNoSessionSurfaceError(err) {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /no session surface is mounted/i.test(msg);
}
function formatOpenRightTabError(err) {
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  const raw = String(err ?? "").trim();
  return raw || "openTab failed";
}
function defaultSchedule(fn, delayMs) {
  setTimeout(fn, delayMs);
}
function safeOpenRightTab(deps, kind, options) {
  const windowMs = typeof deps.windowMs === "number" && deps.windowMs > 0 ? deps.windowMs : DEFAULT_WINDOW_MS;
  const now = deps.now || (() => Date.now());
  const schedule = deps.schedule || defaultSchedule;
  const started = now();
  return new Promise((resolve) => {
    const run = () => {
      try {
        deps.openTab(kind, options);
        resolve({ ok: true });
        return;
      } catch (err) {
        const retryable = isNoSessionSurfaceError(err);
        if (retryable && now() - started < windowMs) {
          schedule(run, 50);
          return;
        }
        const error = formatOpenRightTabError(err);
        console.warn("[sepzok-dsh-desktop] openTab failed", kind, error);
        resolve({ ok: false, error });
      }
    };
    run();
  });
}
async function openRightTabAfterBind(bind, open) {
  await bind();
  return open();
}

// src/client/SepzokScopeView.tsx
var import_jsx_runtime16 = require("react/jsx-runtime");
function groupRows(rows, groupBy) {
  if (groupBy !== "group") {
    return [{ key: "all", label: "", rows: [...rows] }];
  }
  const map = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const key = row.groupKey || "none";
    const label = row.groupLabel || (key === "none" ? t("group.ungrouped") : key);
    if (!map.has(key)) map.set(key, { key, label, rows: [] });
    map.get(key).rows.push(row);
  }
  return [...map.values()];
}
function SepzokScopeView({
  rows,
  narrow,
  groupBy,
  viewLocal,
  setViewLocal,
  emptyHint,
  selectionFolderId
}) {
  const translate = useT();
  const folderId = normalizeScopeFolderId(selectionFolderId || MINE_FOLDER_ID);
  const [frameError, setFrameError] = (0, import_react17.useState)("");
  const [actionError, setActionError] = (0, import_react17.useState)("");
  const [hostDown, setHostDown] = (0, import_react17.useState)(false);
  const [creating, setCreating] = (0, import_react17.useState)(false);
  const [createOpen, setCreateOpen] = (0, import_react17.useState)(false);
  const [createName, setCreateName] = (0, import_react17.useState)("");
  const guest = (0, import_react17.useSyncExternalStore)(
    subscribeCreateStudioGuest,
    getCreateStudioGuest,
    getCreateStudioGuest
  );
  const createMode = Boolean(guest && String(guest.url || "").trim());
  const selectedAppId = typeof viewLocal.selectedAppId === "string" ? viewLocal.selectedAppId : "";
  const selectedTitle = (0, import_react17.useMemo)(() => {
    if (!selectedAppId) return "";
    const row = rows.find((r) => r.id === selectedAppId);
    return row?.displayTitle || row?.title || selectedAppId;
  }, [rows, selectedAppId]);
  (0, import_react17.useEffect)(() => {
    let cancelled = false;
    const report = (err) => {
      if (cancelled) return;
      if (isHostDown(err)) {
        setHostDown(true);
        setActionError("");
        return;
      }
      setActionError(
        translate("error.developSession", {
          detail: err instanceof Error ? err.message : String(err)
        })
      );
    };
    const reportTab = (detail) => {
      if (cancelled) return;
      setActionError(translate("error.rightTabOpen", { detail }));
    };
    if (folderId === LINKED_FOLDER_ID) {
      void openRightTabAfterBind(bindSepzokLinked, openLinkedAdminTab).then((result) => {
        if (!result.ok) reportTab(result.error);
      }).catch(report);
      return () => {
        cancelled = true;
      };
    }
    if (folderId !== MINE_FOLDER_ID) return;
    if (selectedAppId) {
      void openRightTabAfterBind(
        () => selectSepzokAppForRun(selectedAppId),
        () => openLightAppRunTab(selectedAppId, selectedTitle || void 0)
      ).then((result) => {
        if (!result.ok) reportTab(result.error);
      }).catch(report);
      return () => {
        cancelled = true;
      };
    }
    void openRightTabAfterBind(bindSepzokMine, openCloudAdminTab).then((result) => {
      if (!result.ok) reportTab(result.error);
    }).catch(report);
    return () => {
      cancelled = true;
    };
  }, [folderId, selectedAppId, selectedTitle, translate]);
  const openApp = (0, import_react17.useCallback)(
    async (appId, titleHint) => {
      const id = String(appId || "").trim();
      if (!id) return;
      setActionError("");
      setViewLocal({ selectedAppId: id });
      const row = rows.find((r) => r.id === id);
      const title = titleHint || row?.displayTitle || row?.title || id;
      try {
        if (isCreateStudioActiveNow()) {
          enterCreateStudio(id);
        } else {
          leaveCreateStudio();
        }
        await selectSepzokAppForRun(id);
        const tab = await openLightAppRunTab(id, title);
        if (!tab.ok) {
          setActionError(translate("error.rightTabOpen", { detail: tab.error }));
        }
      } catch (err) {
        if (isHostDown(err)) {
          setHostDown(true);
          setActionError("");
        } else {
          setActionError(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [rows, setViewLocal, translate]
  );
  const onSeatChat = (0, import_react17.useCallback)(() => {
    setActionError("");
    leaveCreateStudio();
  }, []);
  const onSeatCreate = (0, import_react17.useCallback)(() => {
    const id = String(selectedAppId || "").trim();
    if (!id) {
      setActionError(translate("error.needAppForCreate"));
      return;
    }
    setActionError("");
    try {
      enterCreateStudio(id);
    } catch (err) {
      if (isHostDown(err)) {
        setHostDown(true);
        setActionError("");
      } else {
        setActionError(err instanceof Error ? err.message : String(err));
      }
    }
  }, [selectedAppId, translate]);
  (0, import_react17.useEffect)(() => {
    if (folderId !== MINE_FOLDER_ID) return;
    const pending2 = takePendingMineSelectApp();
    if (!pending2) return;
    void openApp(pending2.appId, pending2.title);
  }, [folderId, openApp]);
  (0, import_react17.useEffect)(() => {
    const syncNeedApp = () => {
      if (folderId !== MINE_FOLDER_ID) return;
      if (!consumeNeedAppForCreateError()) return;
      setActionError(translate("error.needAppForCreate"));
    };
    syncNeedApp();
    return subscribeCreateSeatRequest(syncNeedApp);
  }, [folderId, translate]);
  (0, import_react17.useEffect)(() => {
    function onMessage(event) {
      if (!isDshHomeOpenMineCloudMessage(event.data)) return;
      openMineCloudSurface();
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  const railUrl = (0, import_react17.useMemo)(() => {
    if (folderId === LINKED_FOLDER_ID) return buildLinkedRailUrl();
    return "";
  }, [folderId]);
  (0, import_react17.useEffect)(() => {
    setFrameError("");
  }, [railUrl]);
  async function onCreateApp() {
    if (creating) return;
    const trimmed = String(createName || "").trim();
    if (!trimmed) {
      setActionError(translate("error.needAppName"));
      return;
    }
    setCreating(true);
    setActionError("");
    try {
      const created = await createLightApp(trimmed);
      setViewLocal({ selectedAppId: created.id });
      await selectSepzokAppForRun(created.id);
      const tab = await openLightAppRunTab(created.id, created.name);
      if (!tab.ok) {
        setActionError(translate("error.rightTabOpen", { detail: tab.error }));
      }
      setCreateName("");
      setCreateOpen(false);
      window.dispatchEvent(new Event("sepzok-dsh-apps-changed"));
    } catch (err) {
      if (isHostDown(err)) {
        setHostDown(true);
        setActionError("");
      } else {
        setActionError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setCreating(false);
    }
  }
  if (folderId === LINKED_FOLDER_ID) {
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
      "div",
      {
        className: "sepzok-dsh-scope-rail",
        "data-testid": "sepzok-scope-view",
        "data-folder": folderId,
        children: [
          hostDown ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
            HostStartPanel,
            {
              status: translate("error.hostDown"),
              startLabel: translate("chrome.startHost"),
              failLabel: translate("chrome.startHostFailed"),
              hostBase: getHostBase(),
              onStarted: () => setHostDown(false)
            }
          ) : null,
          frameError ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "sepzok-dsh-error", "data-testid": "sepzok-scope-rail-error", children: frameError }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
            "iframe",
            {
              className: "sepzok-dsh-scope-rail-frame",
              title: translate("frame.linkedApps"),
              src: railUrl,
              "data-testid": "sepzok-scope-rail-frame",
              onError: () => setFrameError(translate("error.railLoad"))
            },
            railUrl
          )
        ]
      }
    );
  }
  const groups = groupRows(rows, groupBy);
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
    "div",
    {
      className: "sepzok-dsh-scope-list",
      "data-testid": "sepzok-scope-view",
      "data-folder": folderId,
      "data-narrow": narrow ? "true" : "false",
      "data-seat-mode": createMode ? "create" : "chat",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
          "div",
          {
            className: "sepzok-dsh-scope-seat-mode",
            role: "group",
            "aria-label": translate("chrome.seatModeAria"),
            "data-testid": "sepzok-scope-seat-mode",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
                "button",
                {
                  type: "button",
                  className: createMode ? "sepzok-dsh-scope-seat-btn" : "sepzok-dsh-scope-seat-btn sepzok-dsh-scope-seat-btn-active",
                  "data-testid": "sepzok-scope-seat-chat",
                  "data-active": createMode ? "false" : "true",
                  "aria-pressed": !createMode,
                  onClick: onSeatChat,
                  children: translate("chrome.seatChat")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
                "button",
                {
                  type: "button",
                  className: createMode ? "sepzok-dsh-scope-seat-btn sepzok-dsh-scope-seat-btn-active" : "sepzok-dsh-scope-seat-btn",
                  "data-testid": "sepzok-scope-seat-create",
                  "data-active": createMode ? "true" : "false",
                  "aria-pressed": createMode,
                  onClick: onSeatCreate,
                  children: translate("chrome.seatCreate")
                }
              )
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { className: "sepzok-dsh-scope-toolbar", "data-testid": "sepzok-scope-toolbar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "sepzok-dsh-scope-current", "data-testid": "sepzok-scope-current", children: selectedTitle ? translate("chrome.currentApp", { name: selectedTitle }) : translate("chrome.currentAppNone") }),
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
            "button",
            {
              type: "button",
              className: "sepzok-dsh-scope-create",
              "data-testid": "sepzok-scope-create",
              disabled: creating,
              "aria-expanded": createOpen,
              onClick: () => {
                setActionError("");
                setCreateOpen((v) => !v);
              },
              children: translate("chrome.createApp")
            }
          )
        ] }),
        createOpen ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
          "form",
          {
            className: "sepzok-dsh-scope-create-form",
            "data-testid": "sepzok-scope-create-form",
            onSubmit: (event) => {
              event.preventDefault();
              void onCreateApp();
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
                "input",
                {
                  className: "sepzok-dsh-scope-create-input",
                  "data-testid": "sepzok-scope-create-input",
                  type: "text",
                  value: createName,
                  maxLength: 64,
                  placeholder: translate("chrome.createAppPrompt"),
                  disabled: creating,
                  autoFocus: true,
                  onChange: (event) => setCreateName(event.target.value)
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
                "button",
                {
                  type: "submit",
                  className: "sepzok-dsh-scope-create-submit",
                  "data-testid": "sepzok-scope-create-submit",
                  disabled: creating,
                  children: creating ? translate("chrome.createAppBusy") : translate("chrome.createApp")
                }
              )
            ]
          }
        ) : null,
        hostDown ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          HostStartPanel,
          {
            status: translate("error.hostDown"),
            startLabel: translate("chrome.startHost"),
            failLabel: translate("chrome.startHostFailed"),
            hostBase: getHostBase(),
            onStarted: () => setHostDown(false)
          }
        ) : null,
        actionError && !hostDown ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "sepzok-dsh-error", "data-testid": "sepzok-scope-action-error", children: actionError }) : null,
        rows.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("p", { className: "sepzok-dsh-empty", "data-testid": "sepzok-scope-empty", children: emptyHint || translate("empty.mineApps") }) : /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("ul", { className: "sepzok-dsh-scope-ul", children: groups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_react17.Fragment, { children: [
          groupBy === "group" && group.label ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("li", { className: "sepzok-dsh-scope-group", "data-testid": "sepzok-scope-group", children: group.label }) : null,
          group.rows.map((row) => {
            const selected = selectedAppId === row.id;
            return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("li", { className: "sepzok-dsh-scope-row-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
              "button",
              {
                type: "button",
                className: selected ? "sepzok-dsh-scope-row sepzok-dsh-scope-row-selected" : "sepzok-dsh-scope-row",
                "data-testid": "sepzok-scope-app-row",
                "data-app": row.id,
                "data-selected": selected ? "true" : "false",
                "aria-pressed": selected,
                onClick: () => void openApp(row.id),
                children: row.displayTitle || row.title || row.id
              }
            ) }, row.id);
          })
        ] }, group.key)) })
      ]
    }
  );
}
function isCreateStudioActiveNow() {
  const guest = getCreateStudioGuest();
  return Boolean(guest && String(guest.url || "").trim());
}

// src/client/productTitle.ts
function sepzokPhoneViewTitle() {
  return t("view.phone");
}
function sepzokDesktopViewTitle() {
  return t("view.desktop");
}
function sepzokScopeViewTitle() {
  return t("view.scope");
}

// src/client/sepzokEmbedPool.ts
var parkHost = null;
var embeds = /* @__PURE__ */ new Map();
function disposeSepzokEmbedPool() {
  for (const entry of embeds.values()) {
    entry.iframe.remove();
  }
  embeds.clear();
  if (parkHost) {
    parkHost.remove();
    parkHost = null;
  }
}

// src/client/styles.css
var styles_default2 = ".sepzok-dsh-split {\n  flex: 1;\n  min-height: 0;\n  display: grid;\n  /* Phone frame column + runtime; frame keeps 390:844 like host desktop phone. */\n  grid-template-columns: max-content 1fr;\n  gap: 12px;\n  align-items: stretch;\n  border: 0;\n  border-radius: 0;\n  overflow: hidden;\n  height: 100%;\n  padding: 8px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-split-narrow {\n  display: flex;\n  flex-direction: column;\n  border: 0;\n  border-radius: 0;\n  gap: 8px;\n  padding: 0;\n}\n\n.sepzok-dsh-split-list-pane {\n  min-width: 0;\n  min-height: 0;\n  overflow: hidden;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  justify-content: center;\n  background: transparent;\n}\n\n/* Phone display + soft keys below (emulator chrome stays outside the screen). */\n.sepzok-dsh-phone-stack {\n  display: flex;\n  flex-direction: column;\n  align-items: stretch;\n  max-height: 100%;\n  min-height: 0;\n  width: auto;\n}\n\n.sepzok-dsh-phone-frame {\n  /* Host desktop phone slot: 390\xD7844 portrait. */\n  --sepzok-dsh-phone-w: 390;\n  --sepzok-dsh-phone-h: 844;\n  height: min(\n    calc(100% - 48px),\n    calc(var(--sepzok-dsh-phone-h) * 1px)\n  );\n  aspect-ratio: var(--sepzok-dsh-phone-w) / var(--sepzok-dsh-phone-h);\n  width: auto;\n  max-width: min(calc(var(--sepzok-dsh-phone-w) * 1px), 100%);\n  display: flex;\n  flex-direction: column;\n  border-radius: 22px;\n  overflow: hidden;\n  background: color-mix(in srgb, currentColor 4%, #eef2f6);\n  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.18);\n  border: 1px solid color-mix(in srgb, currentColor 12%, transparent);\n  box-sizing: border-box;\n  flex: 0 1 auto;\n  min-height: 0;\n}\n\n.sepzok-dsh-split-detail {\n  min-width: 0;\n  min-height: 0;\n  overflow: hidden;\n  padding: 10px 12px;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  border: 1px solid color-mix(in srgb, currentColor 12%, transparent);\n  border-radius: 10px;\n  background: color-mix(in srgb, currentColor 2%, transparent);\n}\n\n.sepzok-dsh-left {\n  flex: 1;\n  min-height: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 0;\n  padding: 0;\n  height: 100%;\n}\n\n.sepzok-dsh-home-host {\n  flex: 1;\n  min-height: 0;\n  display: flex;\n  flex-direction: column;\n  position: relative;\n}\n\n.sepzok-dsh-embed-slot {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  display: flex;\n  flex-direction: column;\n}\n\n.sepzok-dsh-home-frame {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  height: 100%;\n  border: 0;\n  background: transparent;\n}\n\n.sepzok-dsh-main-home {\n  flex: 1;\n  min-height: 0;\n  height: 100%;\n  display: flex;\n  flex-direction: column;\n  gap: 0;\n}\n\n/* Sepzok desktop: full-stage host DesktopCompositor (macOS grid), not phone chrome. */\n.sepzok-dsh-desktop-view {\n  flex: 1;\n  min-height: 0;\n  height: 100%;\n  display: flex;\n  flex-direction: column;\n  gap: 0;\n}\n\n.sepzok-dsh-desktop-stage {\n  flex: 1;\n  min-height: 0;\n  display: flex;\n  flex-direction: column;\n  overflow: hidden;\n  padding: 0 8px 8px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-desktop-slot {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  border-radius: 10px;\n  overflow: hidden;\n  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);\n  border: 1px solid color-mix(in srgb, currentColor 10%, transparent);\n  background: color-mix(in srgb, currentColor 3%, #e8ecf1);\n}\n\n.sepzok-dsh-desktop-frame {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  height: 100%;\n  border: 0;\n  border-radius: 10px;\n  background: transparent;\n}\n\n.sepzok-dsh-main-home-stage {\n  flex: 1;\n  min-height: 0;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  overflow: hidden;\n  padding: 8px 12px 12px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-main-home-stage .sepzok-dsh-phone-stack {\n  height: 100%;\n}\n\n.sepzok-dsh-main-home-stage .sepzok-dsh-phone-frame {\n  height: min(\n    calc(100% - 54px),\n    calc(var(--sepzok-dsh-phone-h) * 1px)\n  );\n}\n\n.sepzok-dsh-main-home-stage .sepzok-dsh-home-host {\n  flex: 1;\n  min-height: 0;\n  height: 100%;\n}\n\n/* Android-style soft keys under the phone frame (emulator chrome). */\n.sepzok-dsh-phone-nav {\n  flex: 0 0 48px;\n  height: 48px;\n  width: 100%;\n  display: flex;\n  align-items: stretch;\n  justify-content: space-evenly;\n  gap: 0;\n  margin-top: 6px;\n  border-radius: 12px;\n  background: #0f1419;\n  color: #e8eef4;\n  border: 1px solid color-mix(in srgb, #fff 12%, transparent);\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-phone-nav-btn {\n  appearance: none;\n  border: 0;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  font-size: 12px;\n  font-weight: 550;\n  letter-spacing: 0.02em;\n  flex: 1 1 0;\n  min-width: 44px;\n  min-height: 44px;\n  cursor: pointer;\n  opacity: 0.9;\n}\n\n.sepzok-dsh-phone-nav-btn:hover {\n  opacity: 1;\n  background: color-mix(in srgb, #fff 8%, transparent);\n}\n\n.sepzok-dsh-phone-nav-btn:focus-visible {\n  outline: 2px solid #5b9fff;\n  outline-offset: -2px;\n}\n\n.sepzok-dsh-run-tab {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  height: 100%;\n  min-height: 0;\n  padding: 10px 12px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-run-tab-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex: 0 0 auto;\n}\n\n.sepzok-dsh-run-tab-phone {\n  flex: 1;\n  min-height: 0;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  overflow: hidden;\n}\n\n.sepzok-dsh-run-tab-phone .sepzok-dsh-phone-stack {\n  height: 100%;\n}\n\n.sepzok-dsh-run-tab-phone .sepzok-dsh-phone-frame {\n  height: min(\n    calc(100% - 54px),\n    calc(var(--sepzok-dsh-phone-h) * 1px)\n  );\n}\n\n.sepzok-dsh-run-tab-phone .sepzok-dsh-runtime-frame {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  border: 0;\n  border-radius: 0;\n  background: #fff;\n}\n\n.sepzok-dsh-app-icon {\n  width: 56px;\n  height: 56px;\n  border-radius: 22%;\n  display: grid;\n  place-items: center;\n  font-size: 20px;\n  font-weight: 650;\n  background: color-mix(in srgb, currentColor 14%, transparent);\n  flex-shrink: 0;\n}\n\n.sepzok-dsh-list {\n  list-style: none;\n  margin: 0;\n  padding: 4px 8px 8px;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  overflow: auto;\n  flex: 1;\n  min-height: 0;\n}\n\n.sepzok-dsh-list-row {\n  appearance: none;\n  border: 0;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  width: 100%;\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 8px 10px;\n  border-radius: 8px;\n  cursor: pointer;\n  text-align: start;\n}\n\n.sepzok-dsh-list-row[aria-current='true'] {\n  background: color-mix(in srgb, currentColor 10%, transparent);\n}\n\n.sepzok-dsh-list-row .sepzok-dsh-app-icon {\n  width: 36px;\n  height: 36px;\n  border-radius: 10px;\n  font-size: 14px;\n}\n\n.sepzok-dsh-list-label {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  font-size: 13px;\n}\n\n.sepzok-dsh-runtime-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n}\n\n.sepzok-dsh-runtime-title {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 650;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sepzok-dsh-runtime-frame {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  border: 1px solid color-mix(in srgb, currentColor 12%, transparent);\n  border-radius: 10px;\n  background: #fff;\n}\n\n.sepzok-dsh-runtime-hint,\n.sepzok-dsh-empty,\n.sepzok-dsh-error {\n  margin: 0;\n  font-size: 12px;\n  opacity: 0.7;\n  line-height: 1.4;\n  padding: 8px 12px;\n}\n\n.sepzok-dsh-error {\n  opacity: 1;\n  color: #b42318;\n}\n\n.sepzok-dsh-start-host,\n.sepzok-host-start-btn {\n  appearance: none;\n  min-height: 44px;\n  min-width: 96px;\n  margin-top: 8px;\n  padding: 0 16px;\n  border: 1px solid #1f6b4a;\n  border-radius: 8px;\n  background: #1f6b4a;\n  color: #fff;\n  font: inherit;\n  cursor: pointer;\n}\n\n.sepzok-host-start-btn:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sepzok-host-start-status {\n  margin: 0;\n  font-size: 14px;\n}\n\n.sepzok-host-start-fail {\n  margin: 8px 0 0;\n  color: #b42318;\n  font-size: 13px;\n}\n\n.sepzok-dsh-narrow-links {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 12px 16px;\n  padding: 8px 12px 12px;\n}\n\n.sepzok-dsh-open-link {\n  font-size: 12px;\n  color: inherit;\n  opacity: 0.75;\n  text-decoration: underline;\n  text-underline-offset: 2px;\n  white-space: nowrap;\n}\n\n/* shell.overlay \u2014 light-app Studio dialog (large modal over Session Views) */\n.sepzok-dsh-studio-overlay {\n  position: fixed;\n  inset: 0;\n  z-index: 12000;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 24px;\n  box-sizing: border-box;\n  background: color-mix(in srgb, #0b1220 48%, transparent);\n  pointer-events: auto;\n}\n\n.sepzok-dsh-studio-dialog {\n  display: flex;\n  flex-direction: column;\n  width: min(1120px, 96vw);\n  height: min(860px, 92vh);\n  max-height: 92vh;\n  border-radius: 14px;\n  overflow: hidden;\n  background: #f7f8fa;\n  color: #1a1d24;\n  box-shadow: 0 24px 64px color-mix(in srgb, #000 28%, transparent);\n  border: 1px solid color-mix(in srgb, #fff 35%, transparent);\n}\n\n.sepzok-dsh-studio-dialog-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 10px 14px;\n  border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);\n  background: color-mix(in srgb, #fff 88%, #e8ecf2);\n  flex-shrink: 0;\n}\n\n.sepzok-dsh-studio-dialog-title {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 650;\n}\n\n.sepzok-dsh-studio-dialog-close {\n  appearance: none;\n  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);\n  background: transparent;\n  border-radius: 8px;\n  padding: 6px 12px;\n  min-height: 36px;\n  min-width: 64px;\n  font: inherit;\n  font-size: 13px;\n  cursor: pointer;\n  color: inherit;\n}\n\n.sepzok-dsh-studio-dialog-close:hover {\n  background: color-mix(in srgb, currentColor 6%, transparent);\n}\n\n.sepzok-dsh-studio-frame {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  border: 0;\n  background: #fff;\n}\n\n/* Sepzok scope folders (\u6211\u7684 list / \u4E92\u8054 host rail) */\n.sepzok-dsh-scope-seat-mode {\n  display: flex;\n  align-items: stretch;\n  gap: 0;\n  margin: 4px 10px 0;\n  padding: 2px;\n  box-sizing: border-box;\n  border-radius: 10px;\n  background: color-mix(in srgb, currentColor 6%, transparent);\n}\n\n.sepzok-dsh-scope-seat-btn {\n  appearance: none;\n  flex: 1 1 0;\n  min-width: 4.5rem;\n  height: 32px;\n  margin: 0;\n  padding: 0 10px;\n  border: 0;\n  border-radius: 8px;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  font-size: 12px;\n  font-weight: 500;\n  line-height: 1;\n  cursor: pointer;\n  opacity: 0.72;\n}\n\n.sepzok-dsh-scope-seat-btn-active {\n  background: color-mix(in srgb, #fff 88%, transparent);\n  box-shadow: 0 0 0 1px color-mix(in srgb, currentColor 10%, transparent);\n  font-weight: 600;\n  opacity: 1;\n}\n\n.sepzok-dsh-scope-seat-btn:hover:not(.sepzok-dsh-scope-seat-btn-active) {\n  opacity: 0.9;\n}\n\n.sepzok-dsh-scope-toolbar {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 8px 10px 4px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-scope-current {\n  margin: 0;\n  flex: 1;\n  min-width: 0;\n  font-size: 12px;\n  line-height: 18px;\n  color: color-mix(in srgb, currentColor 62%, transparent);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sepzok-dsh-scope-create {\n  flex: 0 0 auto;\n  min-width: 72px;\n  height: 28px;\n  padding: 0 10px;\n  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);\n  border-radius: 8px;\n  background: color-mix(in srgb, currentColor 4%, transparent);\n  color: inherit;\n  font-size: 12px;\n  font-weight: 500;\n  line-height: 1;\n  cursor: pointer;\n}\n\n.sepzok-dsh-scope-create:hover:not(:disabled) {\n  background: color-mix(in srgb, currentColor 8%, transparent);\n}\n\n.sepzok-dsh-scope-create:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sepzok-dsh-scope-create-form {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 0 10px 8px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-scope-create-input {\n  flex: 1;\n  min-width: 0;\n  height: 32px;\n  padding: 0 10px;\n  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);\n  border-radius: 8px;\n  background: color-mix(in srgb, #fff 88%, transparent);\n  color: inherit;\n  font-size: 13px;\n  outline: none;\n  appearance: none;\n}\n\n.sepzok-dsh-scope-create-input:focus {\n  border-color: color-mix(in srgb, currentColor 40%, transparent);\n  box-shadow: 0 0 0 2px color-mix(in srgb, currentColor 12%, transparent);\n}\n\n.sepzok-dsh-scope-create-submit {\n  flex: 0 0 auto;\n  min-width: 72px;\n  height: 32px;\n  padding: 0 10px;\n  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);\n  border-radius: 8px;\n  background: color-mix(in srgb, currentColor 8%, transparent);\n  color: inherit;\n  font-size: 12px;\n  font-weight: 500;\n  cursor: pointer;\n}\n\n.sepzok-dsh-scope-create-submit:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sepzok-dsh-scope-list {\n  display: flex;\n  flex-direction: column;\n  min-height: 0;\n  height: 100%;\n  padding: 8px;\n  box-sizing: border-box;\n  overflow: auto;\n}\n\n.sepzok-dsh-scope-ul {\n  list-style: none;\n  margin: 0;\n  padding: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n\n.sepzok-dsh-scope-group {\n  padding: 8px 10px 4px;\n  font-size: 12px;\n  opacity: 0.65;\n  font-weight: 600;\n}\n\n.sepzok-dsh-scope-row-wrap {\n  display: flex;\n  flex-direction: column;\n  align-items: stretch;\n}\n\n.sepzok-dsh-scope-row {\n  appearance: none;\n  width: 100%;\n  text-align: left;\n  border: 0;\n  background: transparent;\n  border-radius: 8px;\n  padding: 10px 12px;\n  min-height: 40px;\n  font: inherit;\n  font-size: 13px;\n  cursor: pointer;\n  color: inherit;\n}\n\n.sepzok-dsh-scope-row-selected {\n  background: color-mix(in srgb, currentColor 12%, transparent);\n  font-weight: 600;\n}\n\n.sepzok-dsh-scope-row:hover {\n  background: color-mix(in srgb, currentColor 6%, transparent);\n}\n\n.sepzok-dsh-scope-rail {\n  display: flex;\n  flex-direction: column;\n  min-height: 0;\n  height: 100%;\n  gap: 8px;\n  padding: 8px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-scope-rail-frame {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  border: 0;\n  border-radius: 10px;\n  background: #fff;\n  box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 10%, transparent);\n}\n\n.sepzok-dsh-empty {\n  margin: 12px;\n  opacity: 0.7;\n  font-size: 13px;\n}\n\n/* legacy mine-cloud rail (admin tab chrome still shared) */\n.sepzok-dsh-mine-rail {\n  display: flex;\n  flex-direction: column;\n  min-height: 0;\n  height: 100%;\n  gap: 8px;\n  padding: 8px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-mine-rail-frame {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  border: 0;\n  border-radius: 10px;\n  background: #fff;\n  box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 10%, transparent);\n}\n\n.sepzok-dsh-mine-admin-open {\n  appearance: none;\n  align-self: stretch;\n  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);\n  background: transparent;\n  border-radius: 8px;\n  padding: 8px 12px;\n  min-height: 40px;\n  font: inherit;\n  font-size: 13px;\n  cursor: pointer;\n  color: inherit;\n  flex-shrink: 0;\n}\n\n.sepzok-dsh-mine-admin-open:hover {\n  background: color-mix(in srgb, currentColor 6%, transparent);\n}\n\n.sepzok-dsh-mine-admin-tab {\n  display: flex;\n  flex-direction: column;\n  min-height: 0;\n  height: 100%;\n  gap: 8px;\n  padding: 10px 12px;\n  box-sizing: border-box;\n}\n\n.sepzok-dsh-mine-admin-tab-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-shrink: 0;\n}\n\n.sepzok-dsh-mine-admin-frame {\n  flex: 1;\n  min-height: 0;\n  width: 100%;\n  border: 0;\n  border-radius: 10px;\n  background: #fff;\n  box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 10%, transparent);\n}\n";

// src/client/index.tsx
var name = "sepzok-dsh-desktop";
var inject = [
  "sessionView",
  "slots",
  "sidebarRightTabs",
  "sidebarRight",
  "locale"
];
var styleMounted = false;
function ensureStyles() {
  if (styleMounted || typeof document === "undefined") return;
  if (document.getElementById("sepzok-dsh-desktop-style")) {
    styleMounted = true;
    return;
  }
  const style = document.createElement("style");
  style.id = "sepzok-dsh-desktop-style";
  style.textContent = String(styles_default2);
  document.head.appendChild(style);
  styleMounted = true;
}
function LightAppViewHost(props) {
  return (0, import_react18.createElement)(LightAppView, {
    rows: props.rows || [],
    narrow: Boolean(props.narrow),
    viewLocal: props.viewLocal || {},
    setViewLocal: props.setViewLocal,
    emptyHint: props.emptyHint,
    selectionProjectId: props.selectionProjectId ?? null,
    switchView: props.switchView,
    openSession: props.openSession,
    openDetail: props.openDetail
  });
}
function SepzokDesktopViewHost(props) {
  return (0, import_react18.createElement)(SepzokDesktopView, {
    selectionProjectId: props.selectionProjectId ?? null,
    switchView: props.switchView,
    openSession: props.openSession,
    openDetail: props.openDetail,
    rows: props.rows || []
  });
}
function SepzokNodeViewHost(props) {
  return (0, import_react18.createElement)(SepzokNodeView, {
    selectionProjectId: props.selectionProjectId ?? null,
    switchView: props.switchView,
    sessionView: props.sessionView
  });
}
function SepzokAppRunViewHost(props) {
  return (0, import_react18.createElement)(SepzokAppRunView, {
    actionId: props.actionId ?? null,
    action: props.action ?? null
  });
}
function SepzokScopeViewHost(props) {
  return (0, import_react18.createElement)(SepzokScopeView, {
    rows: props.rows || [],
    narrow: Boolean(props.narrow),
    groupBy: typeof props.groupBy === "string" ? props.groupBy : "none",
    viewLocal: props.viewLocal || {},
    setViewLocal: props.setViewLocal,
    emptyHint: props.emptyHint,
    selectionFolderId: props.selectionFolderId ?? null,
    selectionProjectId: props.selectionProjectId ?? null
  });
}
function apply(ctx) {
  ensureStyles();
  if (!ctx.locale) {
    throw new Error(en["boot.needLocale"]);
  }
  const disposeLocale = installDesktopLocale(ctx.locale);
  const sessionView = ctx.sessionView;
  if (!sessionView) {
    disposeLocale();
    throw new Error(t("boot.needSessionView"));
  }
  if (!ctx.slots) {
    disposeLocale();
    throw new Error(t("boot.needSlots"));
  }
  if (!ctx.sidebarRightTabs || !ctx.sidebarRight) {
    disposeLocale();
    throw new Error(t("boot.needSidebar"));
  }
  sessionView.registerFolderContributor(createLightAppsContributor());
  setSepzokSessionView(sessionView);
  setCreateStudioGuestApi({
    setMainGuest: sessionView.setMainGuest?.bind(sessionView),
    clearMainGuest: sessionView.clearMainGuest?.bind(sessionView),
    getMainGuest: sessionView.getMainGuest?.bind(sessionView),
    subscribeMainGuest: sessionView.subscribeMainGuest?.bind(sessionView)
  });
  if (typeof window !== "undefined") {
    ctx.effect(() => startModuleNodeLifecycle(), "sepzok-dsh-desktop: node-lifecycle");
  }
  void prefetchLightAppsDataRoot().then(() => {
    sessionView.refreshContributors?.();
  });
  const bootKey = (name2) => `sepzok.dsh.bootFlags.v1:${name2}`;
  const bootDone = (name2) => {
    try {
      return localStorage.getItem(bootKey(name2)) === "1";
    } catch {
      return false;
    }
  };
  const markBoot = (name2) => {
    try {
      localStorage.setItem(bootKey(name2), "1");
    } catch {
    }
  };
  if (!bootDone("migrate-global")) {
    void migrateGlobalAppsToSepzokSpace().then(() => markBoot("migrate-global")).catch(() => {
    });
  }
  if (!bootDone("migrate-phone")) {
    void migratePhoneAppActionsToAppRun().then(() => markBoot("migrate-phone")).catch((err) => {
      console.error("[dsh-desktop] migrate sepozok-phone app actions failed", err);
    });
  }
  for (const sid of [LEGACY_SEPZOK_SPACE_ID, "sepzok:saas"]) {
    const flag = `ensure-module:${sid}`;
    if (bootDone(flag)) continue;
    void ensureSepzokModuleInstalled(sid).then(() => markBoot(flag)).catch((err) => {
      console.error(`[dsh-desktop] ensure sepzok on ${sid} failed`, err);
    });
  }
  if (typeof sessionView.subscribeSelection === "function") {
    const unsubSel = sessionView.subscribeSelection(() => {
      const sel = sessionView.getSelection?.() || null;
      void syncSepzokScopeFromSelection(sel).catch(() => {
      });
    });
    ctx.effect(
      () => () => {
        unsubSel();
        setSepzokSessionView(null);
        setCreateStudioGuestApi(null);
      },
      "sepzok-dsh-desktop: scope-selection"
    );
  } else {
    ctx.effect(
      () => () => {
        setCreateStudioGuestApi(null);
      },
      "sepzok-dsh-desktop: create-guest-api"
    );
  }
  if (typeof window !== "undefined") {
    const onAppsChanged = () => {
      sessionView.refreshContributors?.();
      void migrateGlobalAppsToSepzokSpace().catch(() => {
      });
    };
    window.addEventListener("sepzok-dsh-apps-changed", onAppsChanged);
    const onAppCreated = (ev) => {
      const detail = ev.detail;
      if (!detail?.id) return;
      void registerCreatedAppMenu(
        { id: detail.id, name: detail.name || detail.id },
        detail.spaceId || LEGACY_SEPZOK_SPACE_ID
      ).catch(() => {
      });
    };
    window.addEventListener("sepzok-dsh-app-created", onAppCreated);
    ctx.effect(
      () => () => {
        window.removeEventListener("sepzok-dsh-apps-changed", onAppsChanged);
        window.removeEventListener("sepzok-dsh-app-created", onAppCreated);
      },
      "sepzok-dsh-desktop: apps-changed"
    );
  }
  ctx.effect(() => {
    const menuTitles = [
      ["sepzok.menu_root", "menu.root"],
      ["sepzok.menu_phone", "menu.phone"],
      ["sepzok.menu_desktop", "menu.desktop"],
      ["sepzok.menu_node", "menu.node"],
      ["sepzok.menu_create", "menu.create"],
      ["sepzok.menu_enter_studio", "menu.enterStudio"],
      ["sepzok.menu_discover", "menu.discover"],
      ["sepzok.menu_settings", "menu.settings"],
      ["sepzok.menu_workspace", "menu.workspace"],
      ["sepzok.menu_actions", "menu.actions"]
    ];
    const menuDisposes = menuTitles.map(
      ([id, key]) => sessionView.registerMenuTitleLocales?.(id, {
        zh: zh[key],
        en: en[key]
      })
    );
    const titleDisposes = [
      sessionView.registerViewTitleLocales?.(LIGHT_APP_VIEW_ID, {
        zh: zh["view.phone"],
        en: en["view.phone"]
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_DESKTOP_VIEW_ID, {
        zh: zh["view.desktop"],
        en: en["view.desktop"]
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_NODE_VIEW_ID, {
        zh: zh["view.node"],
        en: en["view.node"]
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_VIEW.appRun, {
        zh: zh["view.appRun"],
        en: en["view.appRun"]
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_VIEW.studio, {
        zh: zh["view.studio"],
        en: en["view.studio"]
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_VIEW.discover, {
        zh: zh["view.discover"],
        en: en["view.discover"]
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_VIEW.settings, {
        zh: zh["view.settings"],
        en: en["view.settings"]
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_SCOPE_VIEW_ID, {
        zh: zh["view.scope"],
        en: en["view.scope"]
      })
    ].filter((fn) => typeof fn === "function");
    const viewDisposes = [
      sessionView.registerView({
        id: LIGHT_APP_VIEW_ID,
        title: sepzokPhoneViewTitle(),
        order: 25,
        supportsNarrow: false,
        usesGroupBy: false,
        surfaceColumns: 2,
        shellFilters: false,
        defaultEnabled: false,
        Component: LightAppViewHost
      }),
      sessionView.registerView({
        id: SEPZOK_DESKTOP_VIEW_ID,
        title: sepzokDesktopViewTitle(),
        order: 26,
        chrome: "immersive",
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: SepzokDesktopViewHost
      }),
      sessionView.registerView({
        id: SEPZOK_NODE_VIEW_ID,
        title: t("view.node"),
        order: 28,
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: SepzokNodeViewHost
      }),
      sessionView.registerView({
        id: SEPZOK_VIEW.appRun,
        title: t("view.appRun"),
        order: 29,
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: SepzokAppRunViewHost
      }),
      sessionView.registerView({
        id: SEPZOK_VIEW.studio,
        title: t("view.studio"),
        order: 30,
        chrome: "immersive",
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: function SepzokStudioViewHost() {
          return (0, import_react18.createElement)(SepzokHostSurfaceView, { kind: "studio" });
        }
      }),
      sessionView.registerView({
        id: SEPZOK_VIEW.discover,
        title: t("view.discover"),
        order: 31,
        chrome: "immersive",
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: function SepzokDiscoverViewHost() {
          return (0, import_react18.createElement)(SepzokHostSurfaceView, { kind: "discover" });
        }
      }),
      sessionView.registerView({
        id: SEPZOK_VIEW.settings,
        title: t("view.settings"),
        order: 32,
        chrome: "immersive",
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: function SepzokSettingsViewHost() {
          return (0, import_react18.createElement)(SepzokHostSurfaceView, { kind: "settings" });
        }
      }),
      sessionView.registerView({
        id: SEPZOK_SCOPE_VIEW_ID,
        title: sepzokScopeViewTitle(),
        order: 27,
        supportsNarrow: true,
        usesGroupBy: true,
        fallbackGroupBy: "group",
        surfaceColumns: 1,
        preferFocus: true,
        narrowRailSelf: true,
        shellFilters: false,
        defaultEnabled: false,
        Component: SepzokScopeViewHost
      })
    ];
    const unsubLocale = subscribeLocale(() => {
      sessionView.refreshContributors?.();
    });
    const disposeRunTab = ctx.sidebarRightTabs.register(lightAppRunTabDefinition());
    const disposeCloudTab = ctx.sidebarRightTabs.register(cloudAdminTabDefinition());
    const disposeLinkedTab = ctx.sidebarRightTabs.register(linkedAdminTabDefinition());
    const openRight = (kind, params) => safeOpenRightTab(
      { openTab: (k, opts) => ctx.sidebarRight.openTab(k, opts) },
      kind,
      params ? { params } : void 0
    );
    setLightAppRunTabOpener((appId, title) => {
      const params = { appId };
      if (title) params.title = title;
      return openRight(LIGHT_APP_RUN_TAB_KIND, params);
    });
    setCloudAdminTabOpener(() => openRight(CLOUD_ADMIN_TAB_KIND));
    setLinkedAdminTabOpener(() => openRight(LINKED_ADMIN_TAB_KIND));
    setMineCloudSurfaceOpener(() => {
      sessionView.activateRootProject?.(LIGHT_APPS_PROJECT_ID);
      void openRight(CLOUD_ADMIN_TAB_KIND);
    });
    setMineSelectAppOpener((appId, title) => {
      sessionView.activateRootProject?.(LIGHT_APPS_PROJECT_ID);
      void openLightAppRunTab(appId, title);
    });
    setCreateSeatMineOpener(() => {
      sessionView.activateRootProject?.(LIGHT_APPS_PROJECT_ID);
      sessionView.activateFolder?.(LIGHT_APPS_PROJECT_ID, MINE_FOLDER_ID);
    });
    return () => {
      setLightAppRunTabOpener(null);
      setCloudAdminTabOpener(null);
      setLinkedAdminTabOpener(null);
      setMineCloudSurfaceOpener(null);
      setMineSelectAppOpener(null);
      setCreateSeatMineOpener(null);
      disposeRunTab();
      disposeCloudTab();
      disposeLinkedTab();
      unsubLocale();
      for (const dispose of viewDisposes) dispose();
      for (const dispose of titleDisposes) dispose();
      for (const dispose of menuDisposes) dispose?.();
      disposeSepzokEmbedPool();
      disposeLocale();
    };
  }, "sepzok-dsh-desktop: locale + views + tabs");
  ctx.slots.inject(
    "sidebar.right.pane.tab",
    () => ctx.slots.register(
      {
        name: "sidebar.right.pane.tab",
        key: LIGHT_APP_RUN_TAB_ID
      },
      LightAppRunTabBody
    )
  );
  ctx.slots.inject(
    "sidebar.right.pane.tab",
    () => ctx.slots.register(
      {
        name: "sidebar.right.pane.tab",
        key: CLOUD_ADMIN_TAB_ID
      },
      CloudAdminTabBody
    )
  );
  ctx.slots.inject(
    "sidebar.right.pane.tab",
    () => ctx.slots.register(
      {
        name: "sidebar.right.pane.tab",
        key: LINKED_ADMIN_TAB_ID
      },
      LinkedAdminTabBody
    )
  );
  ctx.slots.inject(
    "shell.overlay",
    () => ctx.slots.register(
      {
        name: "shell.overlay",
        id: LIGHT_APP_STUDIO_OVERLAY_ID,
        order: 80
      },
      LightAppStudioDialog
    )
  );
}
		return module.exports;
	}
});

