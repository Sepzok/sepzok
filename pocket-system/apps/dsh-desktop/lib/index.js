var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};

// src/host/workspacePaths.mjs
import path2 from "node:path";
import { realpathSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
function resolveInsideWorkspace(cwd, rel) {
  const root = path2.resolve(String(cwd || ""));
  const raw = String(rel || "").replace(/\\/g, "/").trim();
  if (!root || !raw || raw.includes("\0")) {
    const err = new Error("path_required");
    err.status = 400;
    throw err;
  }
  if (raw.startsWith("/") || /^[A-Za-z]:/.test(raw)) {
    const err = new Error("path_escapes_workspace");
    err.status = 403;
    throw err;
  }
  const target = path2.resolve(root, raw);
  const out = path2.relative(root, target);
  if (!out || out === ".." || out.startsWith(`..${path2.sep}`) || path2.isAbsolute(out)) {
    const err = new Error("path_escapes_workspace");
    err.status = 403;
    throw err;
  }
  return realPathInside(root, target);
}
function realPathInside(root, target) {
  let realRoot;
  try {
    realRoot = realpathSync(root);
  } catch {
    const err = new Error("path_escapes_workspace");
    err.status = 403;
    throw err;
  }
  let cursor = target;
  const tail = [];
  while (true) {
    try {
      const real = realpathSync(cursor);
      const rel = path2.relative(realRoot, real);
      if (rel === ".." || rel.startsWith(`..${path2.sep}`) || path2.isAbsolute(rel)) {
        const err = new Error("path_escapes_workspace");
        err.status = 403;
        throw err;
      }
      return tail.length ? path2.join(real, ...tail) : real;
    } catch (err) {
      if (err && err.status === 403) throw err;
      if (!err || err.code !== "ENOENT") {
        const wrapped = new Error("path_escapes_workspace");
        wrapped.status = 403;
        throw wrapped;
      }
      tail.unshift(path2.basename(cursor));
      const parent = path2.dirname(cursor);
      if (parent === cursor) {
        const escape = new Error("path_escapes_workspace");
        escape.status = 403;
        throw escape;
      }
      cursor = parent;
    }
  }
}
function contentTypeFor(rel) {
  const lower = String(rel || "").toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".json")) {
    return "text/plain";
  }
  return "application/octet-stream";
}
async function writeWorkspaceFile(cwd, rel, bytes) {
  const target = resolveInsideWorkspace(cwd, rel);
  await mkdir(path2.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return target;
}
async function readWorkspaceAsset(cwd, rel) {
  const target = resolveInsideWorkspace(cwd, rel);
  const buf = await readFile(target);
  const contentType = contentTypeFor(rel);
  const text = contentType === "text/plain" ? buf.toString("utf8") : "";
  return {
    pathname: String(rel).replace(/\\/g, "/"),
    contentType,
    bytes: buf.length,
    base64: buf.toString("base64"),
    text
  };
}
var init_workspacePaths = __esm({
  "src/host/workspacePaths.mjs"() {
  }
});

// src/host/workspaceBridgeServer.mjs
import http from "node:http";

// src/host/workspaceBridgeStore.mjs
import { randomUUID } from "node:crypto";
import path from "node:path";
function createWorkspaceBridgeStore() {
  const turns = /* @__PURE__ */ new Map();
  const pendings = /* @__PURE__ */ new Map();
  const spaces = /* @__PURE__ */ new Map();
  return {
    /**
     * @param {{ spaceId: string, cwd: string, sessionId: string, provider: string, model: string }} row
     */
    ensureSpace(row) {
      const spaceId = String(row.spaceId || "").trim();
      const cwd = String(row.cwd || "").trim();
      if (!spaceId) throw new Error("spaceId_required");
      if (!cwd) throw new Error("cwd_required");
      const provider = String(row.provider || "").trim();
      const model = String(row.model || "").trim();
      spaces.set(spaceId, {
        cwd,
        sessionId: String(row.sessionId || "").trim(),
        provider,
        model
      });
      return spaces.get(spaceId);
    },
    /** @param {string} spaceId */
    getSpace(spaceId) {
      return spaces.get(String(spaceId || "").trim()) || null;
    },
    /**
     * @param {{ sessionId: string, cwd: string, prompt: string }} opts
     * @returns {TurnRecord}
     */
    createTurn(opts) {
      const id = randomUUID();
      const now = Date.now();
      const turn = {
        id,
        sessionId: String(opts.sessionId || "").trim(),
        cwd: String(opts.cwd || "").trim(),
        prompt: String(opts.prompt || ""),
        status: "queued",
        text: "",
        error: "",
        files: [],
        createdAt: now,
        updatedAt: now
      };
      turns.set(id, turn);
      return turn;
    },
    /** @param {string} id */
    getTurn(id) {
      return turns.get(String(id || "").trim()) || null;
    },
    /**
     * @param {string} id
     * @param {Partial<TurnRecord>} patch
     */
    patchTurn(id, patch) {
      const turn = turns.get(String(id || "").trim());
      if (!turn) return null;
      Object.assign(turn, patch, { updatedAt: Date.now() });
      return turn;
    },
    /**
     * Public snapshot for phone poll (no resolve fn).
     * @param {string} [turnId]
     */
    listPendings(turnId) {
      const tid = String(turnId || "").trim();
      const out = [];
      for (const p of pendings.values()) {
        if (tid && p.turnId !== tid) continue;
        out.push({
          requestId: p.requestId,
          turnId: p.turnId,
          sessionId: p.sessionId,
          tool: p.tool,
          reason: p.reason,
          kind: p.kind || "approval",
          purpose: p.purpose || "",
          pathname: p.pathname || "",
          createdAt: p.createdAt
        });
      }
      return out;
    },
    /**
     * @param {{ turnId: string, sessionId: string, tool: string, reason: string, kind?: string, purpose?: string }} opts
     * @returns {Promise<string>}
     */
    waitApproval(opts) {
      const requestId = randomUUID();
      const kind = opts.kind === "material" ? "material" : "approval";
      const purpose = String(opts.purpose || opts.reason || "").trim();
      const audio = /录音|麦克风|mic|record/i.test(purpose);
      const pathname = kind === "material" ? `material/${requestId}.${audio ? "wav" : "jpg"}` : "";
      return new Promise((resolve) => {
        pendings.set(requestId, {
          requestId,
          turnId: String(opts.turnId || "").trim(),
          sessionId: String(opts.sessionId || "").trim(),
          tool: String(opts.tool || "").trim(),
          reason: String(opts.reason || "").trim(),
          kind,
          purpose,
          pathname,
          createdAt: Date.now(),
          resolve
        });
        const turn = turns.get(String(opts.turnId || "").trim());
        if (turn && turn.status === "running") {
          turn.status = "pending";
          turn.updatedAt = Date.now();
        }
      });
    },
    /** @param {string} requestId */
    getPending(requestId) {
      const id = String(requestId || "").trim();
      const p = pendings.get(id);
      if (!p) return null;
      return {
        requestId: p.requestId,
        turnId: p.turnId,
        kind: p.kind || "approval",
        purpose: p.purpose || "",
        pathname: p.pathname || ""
      };
    },
    /**
     * @param {string} cwd
     * @param {string} rel
     */
    fileIsNoted(cwd, rel) {
      const root = path.resolve(String(cwd || ""));
      const name2 = String(rel || "").replace(/\\/g, "/").replace(/^\.\//, "");
      if (!root || !name2) return false;
      for (const turn of turns.values()) {
        if (path.resolve(String(turn.cwd || "")) !== root) continue;
        if (Array.isArray(turn.files) && turn.files.includes(name2)) return true;
      }
      return false;
    },
    /**
     * @param {string} requestId
     * @param {string} outcome
     */
    resolveApproval(requestId, outcome) {
      const id = String(requestId || "").trim();
      const p = pendings.get(id);
      if (!p) return { ok: false, error: "pending_not_found" };
      pendings.delete(id);
      const o = String(outcome || "").trim() || "rejected";
      p.resolve(o);
      const turn = turns.get(p.turnId);
      if (turn && turn.status === "pending") {
        turn.status = "running";
        turn.updatedAt = Date.now();
      }
      return { ok: true, requestId: id, outcome: o };
    },
    /**
     * @param {string} turnId
     * @param {string} rel
     */
    noteTurnFile(turnId, rel) {
      const turn = turns.get(String(turnId || "").trim());
      const name2 = String(rel || "").replace(/\\/g, "/").trim();
      if (!turn || !name2) return null;
      if (!Array.isArray(turn.files)) turn.files = [];
      if (!turn.files.includes(name2)) turn.files.push(name2);
      turn.updatedAt = Date.now();
      return turn.files.slice();
    },
    /** Snapshot for poll / state. */
    snapshot(turnId) {
      const turn = this.getTurn(turnId);
      return {
        turn: turn ? {
          id: turn.id,
          sessionId: turn.sessionId,
          cwd: turn.cwd,
          prompt: turn.prompt,
          status: turn.status,
          text: turn.text,
          error: turn.error,
          files: Array.isArray(turn.files) ? turn.files.slice() : [],
          updatedAt: turn.updatedAt
        } : null,
        files: turn && Array.isArray(turn.files) ? turn.files.slice() : [],
        pendings: this.listPendings(turnId)
      };
    }
  };
}

// src/host/workspaceBridgeServer.mjs
init_workspacePaths();

// src/host/menuChatGap.mjs
var MENU_IDLE_GAP_MS = 30 * 60 * 1e3;
function lastChatEventTime(agent) {
  const session = agent && typeof agent === "object" ? agent.session : null;
  const raw = session && typeof session.events === "function" ? session.events() : [];
  const events = Array.isArray(raw) ? raw : [];
  let last = 0;
  for (const ev of events) {
    const msg = ev?.message || ev;
    const role = msg?.role || ev?.role;
    if (role !== "user" && role !== "assistant") continue;
    const at = Number(ev?.at || ev?.time || ev?.createdAt || msg?.createdAt || 0);
    if (Number.isFinite(at) && at > last) last = at;
  }
  return last > 0 ? last : null;
}
function menuGapExceeded(lastAt, now, gapMs = MENU_IDLE_GAP_MS) {
  if (lastAt == null || !Number.isFinite(lastAt)) return false;
  return now - lastAt > gapMs;
}
async function compactMenuGapIfDue(agent, opts) {
  const status = String(agent?.status || "idle");
  const idle = status === "" || status === "idle";
  if (!idle) return false;
  if (!menuGapExceeded(lastChatEventTime(agent), opts.now, opts.gapMs)) return false;
  if (typeof opts.compactNow !== "function") {
    throw new Error("menu_compact_unavailable");
  }
  await opts.compactNow(agent);
  return true;
}

// src/host/chatHistoryPage.mjs
var HISTORY_PAGE_SIZE = 30;
function latestSessionId(ids, eventsById) {
  const list = Array.isArray(ids) ? ids.map((id) => String(id || "")).filter(Boolean) : [];
  if (!list.length) return "";
  let best = list[list.length - 1];
  let bestAt = -1;
  for (const id of list) {
    const events = eventsById instanceof Map ? eventsById.get(id) || [] : eventsById?.[id] || [];
    const at = lastChatEventTime({ session: { events: () => events } });
    const stamp = at == null ? -1 : at;
    if (stamp >= bestAt) {
      bestAt = stamp;
      best = id;
    }
  }
  return best;
}
function normalizeChatEvent(ev, sessionId) {
  const msg = ev?.message && typeof ev.message === "object" ? ev.message : ev;
  const role = msg?.role || ev?.role;
  if (role !== "user" && role !== "assistant") return null;
  let content = "";
  if (typeof msg?.content === "string") content = msg.content;
  else if (Array.isArray(msg?.content)) {
    content = msg.content.map((part) => String(part?.text || "")).join("");
  } else if (typeof ev?.text === "string") content = ev.text;
  const createdAt = Number(ev?.at || ev?.time || ev?.createdAt || msg?.createdAt || 0);
  if (!Number.isFinite(createdAt) || createdAt <= 0) return null;
  const id = String(ev?.id || `${sessionId}:${createdAt}:${role}:${content.slice(0, 12)}`);
  return {
    id,
    role,
    content,
    createdAt,
    sessionId: String(sessionId || ev?.sessionId || "")
  };
}
function pageChatEvents(events, opts = {}) {
  const limit = opts.limit && opts.limit > 0 ? opts.limit : HISTORY_PAGE_SIZE;
  const gapMs = opts.gapMs || MENU_IDLE_GAP_MS;
  const before = opts.before == null || opts.before === "" ? Infinity : Number(opts.before);
  const rows = [];
  for (const ev of events || []) {
    if (ev && ev.role && ev.createdAt && ev.content != null && !ev.message) {
      rows.push(ev);
      continue;
    }
    const row = normalizeChatEvent(ev, ev?.sessionId || "");
    if (row) rows.push(row);
  }
  rows.sort((a, b) => a.createdAt - b.createdAt || String(a.id).localeCompare(String(b.id)));
  const eligible = rows.filter((row) => row.createdAt < before);
  const start = Math.max(0, eligible.length - limit);
  const slice = eligible.slice(start);
  const messages = slice.map((row, index) => {
    const prev = index === 0 ? eligible[start - 1] : slice[index - 1];
    const gap = Boolean(prev && row.createdAt - prev.createdAt > gapMs);
    const switched = Boolean(
      prev && prev.sessionId && row.sessionId && prev.sessionId !== row.sessionId
    );
    return { ...row, segmentStart: gap || switched };
  });
  return {
    messages,
    nextBefore: start > 0 && slice.length ? slice[0].createdAt : null
  };
}

// src/host/menuChatOwner.mjs
var DATA_BASE = String(process.env.RECORD_STORE_URL || "http://127.0.0.1:4531").trim().replace(/\/+$/, "");
function isMenuBindKey(bindKey) {
  const key = String(bindKey || "");
  return key.startsWith("sv:menu:") || key.startsWith("sv:group:");
}
function menuIdFromBindKey(bindKey, menus = []) {
  const key = String(bindKey || "");
  if (key.startsWith("sv:group:")) {
    const match = /^sv:group:[^:]+:(.+)$/.exec(key);
    return match ? match[1] : "";
  }
  if (key.startsWith("sv:menu:")) {
    const actionId = key.slice("sv:menu:".length);
    const menu = (menus || []).find((row) => String(row?.actionId || "") === actionId);
    return menu ? String(menu.id || "") : "";
  }
  return "";
}
function createMenuChatOwner(opts = {}) {
  const fetchImpl = opts.fetchImpl || fetch;
  const dataBase = String(opts.dataBase || DATA_BASE).replace(/\/+$/, "");
  async function data(spaceId, pathname, init) {
    const res = await fetchImpl(`${dataBase}${pathname}`, {
      ...init,
      headers: {
        Accept: "application/json",
        "x-space-id": spaceId,
        "x-user-id": "admin",
        "x-user-groups": "base.group_system,base.group_user",
        ...init?.body ? { "Content-Type": "application/json" } : {},
        ...init?.headers || {}
      }
    });
    const text = await res.text();
    let body = {};
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      body = { error: text };
    }
    if (!res.ok) {
      throw new Error(String(body.error || body.message || `data_${res.status}`));
    }
    return body;
  }
  return {
    /**
     * @param {string} spaceId
     * @param {string} bindKey
     * @returns {Promise<string[]>}
     */
    async listSessionIds(spaceId, bindKey) {
      if (!isMenuBindKey(bindKey)) return [];
      const menus = bindKey.startsWith("sv:menu:") ? (await data(spaceId, "/v1/menus")).menus || [] : [];
      const menuId = menuIdFromBindKey(bindKey, menus);
      if (!menuId) return [];
      const listed = await data(spaceId, "/v1/entry-placements");
      return (listed.placements || []).filter((row) => row && row.kind === "chat" && row.menuId === menuId && row.ref).map((row) => String(row.ref));
    },
    /**
     * Register after the first real message. Blank ensure does not call this.
     * @param {string} spaceId
     * @param {string} bindKey
     * @param {string} sessionId
     */
    async register(spaceId, bindKey, sessionId) {
      const id = String(sessionId || "").trim();
      if (!id || !isMenuBindKey(bindKey)) return false;
      const menus = bindKey.startsWith("sv:menu:") ? (await data(spaceId, "/v1/menus")).menus || [] : [];
      const menuId = menuIdFromBindKey(bindKey, menus);
      if (!menuId) throw new Error("menu_not_found");
      await data(spaceId, "/v1/entry-placements", {
        method: "PUT",
        body: JSON.stringify({ kind: "chat", ref: id, menuId })
      });
      return true;
    }
  };
}

// src/host/workspaceBridgeServer.mjs
var DEFAULT_WORKSPACE_BRIDGE_PORT = 38474;
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}
function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(data);
}
function startWorkspaceBridgeServer(opts) {
  const store = opts.store || createWorkspaceBridgeStore();
  const runner = opts.runner;
  const owner = opts.owner || createMenuChatOwner();
  const rawPort = opts.port !== void 0 && opts.port !== null ? opts.port : process.env.SEPZOK_WORKSPACE_BRIDGE_PORT !== void 0 && String(process.env.SEPZOK_WORKSPACE_BRIDGE_PORT).trim() !== "" ? process.env.SEPZOK_WORKSPACE_BRIDGE_PORT : DEFAULT_WORKSPACE_BRIDGE_PORT;
  const preferred = Number(rawPort);
  const listenPort = Number.isFinite(preferred) && preferred >= 0 ? preferred : DEFAULT_WORKSPACE_BRIDGE_PORT;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const path3 = url.pathname;
    try {
      if (req.method === "POST" && path3 === "/shutdown") {
        sendJson(res, 200, { ok: true, stopping: true });
        setTimeout(() => server.close(), 30);
        return;
      }
      if (req.method === "GET" && path3 === "/health") {
        let agentsReady = false;
        try {
          const route = await runner.resolveDeepSeekRoute({
            spaceId: "",
            cwd: ""
          });
          agentsReady = route.ok || route.error !== "agents_unavailable";
        } catch {
          agentsReady = false;
        }
        return sendJson(res, 200, {
          ok: true,
          service: "sepzok-workspace-bridge",
          deepseek: true,
          agentsReady
        });
      }
      if (req.method === "POST" && path3 === "/v1/ensure") {
        const body = (
          /** @type {Record<string, unknown>} */
          await readBody(req)
        );
        const spaceId = String(body.spaceId || "").trim();
        const cwdHint = String(body.cwd || "").trim();
        const bindKey = String(body.bindKey || "").trim();
        if (isMenuBindKey(bindKey)) {
          if (!spaceId) return sendJson(res, 400, { ok: false, error: "spaceId_required" });
          if (!cwdHint) return sendJson(res, 409, { ok: false, error: "cwd_required" });
          let sessionId = "";
          try {
            const ids = await owner.listSessionIds(spaceId, bindKey);
            if (ids.length > 1 && typeof runner.readSessionEvents === "function") {
              const eventsById = /* @__PURE__ */ new Map();
              for (const id of ids) {
                eventsById.set(id, await runner.readSessionEvents(id) || []);
              }
              sessionId = latestSessionId(ids, eventsById);
            } else {
              sessionId = ids.length ? ids[ids.length - 1] : "";
            }
          } catch (err) {
            return sendJson(res, 503, {
              ok: false,
              error: err instanceof Error ? err.message : "menu_sessions_unavailable"
            });
          }
          const held = store.getSpace(bindKey);
          if (!sessionId && held?.sessionId) sessionId = held.sessionId;
          if (!sessionId) {
            if (typeof runner.createMenuSession !== "function") {
              return sendJson(res, 501, { ok: false, error: "menu_session_unavailable" });
            }
            const created = await runner.createMenuSession({
              cwd: cwdHint,
              provider: "deepseek",
              model: "deepseek-chat"
            });
            if (!created?.ok || !created.sessionId) {
              return sendJson(res, 409, {
                ok: false,
                error: created?.error || "menu_session_unavailable"
              });
            }
            sessionId = created.sessionId;
          }
          store.ensureSpace({
            spaceId: bindKey,
            cwd: cwdHint,
            sessionId,
            provider: "deepseek",
            model: "deepseek-chat"
          });
          return sendJson(res, 200, {
            ok: true,
            spaceId,
            cwd: cwdHint,
            sessionId,
            provider: "deepseek",
            model: "deepseek-chat",
            bindKey
          });
        }
        const route = await runner.resolveDeepSeekRoute({
          spaceId,
          cwd: cwdHint
        });
        if (!route.ok) {
          return sendJson(res, 409, { ok: false, error: route.error });
        }
        store.ensureSpace({
          spaceId,
          cwd: route.cwd,
          sessionId: route.sessionId,
          provider: route.provider,
          model: route.model
        });
        return sendJson(res, 200, {
          ok: true,
          spaceId,
          cwd: route.cwd,
          sessionId: route.sessionId,
          provider: route.provider,
          model: route.model,
          ...bindKey ? { bindKey } : {}
        });
      }
      if (req.method === "GET" && path3 === "/v1/history") {
        const spaceId = String(url.searchParams.get("spaceId") || "").trim();
        const bindKey = String(url.searchParams.get("bindKey") || "").trim();
        const beforeRaw = url.searchParams.get("before");
        const before = beforeRaw ? Number(beforeRaw) : null;
        if (!spaceId) return sendJson(res, 400, { ok: false, error: "spaceId_required" });
        if (!isMenuBindKey(bindKey)) {
          return sendJson(res, 400, { ok: false, error: "menu_bind_required" });
        }
        if (typeof runner.readSessionEvents !== "function") {
          return sendJson(res, 501, { ok: false, error: "history_unavailable" });
        }
        let ids = [];
        try {
          ids = await owner.listSessionIds(spaceId, bindKey);
        } catch (err) {
          return sendJson(res, 503, {
            ok: false,
            error: err instanceof Error ? err.message : "menu_sessions_unavailable"
          });
        }
        const held = store.getSpace(bindKey);
        if (!ids.length && held?.sessionId) ids = [held.sessionId];
        const eventsById = /* @__PURE__ */ new Map();
        try {
          for (const id of ids) {
            eventsById.set(id, await runner.readSessionEvents(id) || []);
          }
        } catch (err) {
          return sendJson(res, 503, {
            ok: false,
            error: err instanceof Error ? err.message : "history_unavailable"
          });
        }
        const events = [];
        for (const id of ids) {
          for (const ev of eventsById.get(id) || []) events.push({ ...ev, sessionId: id });
        }
        const page = pageChatEvents(events, { before, limit: HISTORY_PAGE_SIZE });
        return sendJson(res, 200, {
          ok: true,
          spaceId,
          bindKey,
          sessionId: latestSessionId(ids, eventsById),
          messages: page.messages,
          nextBefore: page.nextBefore
        });
      }
      if (req.method === "POST" && path3 === "/v1/turns") {
        const body = (
          /** @type {Record<string, unknown>} */
          await readBody(req)
        );
        const spaceId = String(body.spaceId || "").trim();
        const bindKey = String(body.bindKey || "").trim();
        const prompt = String(body.prompt || body.text || "").trim();
        if (!spaceId) return sendJson(res, 400, { error: "spaceId_required" });
        if (!prompt) return sendJson(res, 400, { error: "prompt_required" });
        const storeKey = isMenuBindKey(bindKey) ? bindKey : spaceId;
        let space = store.getSpace(storeKey);
        if (!space && !isMenuBindKey(bindKey)) {
          const route = await runner.resolveDeepSeekRoute({
            spaceId,
            cwd: String(body.cwd || "").trim()
          });
          if (!route.ok) {
            return sendJson(res, 409, { ok: false, error: route.error });
          }
          space = store.ensureSpace({
            spaceId,
            cwd: route.cwd,
            sessionId: route.sessionId,
            provider: route.provider,
            model: route.model
          });
        }
        if (!space && isMenuBindKey(bindKey)) {
          return sendJson(res, 409, { ok: false, error: "session_missing" });
        }
        if (!space?.cwd) {
          return sendJson(res, 409, { ok: false, error: "cwd_required" });
        }
        if (!/^deepseek/i.test(String(space.provider || "").trim())) {
          return sendJson(res, 409, {
            ok: false,
            error: "model_not_deepseek",
            provider: space.provider
          });
        }
        const turn = store.createTurn({
          sessionId: space.sessionId,
          cwd: space.cwd,
          prompt
        });
        store.patchTurn(turn.id, { status: "running" });
        Promise.resolve(
          runner.startTurn({
            turnId: turn.id,
            spaceId,
            bindKey,
            cwd: space.cwd,
            prompt,
            sessionId: space.sessionId,
            provider: space.provider,
            model: space.model,
            onAccepted: isMenuBindKey(bindKey) ? async (sessionId) => {
              await owner.register(spaceId, bindKey, sessionId || space.sessionId);
            } : void 0
          })
        ).catch((err) => {
          store.patchTurn(turn.id, {
            status: "error",
            error: err instanceof Error ? err.message : String(err)
          });
        });
        return sendJson(res, 200, {
          ok: true,
          turnId: turn.id,
          sessionId: space.sessionId,
          turn
        });
      }
      const turnMatch = /^\/v1\/turns\/([^/]+)$/.exec(path3);
      if (req.method === "GET" && turnMatch) {
        const snap = store.snapshot(turnMatch[1]);
        if (!snap.turn) return sendJson(res, 404, { error: "turn_not_found" });
        return sendJson(res, 200, { ok: true, ...snap });
      }
      const cancelMatch = /^\/v1\/turns\/([^/]+)\/cancel$/.exec(path3);
      if (req.method === "POST" && cancelMatch) {
        const id = cancelMatch[1];
        store.patchTurn(id, { status: "cancelled" });
        await runner.cancelTurn(id);
        return sendJson(res, 200, { ok: true, turnId: id });
      }
      if (req.method === "GET" && path3 === "/v1/pending") {
        const turnId = url.searchParams.get("turnId") || "";
        return sendJson(res, 200, {
          ok: true,
          pendings: store.listPendings(turnId)
        });
      }
      if (req.method === "POST" && path3 === "/v1/resolve") {
        const body = (
          /** @type {Record<string, unknown>} */
          await readBody(req)
        );
        const requestId = String(body.requestId || "").trim();
        const outcome = String(body.outcome || body.decision || "rejected").trim();
        const mapped = outcome === "accept" || outcome === "allowed" || outcome === "allowed-once" ? "allowed-once" : outcome === "reject" || outcome === "denied" ? "rejected" : outcome;
        const pending = store.getPending(requestId);
        if (pending?.kind === "material" && mapped === "allowed-once") {
          return sendJson(res, 409, { error: "material_file_required" });
        }
        const result = store.resolveApproval(requestId, mapped);
        return sendJson(res, result.ok ? 200 : 404, result);
      }
      if (req.method === "GET" && path3 === "/v1/files") {
        const turnId = url.searchParams.get("turnId") || "";
        const snap = store.snapshot(turnId);
        return sendJson(res, 200, { ok: true, files: snap.files || [] });
      }
      if (req.method === "GET" && path3 === "/v1/asset") {
        const spaceId = url.searchParams.get("spaceId") || "";
        const pathname = url.searchParams.get("pathname") || "";
        const space = store.getSpace(spaceId);
        if (!space?.cwd) {
          return sendJson(res, 409, { error: "space_path_empty" });
        }
        try {
          resolveInsideWorkspace(space.cwd, pathname);
          if (!store.fileIsNoted(space.cwd, pathname)) {
            return sendJson(res, 404, { error: "file_not_noted" });
          }
          const asset = await readWorkspaceAsset(space.cwd, pathname);
          return sendJson(res, 200, { ok: true, ...asset });
        } catch (err) {
          const status = Number(err && err.status) || 400;
          return sendJson(res, status, {
            error: err instanceof Error ? err.message : String(err)
          });
        }
      }
      if (req.method === "POST" && path3 === "/v1/material") {
        const body = (
          /** @type {Record<string, unknown>} */
          await readBody(req)
        );
        const spaceId = String(body.spaceId || "").trim();
        const requestId = String(body.requestId || "").trim();
        const b64 = String(body.base64 || "").trim();
        if (!requestId) {
          return sendJson(res, 400, { error: "pending_required" });
        }
        const pending = store.getPending(requestId);
        if (!pending) {
          return sendJson(res, 404, { error: "pending_not_found" });
        }
        if (pending.kind !== "material" || !pending.pathname) {
          return sendJson(res, 409, { error: "not_material" });
        }
        const pathname = pending.pathname;
        const turnId = pending.turnId;
        const space = store.getSpace(spaceId);
        const turn = turnId ? store.getTurn(turnId) : null;
        const cwd = turn?.cwd || space?.cwd || "";
        if (!cwd) {
          return sendJson(res, 409, { error: "space_path_empty" });
        }
        if (!b64) {
          return sendJson(res, 400, { error: "body_required" });
        }
        try {
          const bytes = Buffer.from(b64, "base64");
          await writeWorkspaceFile(cwd, pathname, bytes);
          if (turnId) store.noteTurnFile(turnId, pathname);
          const resolved = store.resolveApproval(requestId, "allowed-once");
          return sendJson(res, 200, {
            ok: true,
            pathname,
            bytes: bytes.length,
            homeEnv: spaceId,
            shape: "file",
            ...resolved
          });
        } catch (err) {
          const status = Number(err && err.status) || 400;
          return sendJson(res, status, {
            error: err instanceof Error ? err.message : String(err)
          });
        }
      }
      if (req.method === "GET" && path3 === "/v1/state") {
        const spaceId = url.searchParams.get("spaceId") || "";
        const turnId = url.searchParams.get("turnId") || "";
        const space = spaceId ? store.getSpace(spaceId) : null;
        const snap = turnId ? store.snapshot(turnId) : { turn: null, pendings: store.listPendings() };
        return sendJson(res, 200, {
          ok: true,
          ready: true,
          space,
          ...snap
        });
      }
      sendJson(res, 404, { error: "not_found" });
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err)
      });
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(listenPort, "127.0.0.1", () => {
      const addr = server.address();
      const port = addr && typeof addr === "object" ? addr.port : listenPort;
      resolve({
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        store,
        close: () => new Promise((resClose, rejClose) => {
          server.close((err) => err ? rejClose(err) : resClose());
        })
      });
    });
  });
}

// src/host/deepseekTurnRunner.mjs
import { randomUUID as randomUUID2 } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { join } from "node:path";
function attachMaterialRequest(agent) {
  const spec = {
    name: "request_material",
    description: "Ask the phone for a photo or recording. The node posts a todo; it does not dial the phone.",
    parameters: {
      type: "object",
      properties: { purpose: { type: "string" } }
    }
  };
  if (agent && typeof agent.registerTool === "function") {
    agent.registerTool(spec);
    return;
  }
  if (agent && agent.tools && typeof agent.tools.set === "function") {
    agent.tools.set(spec.name, spec);
  }
}
function loadCreateUserMessage() {
  const roots = [
    process.env.DSH_PACKAGE_ROOT,
    "/opt/homebrew/lib/node_modules/@deepseek-ai/dsh",
    "/usr/local/lib/node_modules/@deepseek-ai/dsh",
    join(
      "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar.unpacked/dsh"
    )
  ].filter(Boolean);
  for (const root of roots) {
    const pkg = join(String(root), "package.json");
    if (!existsSync(pkg)) continue;
    try {
      const req = createRequire(pkg);
      const mod = req("@deepseek-ai/dsh-llm");
      if (typeof mod.createUserMessage === "function") return mod.createUserMessage;
    } catch {
    }
  }
  throw new Error("dsh_llm_unavailable");
}
function softService(ctx, name2) {
  try {
    const direct = ctx[name2];
    if (direct != null) return direct;
  } catch {
  }
  try {
    if (ctx?.reflect && typeof ctx.reflect.get === "function") {
      return ctx.reflect.get(name2, false);
    }
  } catch {
  }
  return void 0;
}
function createDeepSeekTurnRunner(ctx, store) {
  const live = /* @__PURE__ */ new Map();
  function installApprovalAnswerer() {
    if (typeof ctx.on !== "function") return () => {
    };
    return ctx.on(
      "approval/request",
      async (req, next) => {
        const agentId = String(req?.agent?.id || req?.agentId || "").trim();
        let turnId = "";
        for (const [tid, row] of live.entries()) {
          const id = String(row.agent?.id || row.handle?.agent?.id || "");
          if (id && id === agentId) {
            turnId = tid;
            break;
          }
        }
        if (!turnId) return next();
        const tool = String(
          req?.tool?.name || req?.toolName || req?.tool || "tool"
        );
        const reason = String(req?.reason || req?.message || tool);
        const kind = tool === "request_material" ? "material" : "approval";
        store.patchTurn(turnId, { status: "pending" });
        const outcome = await store.waitApproval({
          turnId,
          sessionId: agentId,
          tool,
          reason,
          kind,
          purpose: kind === "material" ? reason : ""
        });
        return outcome;
      },
      true
    );
  }
  const disposeAnswerer = installApprovalAnswerer();
  async function resolveDeepSeekRoute(opts) {
    const wantCwd = String(opts.cwd || "").trim();
    const agents = softService(ctx, "agents");
    const sessionProjections = softService(ctx, "sessionProjections");
    const llm = softService(ctx, "llm");
    const listAgents = agents && typeof agents.list === "function" ? () => agents.list() : agents && typeof agents.values === "function" ? () => [...agents.values()] : null;
    if (!listAgents) {
      return {
        ok: false,
        error: "agents_unavailable",
        hint: "Host \u672A\u52A0\u8F7D dsh-agent-loop\uFF1B\u8BF7\u5728 DeepSeek Harness \u4E2D\u6253\u5F00\u8BE5\u7A7A\u95F4"
      };
    }
    const matches = [];
    for (const agent of listAgents()) {
      try {
        const session = agent.session;
        const options = agent.options || {};
        const provider = String(options.provider || "").trim();
        const model = String(options.model || "").trim();
        if (!/^deepseek$/i.test(provider) && !/^deepseek-/i.test(provider)) {
          continue;
        }
        let cwd = "";
        if (session?.header?.cwd) cwd = String(session.header.cwd).trim();
        if (!cwd && sessionProjections && session) {
          try {
            const recorded = sessionProjections.stateOf(
              session,
              "workingDirectory"
            );
            if (recorded) cwd = String(recorded).trim();
          } catch {
          }
        }
        if (wantCwd && cwd && cwd !== wantCwd) continue;
        if (!cwd) continue;
        matches.push({
          sessionId: String(agent.id),
          provider,
          model,
          cwd
        });
      } catch {
      }
    }
    if (matches.length === 0) {
      if (wantCwd && llm && typeof llm.listModels === "function") {
        const providerIds = [
          "deepseek-official",
          "deepseek",
          "deepseek-api-key"
        ];
        for (const providerId of providerIds) {
          try {
            const models = await llm.listModels(providerId);
            const first = Array.isArray(models) && models[0];
            if (!first) continue;
            const modelId = String(first.id || first.name || "").trim();
            if (!modelId) continue;
            return {
              ok: true,
              sessionId: "",
              provider: providerId,
              model: modelId,
              cwd: wantCwd,
              create: true
            };
          } catch {
          }
        }
      }
      const live2 = listAgents().length;
      return {
        ok: false,
        error: "no_deepseek_session",
        hint: "\u5728 DSH \u4E2D\u4E3A\u8BE5\u5DE5\u4F5C\u533A\u6253\u5F00\u4F1A\u8BDD\u5E76\u9009\u62E9 DeepSeek \u6A21\u578B",
        liveAgents: live2,
        llm: Boolean(llm)
      };
    }
    const hit = wantCwd && matches.find((m) => m.cwd === wantCwd) || matches[0];
    return { ok: true, ...hit, create: !hit.sessionId };
  }
  function readAssistantText(agent) {
    try {
      const session = agent.session;
      if (!session) return "";
      const events = typeof session.events === "function" ? session.events() : session.log || [];
      const list = Array.isArray(events) ? events : [...events || []];
      const parts = [];
      for (const ev of list) {
        const type = ev?.type || ev?.kind;
        const msg = ev?.message || ev?.data?.message || ev;
        if (type === "assistant/message" || msg?.role === "assistant" || ev?.type === "session/event" && msg?.role === "assistant") {
          const content = msg?.content;
          if (Array.isArray(content)) {
            for (const block of content) {
              if (block?.type === "text" && block.text) parts.push(block.text);
            }
          } else if (typeof content === "string") {
            parts.push(content);
          }
        }
      }
      return parts.join("\n").trim();
    } catch {
      return "";
    }
  }
  const held = /* @__PURE__ */ new Map();
  async function openAgentById(agents, sessionId, opts) {
    const heldHandle = held.get(sessionId);
    if (heldHandle?.agent) return { agent: heldHandle.agent, handle: null };
    if (typeof agents.list === "function") {
      for (const liveAgent of agents.list()) {
        const liveId = String(liveAgent?.id || liveAgent?.sessionId || "").trim();
        if (liveId && liveId === sessionId) return { agent: liveAgent, handle: null };
      }
    }
    if (typeof agents.resume !== "function") return null;
    const presets = softService(ctx, "agentPresets");
    const handle = await agents.resume({
      resumeSessionId: sessionId,
      agentOptions: { provider: opts.provider, model: opts.model },
      setup: async (agentCtx) => {
        const ap = softService(agentCtx, "agentPresets") || presets || softService(ctx, "agentPresets");
        if (!ap || typeof ap.mount !== "function") {
          throw new Error("agent_presets_unavailable");
        }
        await ap.mount(agentCtx, "standard");
      }
    });
    return { agent: handle.agent, handle };
  }
  async function createMenuSession(opts) {
    const cwd = String(opts.cwd || "").trim();
    const provider = String(opts.provider || "deepseek").trim();
    const model = String(opts.model || "deepseek-chat").trim();
    const agents = softService(ctx, "agents");
    if (!agents || typeof agents.create !== "function") {
      return { ok: false, error: "agents_unavailable" };
    }
    if (!cwd) return { ok: false, error: "cwd_required" };
    const sessionId = `sepzok-ws-${randomUUID2()}`;
    const presets = softService(ctx, "agentPresets");
    const handle = await agents.create({
      sessionId,
      meta: { cwd, agentPreset: "standard" },
      agentOptions: { provider, model },
      setup: async (agentCtx) => {
        const ap = softService(agentCtx, "agentPresets") || presets || softService(ctx, "agentPresets");
        if (!ap || typeof ap.mount !== "function") {
          throw new Error("agent_presets_unavailable");
        }
        await ap.mount(agentCtx, "standard");
      }
    });
    held.set(sessionId, handle);
    return { ok: true, sessionId };
  }
  async function readSessionEvents(sessionId) {
    const id = String(sessionId || "").trim();
    if (!id) return [];
    const agents = softService(ctx, "agents");
    if (!agents) throw new Error("agents_unavailable");
    const opened = await openAgentById(agents, id, {
      cwd: "",
      provider: "deepseek",
      model: "deepseek-chat"
    });
    if (!opened?.agent) return [];
    try {
      const raw = typeof opened.agent.session?.events === "function" ? opened.agent.session.events() : [];
      const events = Array.isArray(raw) ? raw : [...raw || []];
      return events.map((ev) => ({ ...ev, sessionId: id }));
    } finally {
      if (opened.handle) {
        try {
          await opened.handle.dispose();
        } catch {
        }
      }
    }
  }
  async function startTurn(opts) {
    const turnId = opts.turnId;
    const cwd = String(opts.cwd || "").trim();
    const prompt = String(opts.prompt || "").trim();
    const provider = String(opts.provider || "deepseek").trim();
    const model = String(opts.model || "deepseek-chat").trim();
    if (!/^deepseek/i.test(provider)) {
      store.patchTurn(turnId, {
        status: "error",
        error: "model_not_deepseek"
      });
      return;
    }
    if (!cwd) {
      store.patchTurn(turnId, { status: "error", error: "cwd_required" });
      return;
    }
    const agents = softService(ctx, "agents");
    if (!agents) {
      store.patchTurn(turnId, { status: "error", error: "agents_unavailable" });
      return;
    }
    let agent = null;
    let handle = null;
    const menuTurn = isMenuBindKey(opts.bindKey);
    const requestedId = String(opts.sessionId || "").trim();
    if (menuTurn) {
      if (!requestedId) {
        store.patchTurn(turnId, { status: "error", error: "session_missing" });
        return;
      }
      const opened = await openAgentById(agents, requestedId, { cwd, provider, model });
      if (!opened?.agent) {
        store.patchTurn(turnId, { status: "error", error: "session_resume_failed" });
        return;
      }
      agent = opened.agent;
      handle = opened.handle;
    } else if (typeof agents.list === "function") {
      for (const liveAgent of agents.list()) {
        try {
          const options = liveAgent.options || {};
          const providerLive = String(options.provider || "").trim();
          if (!/^deepseek/i.test(providerLive)) continue;
          const session = liveAgent.session;
          const liveCwd = String(session?.header?.cwd || "").trim();
          if (liveCwd && liveCwd === cwd) {
            agent = liveAgent;
            break;
          }
        } catch {
        }
      }
    }
    if (!agent && !menuTurn) {
      if (typeof agents.create !== "function") {
        store.patchTurn(turnId, { status: "error", error: "agents_unavailable" });
        return;
      }
      const sessionId = `sepzok-ws-${randomUUID2()}`;
      const presets = softService(ctx, "agentPresets");
      handle = await agents.create({
        sessionId,
        meta: { cwd, agentPreset: "standard" },
        agentOptions: { provider, model },
        setup: async (agentCtx) => {
          const ap = softService(agentCtx, "agentPresets") || presets || softService(ctx, "agentPresets");
          if (!ap || typeof ap.mount !== "function") {
            throw new Error("agent_presets_unavailable");
          }
          await ap.mount(agentCtx, "standard");
        }
      });
      agent = handle.agent;
    }
    live.set(turnId, { handle, agent });
    const createUserMessage = loadCreateUserMessage();
    const message = createUserMessage({
      content: [{ type: "text", text: prompt }],
      source: { kind: "user" }
    });
    attachMaterialRequest(agent);
    if (menuTurn) {
      const compaction = softService(ctx, "compaction");
      try {
        await compactMenuGapIfDue(agent, {
          now: Date.now(),
          compactNow: compaction && typeof compaction.compactNow === "function" ? (liveAgent) => compaction.compactNow(liveAgent) : void 0
        });
      } catch (err) {
        if (handle) {
          try {
            await handle.dispose();
          } catch {
          }
        }
        throw err;
      }
      if (typeof opts.onAccepted === "function") {
        await opts.onAccepted(requestedId || String(agent.id || agent.sessionId || ""));
      }
    }
    agent.followup(message);
    const started = Date.now();
    const maxMs = 10 * 60 * 1e3;
    while (Date.now() - started < maxMs) {
      const turn = store.getTurn(turnId);
      if (!turn || turn.status === "cancelled") {
        try {
          agent.cancel?.({ kind: "user" }, {});
        } catch {
        }
        break;
      }
      if (turn.status === "pending") {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      const status = String(agent.status || "");
      const text = readAssistantText(agent);
      if (text) store.patchTurn(turnId, { text });
      if (status === "idle" || status === "disposed") {
        store.patchTurn(turnId, {
          status: "done",
          text: text || store.getTurn(turnId)?.text || ""
        });
        break;
      }
      try {
        await Promise.race([
          agent.whenIdle?.() || new Promise((r) => setTimeout(r, 800)),
          new Promise((r) => setTimeout(r, 800))
        ]);
      } catch {
        await new Promise((r) => setTimeout(r, 400));
      }
      const again = readAssistantText(agent);
      if (again) store.patchTurn(turnId, { text: again });
      if (String(agent.status || "") === "idle") {
        store.patchTurn(turnId, {
          status: "done",
          text: again || store.getTurn(turnId)?.text || ""
        });
        break;
      }
    }
    const final = store.getTurn(turnId);
    if (final && final.status === "running") {
      store.patchTurn(turnId, {
        status: "error",
        error: "turn_timeout"
      });
    }
    live.delete(turnId);
    if (handle) {
      try {
        await handle.dispose();
      } catch {
      }
    }
  }
  async function cancelTurn(turnId) {
    const row = live.get(String(turnId || "").trim());
    if (!row) return;
    try {
      row.agent?.cancel?.({ kind: "user" }, {});
    } catch {
    }
  }
  return {
    resolveDeepSeekRoute,
    startTurn,
    cancelTurn,
    createMenuSession,
    readSessionEvents,
    dispose() {
      try {
        disposeAnswerer?.();
      } catch {
      }
      for (const handle of held.values()) {
        try {
          handle?.dispose?.();
        } catch {
        }
      }
      held.clear();
    }
  };
}

// src/index.ts
var name = "sepzok-dsh-desktop";
var inject = ["sessions"];
function startBridge(ctx) {
  const store = createWorkspaceBridgeStore();
  const runner = createDeepSeekTurnRunner(ctx, store);
  let closed = false;
  let handle = null;
  startWorkspaceBridgeServer({
    port: DEFAULT_WORKSPACE_BRIDGE_PORT,
    store,
    runner
  }).then((h) => {
    if (closed) return h.close();
    handle = h;
    ctx.logger?.info?.(
      `[sepzok-dsh-desktop] workspace bridge on 127.0.0.1:${h.port}`
    );
  }).catch((err) => {
    ctx.logger?.warn?.(
      `[sepzok-dsh-desktop] workspace bridge failed: ${err instanceof Error ? err.message : String(err)}`
    );
  });
  return () => {
    closed = true;
    try {
      runner.dispose();
    } catch {
    }
    const h = handle;
    handle = null;
    return h?.close?.();
  };
}
function apply(ctx) {
  ctx.effect(() => {
    const fiber = ctx.inject(
      [
        "agents",
        "llm",
        "sessionProjections",
        "sessionPersistence",
        "agentPresets"
      ],
      (child) => {
        child.effect(() => startBridge(child), "sepzok-dsh-desktop: bridge+agents");
      }
    );
    return () => {
      try {
        const d = fiber;
        d?.dispose?.();
      } catch {
      }
    };
  }, "sepzok-dsh-desktop: wait agents");
}
export {
  apply,
  inject,
  name
};
